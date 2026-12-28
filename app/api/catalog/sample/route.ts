import { NextResponse } from "next/server";
import { ApiError, apiErrorResponse, getBuyerOrAdminSession } from "@/lib/server/auth";
import { getProductById, getProductFile } from "@/lib/server/catalog";
import { findStoredProductFile } from "@/lib/server/file-storage";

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

    const file = await getProductFile(productId);
    if (!file?.sample_object_path) {
      return NextResponse.json({ url: null }, { headers: { "Cache-Control": "no-store" } });
    }
    const storedFile = await findStoredProductFile(file.sample_object_path, productId, "sample");
    if (!storedFile) {
      return NextResponse.json({ url: null }, { headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json(
      { url: `/api/catalog/sample/file?productId=${encodeURIComponent(productId)}` },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
