import { NextResponse } from "next/server";
import { z } from "zod";
import { randomUUID } from "node:crypto";

import { ApiError, apiErrorResponse, requireAdmin } from "@/lib/server/auth";
import { ensureCatalogIndexes, getMongoDb, type MongoStringIdDocument } from "@/lib/server/mongodb";

export const runtime = "nodejs";
const noStore = { "Cache-Control": "no-store" };

const categorySchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    slug: z.string().trim().min(1).max(120),
  })
  .strict();

export async function POST(request: Request) {
  try {
    await requireAdmin(request);
    const body = await request.json();
    const parsed = categorySchema.safeParse(body);
    if (!parsed.success) throw new ApiError("Category details are invalid.", 400);
    const db = await getMongoDb();
    await ensureCatalogIndexes(db);
    const lastCategory = await db
      .collection<MongoStringIdDocument>("categories")
      .find({})
      .sort({ display_order: -1 })
      .limit(1)
      .next();
    const id = randomUUID();
    await db.collection<MongoStringIdDocument>("categories").insertOne({
      _id: id,
      id,
      ...parsed.data,
      display_order: (lastCategory?.["display_order"] ?? 0) + 1,
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    return NextResponse.json({ ok: true }, { headers: noStore });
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
      typeof body.id !== "string"
    ) {
      throw new ApiError("A category ID is required.", 400);
    }
    const parsed = categorySchema.safeParse(body);
    if (!parsed.success) throw new ApiError("Category details are invalid.", 400);
    const db = await getMongoDb();
    const result = await db
      .collection<MongoStringIdDocument>("categories")
      .updateOne(
        { $or: [{ _id: body.id }, { id: body.id }] },
        { $set: { ...parsed.data, updated_at: new Date().toISOString() } },
      );
    if (!result.matchedCount) throw new ApiError("Category not found.", 404);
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
      throw new ApiError("A category ID is required.", 400);
    }
    const db = await getMongoDb();
    if (await db.collection<MongoStringIdDocument>("products").findOne({ category_id: body.id })) {
      throw new ApiError("Move the products in this category before deleting it.", 409);
    }
    const result = await db.collection<MongoStringIdDocument>("categories").deleteOne({
      $or: [{ _id: body.id }, { id: body.id }],
    });
    if (!result.deletedCount) throw new ApiError("Category not found.", 404);
    return NextResponse.json({ ok: true }, { headers: noStore });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
