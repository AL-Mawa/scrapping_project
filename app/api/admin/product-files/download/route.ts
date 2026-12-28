import { ApiError, apiErrorResponse, requireAdmin } from "@/lib/server/auth";
import { getProductById, getProductFile } from "@/lib/server/catalog";
import { streamFileResponse } from "@/lib/server/file-response";
import { openStoredProductFile } from "@/lib/server/file-storage";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const productId = new URL(request.url).searchParams.get("productId");
    if (!productId) throw new ApiError("A product ID is required.", 400);

    const product = await getProductById(productId);
    if (!product) throw new ApiError("Product not found.", 404);

    const fileRecord = await getProductFile(product.id);
    const fileId = fileRecord?.database_object_path;
    if (!fileId) {
      throw new ApiError("No full database file is attached to this product.", 404);
    }

    const stored = await openStoredProductFile(fileId, product.id, "database");
    if (!stored) {
      throw new ApiError("Stored database file could not be found.", 404);
    }

    const extension = stored.file.metadata?.originalName?.split(".").pop() || "csv";
    return streamFileResponse(
      stored.stream,
      `${product.slug}.${extension}`,
      stored.file.metadata?.contentType,
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
