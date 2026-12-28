import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "mongodb";
import { DELETE as deleteReview, GET as getReviews, POST as createReview } from "../../../app/api/reviews/route";
import { ApiError } from "@/lib/server/auth";

const mongoMocks = vi.hoisted(() => ({
  getMongoDb: vi.fn(),
  ensureReviewIndexes: vi.fn(),
}));

const authMocks = vi.hoisted(() => ({
  getAuthenticatedUser: vi.fn(),
}));

const buyerAuthMocks = vi.hoisted(() => ({
  getBuyerSessionUser: vi.fn(),
}));

vi.mock("@/lib/server/mongodb", () => mongoMocks);
vi.mock("@/lib/server/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/server/auth")>();
  return {
    ...actual,
    getAuthenticatedUser: authMocks.getAuthenticatedUser,
  };
});
vi.mock("@/lib/server/buyer-auth", () => buyerAuthMocks);

const reviewsCol = {
  find: vi.fn(),
  findOne: vi.fn(),
  updateOne: vi.fn(),
  deleteOne: vi.fn(),
};
const purchasesCol = {
  findOne: vi.fn(),
};
const productsCol = {
  findOne: vi.fn(),
};

const testDb = {
  collection: vi.fn((name: string) => {
    if (name === "reviews") return reviewsCol;
    if (name === "purchases") return purchasesCol;
    if (name === "products") return productsCol;
    throw new Error(`Unexpected collection: ${name}`);
  }),
} as unknown as Db;

beforeEach(() => {
  vi.clearAllMocks();
  mongoMocks.getMongoDb.mockResolvedValue(testDb);
  buyerAuthMocks.getBuyerSessionUser.mockResolvedValue(null);
  authMocks.getAuthenticatedUser.mockResolvedValue({
    user: { id: "user-1", email: "buyer@example.com" },
    buyer: {
      _id: "user-1",
      email: "buyer@example.com",
      fullName: "Rohan Deshmukh",
      companyName: "TexLine Exports",
    },
  });
});

describe("Verified buyer reviews API", () => {
  it("rejects unauthenticated review submission with 401", async () => {
    authMocks.getAuthenticatedUser.mockRejectedValue(new ApiError("Sign in to continue.", 401));

    const response = await createReview(
      new Request("https://leadmarket.example/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Real-IP": "198.51.100.10" },
        body: JSON.stringify({
          productId: "prod-1",
          rating: 5,
          quote: "Very clean database file with accurate columns.",
        }),
      }),
    );

    expect(response.status).toBe(401);
  });

  it("blocks buyers who have not purchased the database with 403", async () => {
    purchasesCol.findOne.mockResolvedValue(null);

    const response = await createReview(
      new Request("https://leadmarket.example/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Real-IP": "198.51.100.11" },
        body: JSON.stringify({
          productId: "prod-unowned",
          rating: 5,
          quote: "Trying to review a database I did not buy.",
        }),
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.error).toMatch(/verified buyers/i);
    expect(reviewsCol.updateOne).not.toHaveBeenCalled();
  });

  it("validates rating and review length with 400", async () => {
    const response = await createReview(
      new Request("https://leadmarket.example/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Real-IP": "198.51.100.12" },
        body: JSON.stringify({
          productId: "prod-1",
          rating: 6,
          quote: "Too short",
        }),
      }),
    );

    expect(response.status).toBe(400);
  });

  it("saves a review for a verified buyer and returns 201 without leaking userId or email", async () => {
    purchasesCol.findOne.mockResolvedValue({
      userId: "user-1",
      productId: "prod-1",
      productName: "Directors India Database",
      categoryName: "Garment",
    });
    productsCol.findOne.mockResolvedValue({
      _id: "prod-1",
      name: "Directors India Database",
      categoryName: "Garment",
    });
    reviewsCol.findOne.mockResolvedValue(null);
    reviewsCol.updateOne.mockResolvedValue({ acknowledged: true });

    const response = await createReview(
      new Request("https://leadmarket.example/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Real-IP": "198.51.100.13" },
        body: JSON.stringify({
          productId: "prod-1",
          rating: 5,
          quote: "Excellent dataset! Imported directly into our CRM with zero hassle.",
          role: "Head of Sales",
          company: "TexLine Exports",
          city: "Surat",
        }),
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.ok).toBe(true);
    expect(body.review.isVerifiedPurchase).toBe(true);
    expect(body.review.name).toBe("Rohan Deshmukh");
    expect(body.review).not.toHaveProperty("userId");
    expect(body.review).not.toHaveProperty("email");
    expect(reviewsCol.updateOne).toHaveBeenCalledTimes(1);
  });

  it("returns public reviews without private fields", async () => {
    const now = new Date("2026-12-26T06:00:00Z");
    const chain = {
      sort: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      toArray: vi.fn().mockResolvedValue([
        {
          _id: "rev-1",
          userId: "secret-user-id",
          productId: "prod-1",
          productName: "Directors India Database",
          industry: "Garment",
          reviewerName: "Rohan Deshmukh",
          role: "Head of Sales",
          company: "TexLine Exports",
          city: "Surat",
          rating: 5,
          quote: "Great quality list and instant download.",
          avatarTone: "green",
          createdAt: now,
          updatedAt: now,
        },
      ]),
    };
    reviewsCol.find.mockReturnValue(chain);

    const response = await getReviews(new Request("https://leadmarket.example/api/reviews"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.reviews).toHaveLength(1);
    expect(body.reviews[0]).not.toHaveProperty("userId");
    expect(body.reviews[0].isVerifiedPurchase).toBe(true);
  });

  it("lets a buyer delete their own review", async () => {
    reviewsCol.deleteOne.mockResolvedValue({ deletedCount: 1 });

    const response = await deleteReview(
      new Request("https://leadmarket.example/api/reviews?productId=prod-1", {
        method: "DELETE",
        headers: { Origin: "https://leadmarket.example" },
      }),
    );

    expect(response.status).toBe(200);
    expect(reviewsCol.deleteOne).toHaveBeenCalledWith({
      userId: "user-1",
      productId: "prod-1",
    });
  });
});
