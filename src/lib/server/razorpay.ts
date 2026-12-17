import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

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

function razorpayConfig() {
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

export function createRazorpayOrder(amountPaise: number, receipt: string) {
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

export async function getRazorpayPayment(paymentId: string) {
  return razorpayRequest<RazorpayPayment>(`payments/${encodeURIComponent(paymentId)}`);
}

export async function captureRazorpayPayment(paymentId: string, amountPaise: number) {
  return razorpayRequest<RazorpayPayment>(`payments/${encodeURIComponent(paymentId)}/capture`, {
    method: "POST",
    body: JSON.stringify({ amount: amountPaise, currency: "INR" }),
  });
}
