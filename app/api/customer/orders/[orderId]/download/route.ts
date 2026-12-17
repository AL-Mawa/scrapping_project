import { NextResponse } from "next/server";
import { ApiError, apiErrorResponse, getAuthenticatedUser } from "@/lib/server/auth";
import { getProductFile } from "@/lib/server/catalog";
import { findStoredProductFile } from "@/lib/server/file-storage";
import { getMongoDb } from "@/lib/server/mongodb";
import type { CatalogOrder, CatalogProduct } from "@/lib/catalog-types";

type StoredOrder = CatalogOrder & { _id?: string };
type StoredProduct = CatalogProduct & { _id?: string };

export async function GET(request: Request, { params }: { params: Promise<{ orderId: string }> }) {
  try {
    const { user } = await getAuthenticatedUser(request);
    const { orderId } = await params;
    const db = await getMongoDb();
    const order = await db.collection<StoredOrder>("orders").findOne({
      $and: [{ user_id: user.id }, { $or: [{ _id: orderId }, { id: orderId }] }],
    });
    if (!order) throw new ApiError("Order not found.", 404);
    if (order.payment_mode === "demo" || order.payment_status.toLowerCase() !== "paid") {
      throw new ApiError("This order is not verified as paid.", 403);
    }

    const [fileRecord, product] = await Promise.all([
      getProductFile(order.product_id),
      db.collection<StoredProduct>("products").findOne({
        $or: [{ _id: order.product_id }, { id: order.product_id }],
      }),
    ]);
    if (!fileRecord?.database_object_path) {
      throw new ApiError("No full database file is available for this product.", 404);
    }
    const storedFile = await findStoredProductFile(
      fileRecord.database_object_path,
      order.product_id,
      "database",
    );
    if (!storedFile)
      throw new ApiError("No full database file is available for this product.", 404);
    const extension = storedFile.metadata?.originalName?.split(".").pop() || "csv";
    const url = `/api/customer/orders/${encodeURIComponent(orderId)}/download/file?filename=${encodeURIComponent(`${product?.slug ?? "database"}.${extension}`)}`;
    return NextResponse.json({ url }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
