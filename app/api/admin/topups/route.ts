import { NextResponse } from "next/server";

import { apiErrorResponse, requireAdmin } from "@/lib/server/auth";
import {
  ensureWorkspaceIndexes,
  getMongoDb,
  type MongoStringIdDocument,
} from "@/lib/server/mongodb";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const db = await getMongoDb();
    await ensureWorkspaceIndexes(db);
    const topups = await db
      .collection<MongoStringIdDocument>("topups")
      .find({ status: "pending_admin_approval" })
      .sort({ verifiedAt: 1 })
      .limit(200)
      .toArray();
    return NextResponse.json(
      {
        topups: topups.map(({ _id, userId: _userId, ...topup }) => ({
          ...topup,
          id: String(_id),
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
