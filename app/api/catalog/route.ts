import { NextResponse } from "next/server";
import { getCatalog } from "@/lib/server/catalog";
import { apiErrorResponse } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function GET() {
  try {
    const catalog = await getCatalog({ publishedOnly: true, activeOnly: true });
    return NextResponse.json(catalog, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
