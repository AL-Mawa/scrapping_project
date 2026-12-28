import "server-only";

import type { Db } from "mongodb";

import { ApiError } from "@/lib/server/auth";
import type { MongoStringIdDocument } from "@/lib/server/mongodb";

export async function assertPurchasePayment(
  db: Db,
  userId: string,
  purchase: MongoStringIdDocument,
) {
  const amountPaise = purchase["amountPaise"];
  if (typeof amountPaise !== "number" || !Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
    throw new ApiError("Payment for this database could not be verified.", 403);
  }

  const transaction = await db.collection<MongoStringIdDocument>("wallet_transactions").findOne({
    userId,
    reference: `purchase:${purchase["_id"]}`,
    type: "purchase",
    amountPaise,
  });
  if (transaction) return;

  const razorpayOrder = await db.collection<MongoStringIdDocument>("orders").findOne({
    user_id: userId,
    purchase_id: purchase["_id"],
    payment_mode: "razorpay",
    payment_status: "paid",
    amount_paise: amountPaise,
  });
  if (!razorpayOrder) {
    throw new ApiError("Payment for this database could not be verified.", 403);
  }
}
