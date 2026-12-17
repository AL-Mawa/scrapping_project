import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { getRazorpayKeyId, verifyRazorpaySignature } from "./razorpay";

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
});
