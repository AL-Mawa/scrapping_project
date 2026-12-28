import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  createDummyPaymentPayload,
  createRazorpayOrder,
  getRazorpayKeyId,
  getRazorpayPayment,
  isRazorpayDummyMode,
  verifyRazorpaySignature,
} from "./razorpay";

describe("Razorpay server configuration and signature verification", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("verifies a signature only for its matching order and payment", () => {
    const secret = "unit-test-secret";
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_test_unit");
    vi.stubEnv("RAZORPAY_KEY_SECRET", secret);
    const signature = createHmac("sha256", secret)
      .update("order_test_1|payment_test_1")
      .digest("hex");

    expect(verifyRazorpaySignature("order_test_1", "payment_test_1", signature)).toBe(true);
    expect(verifyRazorpaySignature("order_test_2", "payment_test_1", signature)).toBe(false);
    expect(verifyRazorpaySignature("order_test_1", "payment_test_1", "invalid")).toBe(false);
  });

  it("rejects live-mode keys", () => {
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_live_unit");
    vi.stubEnv("RAZORPAY_KEY_SECRET", "unit-test-secret");

    expect(() => getRazorpayKeyId()).toThrow(
      "Only Razorpay test-mode keys are accepted by this application.",
    );
  });

  it("supports signed dummy orders in development mode", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("RAZORPAY_DUMMY_MODE", "true");

    expect(isRazorpayDummyMode()).toBe(true);
    const order = await createRazorpayOrder(50000, "lm_test");
    expect(order.id).toMatch(/^order_dummy_/);
    const dummyPayment = createDummyPaymentPayload(order.id);
    expect(verifyRazorpaySignature(order.id, dummyPayment.paymentId, dummyPayment.signature)).toBe(
      true,
    );
    const payment = await getRazorpayPayment(dummyPayment.paymentId, {
      orderId: order.id,
      amountPaise: 50000,
    });
    expect(payment.status).toBe("captured");
  });

  it("rejects dummy mode in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RAZORPAY_DUMMY_MODE", "true");

    expect(() => isRazorpayDummyMode()).toThrow(
      "RAZORPAY_DUMMY_MODE is only allowed in development.",
    );
  });
});
