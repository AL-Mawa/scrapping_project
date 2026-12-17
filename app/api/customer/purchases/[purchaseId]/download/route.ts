import { NextResponse } from "next/server";

import { ApiError, apiErrorResponse, getAuthenticatedUser } from "@/lib/server/auth";
import {
  ensureWorkspaceIndexes,
  getMongoDb,
  type MongoStringIdDocument,
} from "@/lib/server/mongodb";
import { getProductFile } from "@/lib/server/catalog";
import { findStoredProductFile } from "@/lib/server/file-storage";
import { assertPurchasePayment } from "@/lib/server/purchase-payment";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ purchaseId: string }> },
) {
  try {
    const { user } = await getAuthenticatedUser(request);
    const { purchaseId } = await params;
    const db = await getMongoDb();
    await ensureWorkspaceIndexes(db);
    const purchase = await db.collection<MongoStringIdDocument>("purchases").findOne({
      _id: purchaseId,
      userId: user.id,
    });
    if (!purchase) throw new ApiError("Purchased database not found.", 404);
    await assertPurchasePayment(db, user.id, purchase);

    const fileRecord = await getProductFile(String(purchase["productId"]));
    if (!fileRecord?.database_object_path) {
      throw new ApiError("No full database file is available for this product.", 404);
    }
    const storedFile = await findStoredProductFile(
      fileRecord.database_object_path,
      String(purchase["productId"]),
      "database",
    );
    if (!storedFile)
      throw new ApiError("No full database file is available for this product.", 404);
    return NextResponse.json({
      url: `/api/customer/purchases/${encodeURIComponent(purchaseId)}/download/file`,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
