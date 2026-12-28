import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";

import { ApiError, apiErrorResponse, getAuthenticatedUser } from "@/lib/server/auth";
import {
  captureRazorpayPayment,
  createDummyPaymentPayload,
  createRazorpayOrder,
  getRazorpayKeyId,
  getRazorpayPayment,
  isRazorpayDummyMode,
  verifyRazorpaySignature,
} from "@/lib/server/razorpay";
import {
  ensureWorkspaceIndexes,
  getMongoDb,
  type MongoStringIdDocument,
} from "@/lib/server/mongodb";

export const runtime = "nodejs";

const allowedTopupsPaise = new Set([50000, 100000, 250000]);

export async function POST(request: Request) {
  try {
    const { user } = await getAuthenticatedUser(request);
    const body = (await request.json()) as Record<string, unknown>;
    const amountPaise = body["amountPaise"];
    if (typeof amountPaise !== "number" || !allowedTopupsPaise.has(amountPaise)) {
      throw new ApiError("Choose one of the available ₹500, ₹1,000, or ₹2,500 top-ups.", 400);
    }
    const keyId = getRazorpayKeyId();
    const db = await getMongoDb();
    await ensureWorkspaceIndexes(db);
    const topupId = randomUUID();
    const now = new Date().toISOString();

    await db.collection<MongoStringIdDocument>("topups").insertOne({
      _id: topupId,
      userId: user.id,
      userEmail: user.email ?? "",
      amountPaise,
      currency: "INR",
      status: "creating_order",
      createdAt: now,
    });

    try {
      const order = await createRazorpayOrder(amountPaise, `lm_${topupId}`);
      if (order.amount !== amountPaise || order.currency !== "INR") {
        throw new ApiError("Razorpay returned an order with unexpected payment details.", 502);
      }
      const saved = await db.collection<MongoStringIdDocument>("topups").updateOne(
        { _id: topupId, userId: user.id, status: "creating_order" },
        {
          $set: {
            orderId: order.id,
            status: "pending_payment",
            updatedAt: new Date().toISOString(),
          },
        },
      );
      if (saved.matchedCount !== 1) {
        throw new ApiError("Razorpay order could not be linked to the top-up record.", 500);
      }
      const dummyMode = isRazorpayDummyMode();
      return NextResponse.json({
        topupId,
        orderId: order.id,
        keyId,
        amountPaise,
        currency: "INR",
        email: user.email ?? "",
        ...(dummyMode
          ? { dummyMode: true, dummyPayment: createDummyPaymentPayload(order.id) }
          : {}),
      });
    } catch (error) {
      await db
        .collection<MongoStringIdDocument>("topups")
        .updateOne(
          { _id: topupId, userId: user.id },
          { $set: { status: "order_creation_failed", updatedAt: new Date().toISOString() } },
        );
      throw error;
    }
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const { user } = await getAuthenticatedUser(request);
    const body = (await request.json()) as Record<string, unknown>;
    const topupId = body["topupId"];
    const orderId = body["orderId"];
    const paymentId = body["paymentId"];
    const signature = body["signature"];
    if (
      typeof topupId !== "string" ||
      typeof orderId !== "string" ||
      typeof paymentId !== "string" ||
      typeof signature !== "string"
    ) {
      throw new ApiError("Payment verification details are incomplete.", 400);
    }
    const db = await getMongoDb();
    await ensureWorkspaceIndexes(db);
    const topups = db.collection<MongoStringIdDocument>("topups");
    const topup = await topups.findOne({ _id: topupId, userId: user.id });
    if (!topup || topup["orderId"] !== orderId) {
      throw new ApiError("The payment does not match a pending wallet top-up.", 404);
    }
    if (!verifyRazorpaySignature(orderId, paymentId, signature)) {
      throw new ApiError("Razorpay payment signature verification failed.", 400);
    }

    let payment = await getRazorpayPayment(paymentId, {
      orderId,
      amountPaise: Number(topup["amountPaise"]),
    });
    if (
      payment.order_id !== orderId ||
      payment.amount !== topup["amountPaise"] ||
      payment.currency !== "INR"
    ) {
      throw new ApiError("The payment details do not match the wallet top-up.", 400);
    }
    if (payment.status === "authorized") {
      payment = await captureRazorpayPayment(paymentId, topup["amountPaise"] as number);
    }
    if (payment.status !== "captured") {
      throw new ApiError("Payment is not captured; no wallet credits were applied.", 409);
    }

    const now = new Date().toISOString();
    const result = await topups.updateOne(
      {
        _id: topupId,
        userId: user.id,
        status: { $in: ["pending_payment", "pending_admin_approval"] },
      },
      { $set: { status: "pending_admin_approval", paymentId, verifiedAt: now, updatedAt: now } },
    );
    if (result.matchedCount === 0 && topup["status"] !== "approved") {
      throw new ApiError("This top-up is no longer awaiting verification.", 409);
    }
    if (topup["status"] !== "pending_admin_approval" && topup["status"] !== "approved") {
      await db.collection<MongoStringIdDocument>("notifications").insertOne({
        _id: randomUUID(),
        userId: user.id,
        type: "wallet",
        title: "Top-up awaiting approval",
        message:
          "Payment was verified. Wallet funds will be available after administrator approval.",
        href: "/dashboard",
        createdAt: now,
        read: false,
      });
    }
    return NextResponse.json({
      ok: true,
      status: topup["status"] === "approved" ? "approved" : "pending_admin_approval",
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
