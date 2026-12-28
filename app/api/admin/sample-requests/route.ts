import { NextResponse } from "next/server";
import { apiErrorResponse, requireAdmin } from "@/lib/server/auth";
import { ensureSampleRequestIndexes, getMongoDb } from "@/lib/server/mongodb";
import type { SampleRequestDocument } from "@/lib/sample-requests";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const db = await getMongoDb();
    await ensureSampleRequestIndexes(db);

    const rows = await db
      .collection<SampleRequestDocument>("sample_requests")
      .find({})
      .sort({ createdAt: -1 })
      .limit(200)
      .toArray();

    return NextResponse.json(
      {
        requests: rows.map((row) => ({
          id: row._id,
          name: row.name,
          mobile: row.mobile,
          email: row.email,
          requiredDatabase: row.requiredDatabase,
          source: row.source,
          status: row.status,
          createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
          updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : String(row.updatedAt),
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
