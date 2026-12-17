import { NextResponse } from "next/server";

import { ApiError, apiErrorResponse, requireAdmin } from "@/lib/server/auth";
import { getMongoDb, type MongoStringIdDocument } from "@/lib/server/mongodb";
import { deleteStoredProductFile, findStoredProductFile } from "@/lib/server/file-storage";

export const runtime = "nodejs";
const noStore = { "Cache-Control": "no-store" };

type ManagedFile = {
  path: string;
  name: string;
  kind: "database" | "sample";
  size: number | null;
  uploadedAt: string | null;
};

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const productId = new URL(request.url).searchParams.get("productId");
    if (!productId) throw new ApiError("A product ID is required.", 400);
    const db = await getMongoDb();
    const fileRecord = await db
      .collection<MongoStringIdDocument>("product_files")
      .findOne({ product_id: productId });
    if (!fileRecord) return NextResponse.json({ files: [] as ManagedFile[] }, { headers: noStore });

    const inspect = async (path: string | null, kind: ManagedFile["kind"]) => {
      if (!path) return null;
      const file = await findStoredProductFile(path, productId, kind);
      return {
        path,
        name: file?.metadata?.originalName ?? file?.filename ?? path.split("/").pop() ?? path,
        kind,
        size: file?.length ?? null,
        uploadedAt: file?.uploadDate?.toISOString() ?? null,
      };
    };

    const [databaseFile, sampleFile] = await Promise.all([
      inspect(fileRecord["database_object_path"], "database"),
      inspect(fileRecord["sample_object_path"], "sample"),
    ]);
    return NextResponse.json(
      {
        files: [databaseFile, sampleFile].filter((file) => file !== null),
      },
      { headers: noStore },
    );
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
      !("productId" in body) ||
      typeof body.productId !== "string" ||
      !("kind" in body) ||
      (body.kind !== "database" && body.kind !== "sample")
    ) {
      throw new ApiError("A product ID and file type are required.", 400);
    }

    const db = await getMongoDb();
    const column = body.kind === "database" ? "database_object_path" : "sample_object_path";
    const fileRecord = await db
      .collection<MongoStringIdDocument>("product_files")
      .findOne({ product_id: body.productId });
    const path = fileRecord?.[column];
    if (!path) throw new ApiError("The product file was not found.", 404);
    if (!(await deleteStoredProductFile(path, body.productId, body.kind))) {
      throw new ApiError(
        "This file is not stored in MongoDB. Its existing external copy was left unchanged.",
        409,
      );
    }

    const update = await db.collection<MongoStringIdDocument>("product_files").updateOne(
      { product_id: body.productId },
      {
        $set: {
          [column]: null,
          updated_at: new Date().toISOString(),
        },
      },
    );
    if (!update.matchedCount) throw new ApiError("The product file record was not found.", 404);
    if (body.kind === "database") {
      await db
        .collection<MongoStringIdDocument>("products")
        .updateOne(
          { $or: [{ _id: body.productId }, { id: body.productId }] },
          { $set: { is_demo: true, database_available: false } },
        );
    }

    return NextResponse.json({ ok: true }, { headers: noStore });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
