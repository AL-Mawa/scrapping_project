import "server-only";

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

import { ApiError } from "@/lib/server/auth";

export type RazorpayOrder = {
  id: string;
  amount: number;
  currency: string;
};

type RazorpayPayment = {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: string;
};

export function isRazorpayDummyMode() {
  if (process.env["RAZORPAY_DUMMY_MODE"] !== "true") return false;
  if (process.env.NODE_ENV !== "development") {
    throw new ApiError("RAZORPAY_DUMMY_MODE is only allowed in development.", 503);
  }
  return true;
}

function razorpayConfig() {
  if (isRazorpayDummyMode()) {
    return {
      keyId: process.env["RAZORPAY_KEY_ID"] || "rzp_test_dummy_local",
      keySecret:
        process.env["RAZORPAY_KEY_SECRET"] ||
        process.env["ADMIN_SESSION_SECRET"] ||
        "leadmarket-local-dev-razorpay-dummy-secret",
    };
  }
  const keyId = process.env["RAZORPAY_KEY_ID"];
  const keySecret = process.env["RAZORPAY_KEY_SECRET"];
  if (!keyId || !keySecret) {
    throw new ApiError(
      "Razorpay test mode is not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET on the server.",
      503,
    );
  }
  if (!keyId.startsWith("rzp_test_")) {
    throw new ApiError("Only Razorpay test-mode keys are accepted by this application.", 503);
  }
  return { keyId, keySecret };
}

async function razorpayRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const { keyId, keySecret } = razorpayConfig();
  const response = await fetch(`https://api.razorpay.com/v1/${path}`, {
    ...init,
    headers: {
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
      "Content-Type": "application/json",
      ...init?.headers,
    },
    cache: "no-store",
  });
  if (!response.ok) {
    throw new ApiError("Razorpay could not complete the request. Check server configuration.", 502);
  }
  return (await response.json()) as T;
}

export function getRazorpayKeyId() {
  return razorpayConfig().keyId;
}

export function createDummyPaymentPayload(orderId: string) {
  if (!isRazorpayDummyMode()) {
    throw new ApiError("Dummy Razorpay payments are disabled.", 403);
  }
  const { keySecret } = razorpayConfig();
  const paymentId = `pay_dummy_${randomUUID().replace(/-/g, "").slice(0, 14)}`;
  const signature = createHmac("sha256", keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
  return { paymentId, signature };
}

export function createRazorpayOrder(amountPaise: number, receipt: string): Promise<RazorpayOrder> {
  if (isRazorpayDummyMode()) {
    return Promise.resolve({
      id: `order_dummy_${randomUUID().replace(/-/g, "").slice(0, 14)}`,
      amount: amountPaise,
      currency: "INR",
    });
  }
  return razorpayRequest<RazorpayOrder>("orders", {
    method: "POST",
    body: JSON.stringify({ amount: amountPaise, currency: "INR", receipt }),
  });
}

export function verifyRazorpaySignature(orderId: string, paymentId: string, signature: string) {
  const { keySecret } = razorpayConfig();
  if (!/^[a-f\d]{64}$/i.test(signature)) return false;
  const expected = createHmac("sha256", keySecret).update(`${orderId}|${paymentId}`).digest();
  const supplied = Buffer.from(signature, "hex");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export async function getRazorpayPayment(
  paymentId: string,
  expected?: { orderId: string; amountPaise: number },
) {
  if (isRazorpayDummyMode() && paymentId.startsWith("pay_dummy_")) {
    if (!expected) {
      throw new ApiError("Dummy payment verification context is missing.", 400);
    }
    return {
      id: paymentId,
      order_id: expected.orderId,
      amount: expected.amountPaise,
      currency: "INR",
      status: "captured",
    } satisfies RazorpayPayment;
  }
  return razorpayRequest<RazorpayPayment>(`payments/${encodeURIComponent(paymentId)}`);
}

export async function captureRazorpayPayment(paymentId: string, amountPaise: number) {
  return razorpayRequest<RazorpayPayment>(`payments/${encodeURIComponent(paymentId)}/capture`, {
    method: "POST",
    body: JSON.stringify({ amount: amountPaise, currency: "INR" }),
  });
}
