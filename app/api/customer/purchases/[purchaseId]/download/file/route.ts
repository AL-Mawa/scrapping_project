import { ApiError, apiErrorResponse, getAuthenticatedUser } from "@/lib/server/auth";
import {
  ensureWorkspaceIndexes,
  getMongoDb,
  type MongoStringIdDocument,
} from "@/lib/server/mongodb";
import { getProductFile } from "@/lib/server/catalog";
import { openStoredProductFile } from "@/lib/server/file-storage";
import { streamFileResponse } from "@/lib/server/file-response";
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

    const productId = String(purchase["productId"]);
    const fileRecord = await getProductFile(productId);
    const fileId = fileRecord?.database_object_path;
    if (!fileId) throw new ApiError("No full database file is available for this product.", 404);
    const storedFile = await openStoredProductFile(fileId, productId, "database");
    if (!storedFile)
      throw new ApiError("No full database file is available for this product.", 404);

    const filename = `${purchase["productSlug"]}.${storedFile.file.metadata?.originalName?.split(".").pop() || "csv"}`;
    return streamFileResponse(storedFile.stream, filename, storedFile.file.metadata?.contentType);
  } catch (error) {
    return apiErrorResponse(error);
  }
}
