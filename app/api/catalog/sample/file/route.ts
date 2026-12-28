import { ApiError, apiErrorResponse, getBuyerOrAdminSession } from "@/lib/server/auth";
import { getProductById, getProductFile } from "@/lib/server/catalog";
import { openStoredProductFile } from "@/lib/server/file-storage";
import { streamFileResponse } from "@/lib/server/file-response";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    await getBuyerOrAdminSession(request);
    const productId = new URL(request.url).searchParams.get("productId");
    if (!productId) throw new ApiError("A product ID is required.", 400);
    const product = await getProductById(productId);
    if (!product?.is_published || !product.sample_enabled) {
      throw new ApiError("A sample is not available for this listing.", 404);
    }

    const fileRecord = await getProductFile(productId);
    const fileId = fileRecord?.sample_object_path;
    if (!fileId) throw new ApiError("A sample is not available for this listing.", 404);
    const storedFile = await openStoredProductFile(fileId, productId, "sample");
    if (!storedFile) throw new ApiError("A sample is not available for this listing.", 404);

    const extension = storedFile.file.metadata?.originalName?.split(".").pop() || "csv";
    return streamFileResponse(
      storedFile.stream,
      `${product.slug}-sample.${extension}`,
      storedFile.file.metadata?.contentType,
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
