import { NextResponse } from "next/server";
import { apiErrorResponse, requireAdmin } from "@/lib/server/auth";
import type { BuyerUserDocument } from "@/lib/server/buyer-auth";
import {
  ensureIdentityIndexes,
  ensureWorkspaceIndexes,
  getMongoDb,
  type MongoStringIdDocument,
} from "@/lib/server/mongodb";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const db = await getMongoDb();
    await Promise.all([ensureIdentityIndexes(db), ensureWorkspaceIndexes(db)]);

    const [users, wallets, purchaseCounts] = await Promise.all([
      db
        .collection<BuyerUserDocument>("users")
        .find({}, { projection: { passwordHash: 0 } })
        .sort({ createdAt: -1 })
        .limit(500)
        .toArray(),
      db.collection<MongoStringIdDocument>("wallets").find({}).toArray(),
      db
        .collection("purchases")
        .aggregate<{ _id: string; count: number }>([
          { $group: { _id: "$userId", count: { $sum: 1 } } },
        ])
        .toArray(),
    ]);

    const walletByUser = new Map<string, number>();
    for (const wallet of wallets) {
      const uid = String(wallet["userId"] ?? wallet._id);
      walletByUser.set(uid, Number(wallet["balancePaise"] ?? 0));
    }

    const purchasesByUser = new Map<string, number>();
    for (const row of purchaseCounts) {
      purchasesByUser.set(String(row._id), Number(row.count ?? 0));
    }

    return NextResponse.json(
      {
        customers: users.map((user) => {
          const id = String(user._id);
          return {
            id,
            email: user["email"] ?? "",
            fullName: user["fullName"] ?? "",
            companyName: user["companyName"] ?? "",
            emailVerified: Boolean(user["emailVerified"]),
            walletBalancePaise: walletByUser.get(id) ?? 0,
            purchaseCount: purchasesByUser.get(id) ?? 0,
            createdAt:
              user["createdAt"] instanceof Date
                ? user["createdAt"].toISOString()
                : typeof user["createdAt"] === "string"
                  ? user["createdAt"]
                  : null,
          };
        }),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
