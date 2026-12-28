import { NextResponse } from "next/server";

import { ApiError, apiErrorResponse, requireAdmin } from "@/lib/server/auth";
import { getRazorpayPayment } from "@/lib/server/razorpay";
import {
  ensureWorkspaceIndexes,
  getMongoClient,
  getMongoDb,
  type MongoStringIdDocument,
} from "@/lib/server/mongodb";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ topupId: string }> }) {
  try {
    const { user: admin } = await requireAdmin(request);
    const { topupId } = await params;
    const db = await getMongoDb();
    await ensureWorkspaceIndexes(db);
    const topups = db.collection<MongoStringIdDocument>("topups");
    const topup = await topups.findOne({ _id: topupId });
    if (!topup) throw new ApiError("Top-up not found.", 404);
    if (topup["status"] === "approved") {
      return NextResponse.json(
        { ok: true, status: "approved" },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    if (topup["status"] !== "pending_admin_approval" || typeof topup["paymentId"] !== "string") {
      throw new ApiError("This top-up is not ready for approval.", 409);
    }

    const payment = await getRazorpayPayment(topup["paymentId"], {
      orderId: String(topup["orderId"]),
      amountPaise: Number(topup["amountPaise"]),
    });
    if (
      payment.status !== "captured" ||
      payment.order_id !== topup["orderId"] ||
      payment.amount !== topup["amountPaise"] ||
      payment.currency !== "INR"
    ) {
      throw new ApiError("Razorpay does not confirm a captured payment for this top-up.", 409);
    }

    const mongo = await getMongoClient();
    const session = mongo.startSession();
    const now = new Date().toISOString();
    try {
      await session.withTransaction(async () => {
        const approved = await topups.updateOne(
          { _id: topupId, status: "pending_admin_approval" },
          { $set: { status: "approved", approvedAt: now, approvedBy: admin.id, updatedAt: now } },
          { session },
        );
        if (approved.matchedCount !== 1) {
          throw new ApiError("This top-up was already processed by another administrator.", 409);
        }

        const wallets = db.collection<MongoStringIdDocument>("wallets");
        await wallets.updateOne(
          { _id: topup["userId"] },
          {
            $inc: { balancePaise: topup["amountPaise"] },
            $set: { userId: topup["userId"], updatedAt: now },
          },
          { upsert: true, session },
        );
        const wallet = await wallets.findOne({ _id: topup["userId"] }, { session });
        if (!wallet) throw new ApiError("Wallet credit could not be confirmed.", 500);

        await db.collection<MongoStringIdDocument>("wallet_transactions").insertOne(
          {
            _id: `topup:${topupId}`,
            userId: topup["userId"],
            reference: `topup:${topupId}`,
            type: "topup",
            amountPaise: topup["amountPaise"],
            description: "Approved Razorpay wallet top-up",
            balanceAfterPaise: wallet["balancePaise"],
            createdAt: now,
          },
          { session },
        );
        await db.collection<MongoStringIdDocument>("notifications").insertOne(
          {
            _id: `topup-approved:${topupId}`,
            userId: topup["userId"],
            type: "wallet",
            title: "Wallet top-up approved",
            message: "Your verified payment has been approved and added to your wallet.",
            href: "/dashboard",
            createdAt: now,
            read: false,
          },
          { session },
        );
      });
    } finally {
      await session.endSession();
    }
    return NextResponse.json(
      { ok: true, status: "approved" },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
