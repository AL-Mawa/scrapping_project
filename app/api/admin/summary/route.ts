import { NextResponse } from "next/server";
import { apiErrorResponse, requireAdmin } from "@/lib/server/auth";
import {
  ensureContactMessageIndexes,
  ensureIdentityIndexes,
  ensureSampleRequestIndexes,
  ensureWorkspaceIndexes,
  getMongoDb,
} from "@/lib/server/mongodb";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const db = await getMongoDb();
    await Promise.all([
      ensureIdentityIndexes(db),
      ensureSampleRequestIndexes(db),
      ensureContactMessageIndexes(db),
      ensureWorkspaceIndexes(db),
    ]);

    const [customers, newSampleRequests, unreadMessages, pendingTopups] = await Promise.all([
      db.collection("users").countDocuments(),
      db.collection("sample_requests").countDocuments({ status: "new" }),
      db.collection("contact_messages").countDocuments({ status: "new" }),
      db.collection("topups").countDocuments({ status: "pending_admin_approval" }),
    ]);

    return NextResponse.json(
      { customers, newSampleRequests, unreadMessages, pendingTopups },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
