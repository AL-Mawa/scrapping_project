import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";

import { ApiError, apiErrorResponse, getAuthenticatedUser } from "@/lib/server/auth";
import { getProductById, getProductFile } from "@/lib/server/catalog";
import { findStoredProductFile } from "@/lib/server/file-storage";
import {
  ensureCatalogIndexes,
  ensureWorkspaceIndexes,
  getMongoDb,
  type MongoStringIdDocument,
} from "@/lib/server/mongodb";
import {
  captureRazorpayPayment,
  createDummyPaymentPayload,
  createRazorpayOrder,
  getRazorpayKeyId,
  getRazorpayPayment,
  isRazorpayDummyMode,
  verifyRazorpaySignature,
} from "@/lib/server/razorpay";

export const runtime = "nodejs";
const noStore = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  try {
    const { user } = await getAuthenticatedUser(request);
    const body = (await request.json()) as Record<string, unknown>;
    const productId = body["productId"];
    if (typeof productId !== "string" || !productId) {
      throw new ApiError("A catalog product ID is required.", 400);
    }

    const product = await getProductById(productId);
    if (!product?.is_published) {
      throw new ApiError("This listing is not available for purchase.", 404);
    }
    if (product.is_demo || !product.database_available) {
      throw new ApiError("This listing does not have a purchasable database file.", 409);
    }
    if (!Number.isFinite(product.selling_price) || product.selling_price <= 0) {
      throw new ApiError("This listing has an invalid price and cannot be purchased.", 409);
    }

    const fileRecord = await getProductFile(product.id);
    if (
      !fileRecord?.database_object_path ||
      !(await findStoredProductFile(fileRecord.database_object_path, product.id, "database"))
    ) {
      throw new ApiError("This listing does not have a full database file available.", 409);
    }

    const db = await getMongoDb();
    await Promise.all([ensureCatalogIndexes(db), ensureWorkspaceIndexes(db)]);

    const alreadyPurchased = await db
      .collection<MongoStringIdDocument>("purchases")
      .findOne({ userId: user.id, productId: product.id });
    if (alreadyPurchased) {
      throw new ApiError("This database is already in your purchases.", 409);
    }

    // Authoritative price strictly from MongoDB product document
    const amountPaise = Math.round(product.selling_price * 100);
    const keyId = getRazorpayKeyId();
    const localOrderId = randomUUID();
    const now = new Date().toISOString();

    await db.collection<MongoStringIdDocument>("orders").insertOne({
      _id: localOrderId,
      id: localOrderId,
      user_id: user.id,
      product_id: product.id,
      amount: product.selling_price,
      amount_paise: amountPaise,
      currency: "INR",
      payment_mode: "razorpay",
      payment_status: "pending",
      created_at: now,
      updated_at: now,
    });

    try {
      const order = await createRazorpayOrder(amountPaise, `lm_ord_${localOrderId.slice(0, 20)}`);
      if (order.amount !== amountPaise || order.currency !== "INR") {
        throw new ApiError("Razorpay returned an order with unexpected payment details.", 502);
      }

      await db.collection<MongoStringIdDocument>("orders").updateOne(
        { _id: localOrderId, user_id: user.id },
        {
          $set: {
            razorpay_order_id: order.id,
            updated_at: new Date().toISOString(),
          },
        },
      );

      const dummyMode = isRazorpayDummyMode();
      return NextResponse.json(
        {
          localOrderId,
          orderId: order.id,
          keyId,
          amountPaise,
          currency: "INR",
          productName: product.name,
          email: user.email ?? "",
          ...(dummyMode
            ? { dummyMode: true, dummyPayment: createDummyPaymentPayload(order.id) }
            : {}),
        },
        { headers: noStore },
      );
    } catch (error) {
      await db.collection<MongoStringIdDocument>("orders").updateOne(
        { _id: localOrderId, user_id: user.id },
        { $set: { payment_status: "failed", updated_at: new Date().toISOString() } },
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
    const localOrderId = body["localOrderId"];
    const orderId = body["orderId"];
    const paymentId = body["paymentId"];
    const signature = body["signature"];

    if (
      typeof localOrderId !== "string" ||
      typeof orderId !== "string" ||
      typeof paymentId !== "string" ||
      typeof signature !== "string"
    ) {
      throw new ApiError("Payment verification details are incomplete.", 400);
    }

    const db = await getMongoDb();
    await Promise.all([ensureCatalogIndexes(db), ensureWorkspaceIndexes(db)]);

    const orders = db.collection<MongoStringIdDocument>("orders");
    const orderDoc = await orders.findOne({ _id: localOrderId, user_id: user.id });
    if (!orderDoc || orderDoc["razorpay_order_id"] !== orderId) {
      throw new ApiError("The payment does not match a pending database order.", 404);
    }

    const expectedAmountPaise = Number(orderDoc["amount_paise"]);
    if (!verifyRazorpaySignature(orderId, paymentId, signature)) {
      throw new ApiError("Razorpay payment signature verification failed.", 400);
    }

    let payment = await getRazorpayPayment(paymentId, {
      orderId,
      amountPaise: expectedAmountPaise,
    });
    if (
      payment.order_id !== orderId ||
      payment.amount !== expectedAmountPaise ||
      payment.currency !== "INR"
    ) {
      throw new ApiError("The payment details do not match this database order.", 400);
    }
    if (payment.status === "authorized") {
      payment = await captureRazorpayPayment(paymentId, expectedAmountPaise);
    }
    if (payment.status !== "captured") {
      throw new ApiError("Payment is not captured; no database access was granted.", 409);
    }

    // Idempotent completion if already paid
    if (orderDoc["payment_status"] === "paid" && orderDoc["purchase_id"]) {
      return NextResponse.json(
        { ok: true, purchaseId: String(orderDoc["purchase_id"]), productId: String(orderDoc["product_id"]) },
        { headers: noStore },
      );
    }

    const productId = String(orderDoc["product_id"]);
    const product = await getProductById(productId);
    if (!product) {
      throw new ApiError("The purchased database listing could not be found.", 404);
    }

    const purchases = db.collection<MongoStringIdDocument>("purchases");
    const existingPurchase = await purchases.findOne({ userId: user.id, productId: product.id });
    const purchaseId = existingPurchase ? String(existingPurchase._id) : randomUUID();
    const now = new Date().toISOString();

    if (!existingPurchase) {
      const category = product.category;
      const categoryName = category && !Array.isArray(category) ? (category.name ?? "") : "";
      await purchases.insertOne({
        _id: purchaseId,
        userId: user.id,
        productId: product.id,
        productName: product.name,
        productSlug: product.slug,
        categoryName,
        location: product.location_coverage,
        amountPaise: expectedAmountPaise,
        paymentMethod: "razorpay",
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        createdAt: now,
        status: "New",
        notes: "",
        reviewAt: "",
        activity: [
          {
            id: randomUUID(),
            message: `Purchase completed via Razorpay (${paymentId}).`,
            createdAt: now,
          },
        ],
      });
    }

    await orders.updateOne(
      { _id: localOrderId, user_id: user.id },
      {
        $set: {
          payment_status: "paid",
          razorpay_payment_id: paymentId,
          purchase_id: purchaseId,
          paid_at: now,
          updated_at: now,
        },
      },
    );

    await db.collection<MongoStringIdDocument>("notifications").insertOne({
      _id: randomUUID(),
      userId: user.id,
      type: "purchase",
      title: "Purchase completed",
      message: `${product.name} is ready to download in your dashboard.`,
      href: "/dashboard#lm-my-databases",
      createdAt: now,
      read: false,
    });

    return NextResponse.json(
      { ok: true, purchaseId, productId: product.id },
      { status: 201, headers: noStore },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
