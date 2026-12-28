import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";

import { parseCsvPreview, slugifyText, titleFromFilename } from "@/lib/csv-utils";
import { ApiError, apiErrorResponse, requireAdmin } from "@/lib/server/auth";
import { storeProductFile } from "@/lib/server/file-storage";
import { ensureCatalogIndexes, getMongoDb, type MongoStringIdDocument } from "@/lib/server/mongodb";

export const runtime = "nodejs";
const noStore = { "Cache-Control": "no-store" };
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

function getFileExtension(name: string) {
  return name.split(".").pop()?.toLowerCase() ?? "";
}

function parseNonNegativeNumber(value: FormDataEntryValue | null, fallback = 0) {
  if (typeof value !== "string" || !value.trim()) return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new ApiError("Prices and record counts must be valid non-negative numbers.", 400);
  }
  return parsed;
}

export async function POST(request: Request) {
  try {
    await requireAdmin(request);

    if (!request.headers.get("content-type")?.includes("multipart/form-data")) {
      throw new ApiError("Upload must be sent as multipart/form-data.", 400);
    }

    const form = await request.formData();
    const rawFile = form.get("file");
    if (!(rawFile instanceof File) || rawFile.size === 0) {
      throw new ApiError("Select a non-empty CSV or .xlsx data file to upload.", 400);
    }
    const ext = getFileExtension(rawFile.name);
    if (!["csv", "xlsx"].includes(ext)) {
      throw new ApiError("Only CSV (.csv) and Excel (.xlsx) files are supported.", 400);
    }
    if (rawFile.size > MAX_UPLOAD_BYTES) {
      throw new ApiError("Files must be 50 MB or smaller.", 413);
    }

    const rawSampleFile = form.get("sampleFile");
    let sampleFile: File | null = null;
    if (rawSampleFile instanceof File && rawSampleFile.size > 0) {
      const sampleExt = getFileExtension(rawSampleFile.name);
      if (!["csv", "xlsx"].includes(sampleExt)) {
        throw new ApiError("Sample file must be CSV (.csv) or Excel (.xlsx).", 400);
      }
      if (rawSampleFile.size > MAX_UPLOAD_BYTES) {
        throw new ApiError("Sample file must be 50 MB or smaller.", 413);
      }
      sampleFile = rawSampleFile;
    }

    const rawTitle = typeof form.get("title") === "string" ? String(form.get("title")).trim() : "";
    const title = (rawTitle || titleFromFilename(rawFile.name)).slice(0, 160);
    const rawCategoryId =
      typeof form.get("categoryId") === "string" ? String(form.get("categoryId")).trim() : "";
    const rawNewCategory =
      typeof form.get("newCategoryName") === "string"
        ? String(form.get("newCategoryName")).trim()
        : "";
    const rawLocation =
      typeof form.get("locationCoverage") === "string"
        ? String(form.get("locationCoverage")).trim()
        : "";
    const locationCoverage = (rawLocation || "Pan India").slice(0, 500);
    const rawDescription =
      typeof form.get("description") === "string" ? String(form.get("description")).trim() : "";
    const rawRecordCount = form.get("recordCount");
    const originalPrice = parseNonNegativeNumber(form.get("originalPrice"), 0);
    const sellingPrice = parseNonNegativeNumber(form.get("sellingPrice"), originalPrice);
    if (sellingPrice > originalPrice) {
      throw new ApiError("Selling price must be less than or equal to the original price.", 400);
    }
    const publishNow = form.get("publishNow") !== "false";
    const autoSample = form.get("autoSample") !== "false";

    let detectedRows = 0;
    let detectedColumns: string[] = [];
    let autoSampleCsv = "";

    if (ext === "csv") {
      const text = await rawFile.text();
      const preview = parseCsvPreview(text, 10);
      detectedRows = preview.rowCount;
      detectedColumns = preview.headers.slice(0, 40);
      if (autoSample && !sampleFile && preview.sampleCsv) {
        autoSampleCsv = preview.sampleCsv;
      }
    }

    const leadCount =
      typeof rawRecordCount === "string" && rawRecordCount.trim()
        ? Math.floor(parseNonNegativeNumber(rawRecordCount, detectedRows))
        : detectedRows;

    const description =
      rawDescription ||
      (detectedColumns.length > 0
        ? `Curated ${title} dataset (${leadCount.toLocaleString("en-IN")} records) containing fields: ${detectedColumns.slice(0, 12).join(", ")}${detectedColumns.length > 12 ? ", and more" : ""}. Delivered in ${ext.toUpperCase()} format.`
        : `Curated ${title} dataset covering ${locationCoverage}. Delivered in ${ext.toUpperCase()} format.`);

    const db = await getMongoDb();
    await ensureCatalogIndexes(db);
    const now = new Date().toISOString();

    let resolvedCategoryId: string | null = null;
    if (rawNewCategory) {
      const categorySlug = slugifyText(rawNewCategory) || `category-${randomUUID().slice(0, 6)}`;
      const existingCategory = await db
        .collection<MongoStringIdDocument>("categories")
        .findOne({ slug: categorySlug });
      if (existingCategory) {
        resolvedCategoryId = String(existingCategory["id"] ?? existingCategory._id);
      } else {
        const lastCategory = await db
          .collection<MongoStringIdDocument>("categories")
          .find({})
          .sort({ display_order: -1 })
          .limit(1)
          .next();
        resolvedCategoryId = randomUUID();
        await db.collection<MongoStringIdDocument>("categories").insertOne({
          _id: resolvedCategoryId,
          id: resolvedCategoryId,
          name: rawNewCategory.slice(0, 100),
          slug: categorySlug,
          display_order: (Number(lastCategory?.["display_order"]) || 0) + 1,
          is_active: true,
          created_at: now,
          updated_at: now,
        });
      }
    } else if (rawCategoryId) {
      const existingCategory = await db
        .collection<MongoStringIdDocument>("categories")
        .findOne({ $or: [{ _id: rawCategoryId }, { id: rawCategoryId }] });
      if (!existingCategory) {
        throw new ApiError("Selected category was not found.", 404);
      }
      resolvedCategoryId = String(existingCategory["id"] ?? existingCategory._id);
    }

    const productId = randomUUID();
    const baseSlug = slugifyText(title) || `database-${productId.slice(0, 8)}`;
    const existingSlug = await db
      .collection<MongoStringIdDocument>("products")
      .findOne({ slug: baseSlug });
    const slug = existingSlug ? `${baseSlug}-${productId.slice(0, 6)}` : baseSlug;

    const databaseFileId = await storeProductFile(productId, "database", rawFile);
    let sampleFileId: string | null = null;
    if (sampleFile) {
      sampleFileId = await storeProductFile(productId, "sample", sampleFile);
    } else if (autoSampleCsv) {
      const generatedFile = new File(
        [autoSampleCsv],
        `${slug}-sample.csv`,
        { type: "text/csv;charset=utf-8" },
      );
      sampleFileId = await storeProductFile(productId, "sample", generatedFile);
    }

    await db.collection<MongoStringIdDocument>("product_files").insertOne({
      _id: productId,
      product_id: productId,
      database_object_path: databaseFileId,
      sample_object_path: sampleFileId,
      updated_at: now,
    });

    const productDoc = {
      _id: productId,
      id: productId,
      name: title,
      slug,
      category_id: resolvedCategoryId,
      description,
      lead_count: leadCount,
      location_coverage: locationCoverage,
      original_price: originalPrice,
      selling_price: sellingPrice,
      is_demo: false,
      is_published: publishNow,
      database_available: true,
      sample_enabled: Boolean(sampleFileId),
      image_path: null,
      created_at: now,
      updated_at: now,
    };

    await db.collection<MongoStringIdDocument>("products").insertOne(productDoc);

    return NextResponse.json(
      {
        ok: true,
        id: productId,
        slug,
        title,
        leadCount,
        published: publishNow,
        detectedRows,
        detectedColumns,
        autoSampleCreated: Boolean(!sampleFile && autoSampleCsv),
      },
      { status: 201, headers: noStore },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
