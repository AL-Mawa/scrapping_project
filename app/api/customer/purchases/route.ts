import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";

import { ApiError, apiErrorResponse, getAuthenticatedUser } from "@/lib/server/auth";
import {
  ensureWorkspaceIndexes,
  getMongoClient,
  getMongoDb,
  type MongoStringIdDocument,
} from "@/lib/server/mongodb";
import { getProductById, getProductFile } from "@/lib/server/catalog";
import { findStoredProductFile } from "@/lib/server/file-storage";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const { user } = await getAuthenticatedUser(request);
    const body = (await request.json()) as Record<string, unknown>;
    const productId = body["productId"];
    if (typeof productId !== "string" || !productId) {
      throw new ApiError("A catalog product ID is required.", 400);
    }

    const product = await getProductById(productId);
    if (!product?.is_published)
      throw new ApiError("This listing is not available for purchase.", 404);
    if (product.is_demo || !product.database_available) {
      throw new ApiError("This listing does not have a purchasable database file.", 409);
    }
    if (!Number.isFinite(product.selling_price) || product.selling_price <= 0) {
      throw new ApiError("This listing has an invalid price and cannot be purchased.", 409);
    }
    const fileRecord = await getProductFile(product.id);
    if (
      !fileRecord?.database_object_path ||
      !(await findStoredProductFile(fileRecord.database_object_path, product.id, "database"))
    ) {
      throw new ApiError("This listing does not have a full database file available.", 409);
    }

    const amountPaise = Math.round(product.selling_price * 100);
    const db = await getMongoDb();
    await ensureWorkspaceIndexes(db);
    const mongo = await getMongoClient();
    const session = mongo.startSession();
    const purchaseId = randomUUID();
    const now = new Date().toISOString();
    let balanceAfterPaise = 0;

    try {
      await session.withTransaction(async () => {
        const purchases = db.collection<MongoStringIdDocument>("purchases");
        const existing = await purchases.findOne(
          { userId: user.id, productId: product.id },
          { session },
        );
        if (existing) throw new ApiError("This database is already in your purchases.", 409);

        const wallet = await db
          .collection<MongoStringIdDocument>("wallets")
          .findOne({ _id: user.id }, { session });
        if (!wallet || wallet["balancePaise"] < amountPaise) {
          throw new ApiError(
            "Insufficient wallet balance. Add funds and obtain admin approval first.",
            409,
          );
        }
        const updatedWallet = await db
          .collection<MongoStringIdDocument>("wallets")
          .findOneAndUpdate(
            { _id: user.id, balancePaise: { $gte: amountPaise } },
            { $inc: { balancePaise: -amountPaise }, $set: { updatedAt: now } },
            { session, returnDocument: "after" },
          );
        if (!updatedWallet) throw new ApiError("Wallet balance changed. Refresh and retry.", 409);
        balanceAfterPaise = updatedWallet["balancePaise"] as number;

        const category = product.category;
        const categoryName = category && !Array.isArray(category) ? (category.name ?? "") : "";
        await purchases.insertOne(
          {
            _id: purchaseId,
            userId: user.id,
            productId: product.id,
            productName: product.name,
            productSlug: product.slug,
            categoryName,
            location: product.location_coverage,
            amountPaise,
            createdAt: now,
            status: "New",
            notes: "",
            reviewAt: "",
            activity: [
              {
                id: randomUUID(),
                message: "Purchase completed using the approved wallet balance.",
                createdAt: now,
              },
            ],
          },
          { session },
        );
        await db.collection<MongoStringIdDocument>("wallet_transactions").insertOne(
          {
            _id: randomUUID(),
            userId: user.id,
            reference: `purchase:${purchaseId}`,
            type: "purchase",
            amountPaise,
            description: `Database purchase · ${product.name}`,
            balanceAfterPaise,
            createdAt: now,
          },
          { session },
        );
        await db.collection<MongoStringIdDocument>("notifications").insertOne(
          {
            _id: randomUUID(),
            userId: user.id,
            type: "purchase",
            title: "Purchase completed",
            message: `${product.name} was added to your workspace.`,
            href: "/dashboard#lm-my-databases",
            createdAt: now,
            read: false,
          },
          { session },
        );
      });
    } finally {
      await session.endSession();
    }

    return NextResponse.json({ ok: true, purchaseId, balanceAfterPaise }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
