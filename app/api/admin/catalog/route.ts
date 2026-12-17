import { NextResponse } from "next/server";

import { apiErrorResponse, requireAdmin } from "@/lib/server/auth";
import { getCatalog } from "@/lib/server/catalog";

export const runtime = "nodejs";
const noStore = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const { products, categories } = await getCatalog();
    return NextResponse.json({ products, categories }, { headers: noStore });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
