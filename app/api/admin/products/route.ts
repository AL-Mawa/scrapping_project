import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";

import { ApiError, apiErrorResponse, requireAdmin } from "@/lib/server/auth";
import { ensureCatalogIndexes, getMongoDb, type MongoStringIdDocument } from "@/lib/server/mongodb";
import { deleteStoredProductFile, storeProductFile } from "@/lib/server/file-storage";

export const runtime = "nodejs";
const noStore = { "Cache-Control": "no-store" };

const productSchema = z
  .object({
    name: z.string().trim().min(1).max(160),
    slug: z.string().trim().min(1).max(220),
    category_id: z.string().min(1).nullable(),
    description: z.string().trim().max(10000),
    lead_count: z.number().int().nonnegative(),
    location_coverage: z.string().trim().min(1).max(500),
    original_price: z.number().finite().nonnegative(),
    selling_price: z.number().finite().nonnegative(),
    is_demo: z.boolean(),
    is_published: z.boolean(),
    sample_enabled: z.boolean(),
  })
  .strict()
  .refine((product) => product.selling_price <= product.original_price, {
    message: "Selling price must be less than or equal to the original price.",
  });

function parseProductPayload(value: unknown) {
  const parsed = productSchema.safeParse(value);
  if (!parsed.success) throw new ApiError("Product details are invalid.", 400);
  return parsed.data;
}

async function saveProductFile(
  productId: string,
  kind: "database" | "sample",
  file: File,
  db: Awaited<ReturnType<typeof getMongoDb>>,
) {
  const extension = file.name.split(".").pop()?.toLowerCase();
  if (!extension || !["csv", "xlsx"].includes(extension)) {
    throw new ApiError("Choose a CSV or .xlsx file.", 400);
  }
  if (file.size > 50 * 1024 * 1024) {
    throw new ApiError("Files must be 50 MB or smaller.", 413);
  }

  const fileId = await storeProductFile(productId, kind, file);
  const column = kind === "database" ? "database_object_path" : "sample_object_path";
  const existing = await db
    .collection<MongoStringIdDocument>("product_files")
    .findOne({ product_id: productId });
  await db.collection<MongoStringIdDocument>("product_files").updateOne(
    { product_id: productId },
    {
      $set: { [column]: fileId, updated_at: new Date().toISOString() },
      $setOnInsert: {
        _id: productId,
        product_id: productId,
        ...(kind === "database"
          ? { sample_object_path: existing?.["sample_object_path"] ?? null }
          : { database_object_path: existing?.["database_object_path"] ?? null }),
      },
    },
    { upsert: true },
  );
  const previousFileId = existing?.[column];
  if (typeof previousFileId === "string" && previousFileId !== fileId) {
    await deleteStoredProductFile(previousFileId, productId, kind);
  }
}

export async function POST(request: Request) {
  try {
    await requireAdmin(request);
    const db = await getMongoDb();
    await ensureCatalogIndexes(db);
    const isMultipart = request.headers.get("content-type")?.includes("multipart/form-data");
    let payload: unknown;
    let productId: string | undefined;
    let databaseFile: File | null = null;
    let sampleFile: File | null = null;
    let unpublishOthers = false;

    if (isMultipart) {
      const form = await request.formData();
      const rawPayload = form.get("payload");
      if (typeof rawPayload !== "string") throw new ApiError("Product details are required.", 400);
      try {
        payload = JSON.parse(rawPayload);
      } catch {
        throw new ApiError("Product details must be valid JSON.", 400);
      }
      const rawProductId = form.get("productId");
      if (typeof rawProductId === "string" && rawProductId) productId = rawProductId;
      const rawDatabaseFile = form.get("databaseFile");
      if (rawDatabaseFile instanceof File) databaseFile = rawDatabaseFile;
      else if (rawDatabaseFile !== null) throw new ApiError("The database file is invalid.", 400);
      const rawFile = form.get("sampleFile");
      if (rawFile instanceof File) sampleFile = rawFile;
      else if (rawFile !== null) throw new ApiError("The sample file is invalid.", 400);
      unpublishOthers = form.get("unpublishOthers") === "true";
    } else {
      const body: unknown = await request.json();
      if (typeof body !== "object" || body === null || !("payload" in body)) {
        throw new ApiError("Product details are required.", 400);
      }
      payload = body.payload;
    }

    const parsedProduct = parseProductPayload(payload);
    const product = databaseFile ? { ...parsedProduct, is_demo: false } : parsedProduct;
    const updatingExistingProduct = Boolean(productId);
    if (productId) {
      const existingProduct = await db
        .collection<MongoStringIdDocument>("products")
        .findOne({ $or: [{ _id: productId }, { id: productId }] });
      if (!existingProduct) throw new ApiError("Product not found.", 404);
    } else {
      productId = randomUUID();
    }

    const existingFileRecord = await db
      .collection<MongoStringIdDocument>("product_files")
      .findOne({ product_id: productId });
    if (databaseFile) await saveProductFile(productId, "database", databaseFile, db);
    if (sampleFile) await saveProductFile(productId, "sample", sampleFile, db);

    const hasDatabaseFile = Boolean(databaseFile || existingFileRecord?.["database_object_path"]);
    const productRecord = { ...product, database_available: hasDatabaseFile && !product.is_demo };
    if (updatingExistingProduct) {
      const result = await db
        .collection<MongoStringIdDocument>("products")
        .updateOne(
          { $or: [{ _id: productId }, { id: productId }] },
          { $set: { ...productRecord, updated_at: new Date().toISOString() } },
        );
      if (!result.matchedCount) throw new ApiError("Product not found.", 404);
    } else {
      const now = new Date().toISOString();
      await db.collection<MongoStringIdDocument>("products").insertOne({
        _id: productId,
        id: productId,
        ...productRecord,
        image_path: null,
        created_at: now,
        updated_at: now,
      });
    }

    if (productId && unpublishOthers && product.is_published) {
      await db
        .collection<MongoStringIdDocument>("products")
        .updateMany(
          { $nor: [{ _id: productId }, { id: productId }] },
          { $set: { is_published: false, updated_at: new Date().toISOString() } },
        );
    }
    return NextResponse.json({ id: productId }, { headers: noStore });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    await requireAdmin(request);
    const body: unknown = await request.json();
    if (
      typeof body !== "object" ||
      body === null ||
      !("id" in body) ||
      typeof body.id !== "string" ||
      !("is_published" in body) ||
      typeof body.is_published !== "boolean"
    ) {
      throw new ApiError("A product ID and publish status are required.", 400);
    }
    const db = await getMongoDb();
    const result = await db
      .collection<MongoStringIdDocument>("products")
      .updateOne(
        { $or: [{ _id: body.id }, { id: body.id }] },
        { $set: { is_published: body.is_published, updated_at: new Date().toISOString() } },
      );
    if (!result.matchedCount) throw new ApiError("Product not found.", 404);
    return NextResponse.json({ ok: true }, { headers: noStore });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function DELETE(request: Request) {
  try {
    await requireAdmin(request);
    const body: unknown = await request.json();
    if (
      typeof body !== "object" ||
      body === null ||
      !("id" in body) ||
      typeof body.id !== "string"
    ) {
      throw new ApiError("A product ID is required.", 400);
    }
    const db = await getMongoDb();
    const hasOrders = await db
      .collection<MongoStringIdDocument>("orders")
      .findOne({ product_id: body.id });
    const hasPurchases = await db
      .collection<MongoStringIdDocument>("purchases")
      .findOne({ productId: body.id });
    if (hasOrders || hasPurchases) {
      throw new ApiError("Products with order or purchase history cannot be deleted.", 409);
    }
    const fileRecord = await db
      .collection<MongoStringIdDocument>("product_files")
      .findOne({ product_id: body.id });
    if (fileRecord?.["database_object_path"]) {
      await deleteStoredProductFile(fileRecord["database_object_path"], body.id, "database");
    }
    if (fileRecord?.["sample_object_path"]) {
      await deleteStoredProductFile(fileRecord["sample_object_path"], body.id, "sample");
    }
    const result = await db.collection<MongoStringIdDocument>("products").deleteOne({
      $or: [{ _id: body.id }, { id: body.id }],
    });
    if (!result.deletedCount) throw new ApiError("Product not found.", 404);
    await db.collection<MongoStringIdDocument>("product_files").deleteOne({ product_id: body.id });
    return NextResponse.json({ ok: true }, { headers: noStore });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
