import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "mongodb";
import { POST as createDirectOrder, PATCH as verifyDirectOrder } from "../../../app/api/customer/purchases/razorpay/route";
import { assertPurchasePayment } from "@/lib/server/purchase-payment";

const mocks = vi.hoisted(() => ({
  getAuthenticatedUser: vi.fn(),
  getProductById: vi.fn(),
  getProductFile: vi.fn(),
  findStoredProductFile: vi.fn(),
  getMongoDb: vi.fn(),
  ensureCatalogIndexes: vi.fn(),
  ensureWorkspaceIndexes: vi.fn(),
  getRazorpayKeyId: vi.fn(),
  createRazorpayOrder: vi.fn(),
  verifyRazorpaySignature: vi.fn(),
  getRazorpayPayment: vi.fn(),
  captureRazorpayPayment: vi.fn(),
  isRazorpayDummyMode: vi.fn(),
  createDummyPaymentPayload: vi.fn(),
}));

vi.mock("@/lib/server/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/server/auth")>();
  return { ...actual, getAuthenticatedUser: mocks.getAuthenticatedUser };
});
vi.mock("@/lib/server/catalog", () => ({
  getProductById: mocks.getProductById,
  getProductFile: mocks.getProductFile,
}));
vi.mock("@/lib/server/file-storage", () => ({
  findStoredProductFile: mocks.findStoredProductFile,
}));
vi.mock("@/lib/server/mongodb", () => ({
  getMongoDb: mocks.getMongoDb,
  ensureCatalogIndexes: mocks.ensureCatalogIndexes,
  ensureWorkspaceIndexes: mocks.ensureWorkspaceIndexes,
}));
vi.mock("@/lib/server/razorpay", () => ({
  getRazorpayKeyId: mocks.getRazorpayKeyId,
  createRazorpayOrder: mocks.createRazorpayOrder,
  verifyRazorpaySignature: mocks.verifyRazorpaySignature,
  getRazorpayPayment: mocks.getRazorpayPayment,
  captureRazorpayPayment: mocks.captureRazorpayPayment,
  isRazorpayDummyMode: mocks.isRazorpayDummyMode,
  createDummyPaymentPayload: mocks.createDummyPaymentPayload,
}));

const orders = { insertOne: vi.fn(), updateOne: vi.fn(), findOne: vi.fn() };
const purchases = { findOne: vi.fn(), insertOne: vi.fn() };
const walletTransactions = { findOne: vi.fn() };
const notifications = { insertOne: vi.fn() };

const testDb = {
  collection: vi.fn((name: string) => {
    if (name === "orders") return orders;
    if (name === "purchases") return purchases;
    if (name === "wallet_transactions") return walletTransactions;
    if (name === "notifications") return notifications;
    throw new Error(`Unexpected collection: ${name}`);
  }),
} as unknown as Db;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getMongoDb.mockResolvedValue(testDb);
  mocks.getAuthenticatedUser.mockResolvedValue({ user: { id: "buyer-1", email: "buyer@test.com" } });
  mocks.getProductById.mockResolvedValue({
    id: "prod-999",
    name: "Rajasthan Mills & Garments",
    slug: "rajasthan-mills",
    selling_price: 999,
    original_price: 1999,
    is_published: true,
    is_demo: false,
    database_available: true,
    location_coverage: "Pan India",
    category: { name: "Manufacturing", slug: "manufacturing" },
  });
  mocks.getProductFile.mockResolvedValue({ database_object_path: "gridfs-1" });
  mocks.findStoredProductFile.mockResolvedValue({ _id: "gridfs-1" });
  mocks.getRazorpayKeyId.mockReturnValue("rzp_test_123");
  mocks.isRazorpayDummyMode.mockReturnValue(false);
  purchases.findOne.mockResolvedValue(null);
});

describe("Direct Razorpay checkout using exact product price", () => {
  it("creates a Razorpay order for the exact product selling_price (₹999 -> 99900 paise)", async () => {
    mocks.createRazorpayOrder.mockResolvedValue({
      id: "order_rzp_999",
      amount: 99900,
      currency: "INR",
    });

    const response = await createDirectOrder(
      new Request("http://localhost/api/customer/purchases/razorpay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: "prod-999" }),
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mocks.createRazorpayOrder).toHaveBeenCalledWith(99900, expect.stringMatching(/^lm_ord_/));
    expect(body.amountPaise).toBe(99900);
    expect(body.orderId).toBe("order_rzp_999");
    expect(orders.insertOne).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 999,
        amount_paise: 99900,
        payment_mode: "razorpay",
        payment_status: "pending",
      }),
    );
  });

  it("verifies captured payment and grants immediate download access", async () => {
    orders.findOne.mockResolvedValue({
      _id: "local-ord-1",
      user_id: "buyer-1",
      product_id: "prod-999",
      amount: 999,
      amount_paise: 99900,
      razorpay_order_id: "order_rzp_999",
      payment_status: "pending",
    });
    mocks.verifyRazorpaySignature.mockReturnValue(true);
    mocks.getRazorpayPayment.mockResolvedValue({
      id: "pay_rzp_999",
      order_id: "order_rzp_999",
      amount: 99900,
      currency: "INR",
      status: "captured",
    });

    const response = await verifyDirectOrder(
      new Request("http://localhost/api/customer/purchases/razorpay", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          localOrderId: "local-ord-1",
          orderId: "order_rzp_999",
          paymentId: "pay_rzp_999",
          signature: "a".repeat(64),
        }),
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.ok).toBe(true);
    expect(purchases.insertOne).toHaveBeenCalledWith(
      expect.objectContaining({
        amountPaise: 99900,
        paymentMethod: "razorpay",
        razorpayPaymentId: "pay_rzp_999",
      }),
    );
    expect(orders.updateOne).toHaveBeenCalledWith(
      { _id: "local-ord-1", user_id: "buyer-1" },
      expect.objectContaining({
        $set: expect.objectContaining({
          payment_status: "paid",
          razorpay_payment_id: "pay_rzp_999",
        }),
      }),
    );

    walletTransactions.findOne.mockResolvedValue(null);
    orders.findOne.mockResolvedValue({ payment_status: "paid" });
    await expect(
      assertPurchasePayment(testDb, "buyer-1", { _id: body.purchaseId, amountPaise: 99900 }),
    ).resolves.toBeUndefined();
  });
});
