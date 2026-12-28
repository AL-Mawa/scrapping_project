import { NextResponse } from "next/server";
import type { ContactMessageDocument } from "@/lib/contact-messages";
import { apiErrorResponse, requireAdmin } from "@/lib/server/auth";
import { ensureContactMessageIndexes, getMongoDb } from "@/lib/server/mongodb";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const db = await getMongoDb();
    await ensureContactMessageIndexes(db);

    const rows = await db
      .collection<ContactMessageDocument>("contact_messages")
      .find({})
      .sort({ createdAt: -1 })
      .limit(200)
      .toArray();

    return NextResponse.json(
      {
        messages: rows.map((row) => ({
          id: row._id,
          name: row.name,
          email: row.email,
          subject: row.subject,
          message: row.message,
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
