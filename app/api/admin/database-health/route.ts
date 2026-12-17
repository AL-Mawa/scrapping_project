import { NextResponse } from "next/server";

import { apiErrorResponse, requireAdmin } from "@/lib/server/auth";
import { getMongoDb } from "@/lib/server/mongodb";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const db = await getMongoDb();
    await db.command({ ping: 1 });
    return NextResponse.json({ status: "connected" }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
