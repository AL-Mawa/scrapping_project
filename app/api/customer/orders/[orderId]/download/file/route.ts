import { ApiError, apiErrorResponse, getAuthenticatedUser } from "@/lib/server/auth";
import { getProductFile } from "@/lib/server/catalog";
import { openStoredProductFile } from "@/lib/server/file-storage";
import { streamFileResponse } from "@/lib/server/file-response";
import { getMongoDb } from "@/lib/server/mongodb";
import type { CatalogOrder, CatalogProduct } from "@/lib/catalog-types";

export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ orderId: string }> }) {
  try {
    const { user } = await getAuthenticatedUser(request);
    const { orderId } = await params;
    const db = await getMongoDb();
    const order = await db.collection<CatalogOrder & { _id?: string }>("orders").findOne({
      $and: [{ user_id: user.id }, { $or: [{ _id: orderId }, { id: orderId }] }],
    });
    if (!order) throw new ApiError("Order not found.", 404);
    if (order.payment_mode === "demo" || order.payment_status.toLowerCase() !== "paid") {
      throw new ApiError("This order is not verified as paid.", 403);
    }

    const [fileRecord, product] = await Promise.all([
      getProductFile(order.product_id),
      db.collection<CatalogProduct & { _id?: string }>("products").findOne({
        $or: [{ _id: order.product_id }, { id: order.product_id }],
      }),
    ]);
    const fileId = fileRecord?.database_object_path;
    if (!fileId) throw new ApiError("No full database file is available for this product.", 404);
    const storedFile = await openStoredProductFile(fileId, order.product_id, "database");
    if (!storedFile)
      throw new ApiError("No full database file is available for this product.", 404);

    const extension = storedFile.file.metadata?.originalName?.split(".").pop() || "csv";
    return streamFileResponse(
      storedFile.stream,
      `${product?.slug ?? "database"}.${extension}`,
      storedFile.file.metadata?.contentType,
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
