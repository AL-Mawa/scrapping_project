import { NextResponse } from "next/server";
import { z } from "zod";
import {
  formatReviewDate,
  getInitials,
  pickAvatarTone,
  type MyReviewSummary,
  type PublicReview,
  type ReviewDocument,
} from "@/lib/reviews";
import { ApiError, apiErrorResponse, getAuthenticatedUser } from "@/lib/server/auth";
import { getBuyerSessionUser } from "@/lib/server/buyer-auth";
import { checkAuthRateLimit } from "@/lib/server/auth-rate-limit";
import { ensureReviewIndexes, getMongoDb } from "@/lib/server/mongodb";

export const runtime = "nodejs";

const reviewSchema = z.object({
  productId: z.string().trim().min(1, "Select a purchased database.").max(120),
  rating: z.number().int().min(1, "Choose a star rating from 1 to 5.").max(5),
  quote: z
    .string()
    .trim()
    .min(10, "Write at least 10 characters about your experience.")
    .max(600, "Keep your review under 600 characters."),
  role: z.string().trim().max(80).optional().default(""),
  company: z.string().trim().max(100).optional().default(""),
  city: z.string().trim().max(80).optional().default(""),
});

function toPublicReview(doc: ReviewDocument): PublicReview {
  return {
    id: doc._id,
    productId: doc.productId,
    productName: doc.productName,
    name: doc.reviewerName,
    initials: getInitials(doc.reviewerName),
    role: doc.role || "Verified buyer",
    company: doc.company,
    city: doc.city,
    industry: doc.industry || "Business database",
    rating: doc.rating,
    date: formatReviewDate(doc.updatedAt || doc.createdAt),
    quote: doc.quote,
    avatarTone: doc.avatarTone || pickAvatarTone(doc._id),
    isVerifiedPurchase: true,
  };
}

export async function GET(request: Request) {
  try {
    const db = await getMongoDb();
    await ensureReviewIndexes(db);

    const docs = await db
      .collection<ReviewDocument>("reviews")
      .find({})
      .sort({ updatedAt: -1, createdAt: -1 })
      .limit(50)
      .toArray();

    const buyer = await getBuyerSessionUser(request).catch(() => null);
    let myReviews: MyReviewSummary[] = [];

    if (buyer?._id) {
      const ownDocs = await db
        .collection<ReviewDocument>("reviews")
        .find({ userId: buyer._id })
        .toArray();
      myReviews = ownDocs.map((doc) => ({
        id: doc._id,
        productId: doc.productId,
        rating: doc.rating,
        quote: doc.quote,
        role: doc.role || "",
        company: doc.company || "",
        city: doc.city || "",
        updatedAt: (doc.updatedAt || doc.createdAt).toISOString(),
      }));
    }

    return NextResponse.json(
      {
        reviews: docs.map(toPublicReview),
        myReviews,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const { user, buyer } = await getAuthenticatedUser(request);

    const rateLimit = checkAuthRateLimit(request, "submit-review", 12);
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "Too many review updates. Please wait a few minutes and try again." },
        {
          status: 429,
          headers: {
            "Cache-Control": "no-store",
            "Retry-After": String(rateLimit.retryAfterSeconds),
          },
        },
      );
    }

    const body = await request.json();
    const parsed = reviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Please check your review details." },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    const db = await getMongoDb();
    await ensureReviewIndexes(db);

    const purchase = await db
      .collection("purchases")
      .findOne({ userId: user.id, productId: parsed.data.productId });

    if (!purchase) {
      throw new ApiError(
        "Only verified buyers who purchased this database can leave a review.",
        403,
      );
    }

    const product = await db
      .collection<{ _id: string; name?: string; categoryName?: string; category_name?: string }>(
        "products",
      )
      .findOne({ _id: parsed.data.productId });

    const reviewerName =
      buyer.fullName?.trim() ||
      (buyer.email ? buyer.email.split("@")[0]!.replace(/[._-]+/g, " ") : "LeadMarket Buyer");

    const productName =
      (typeof purchase["productName"] === "string" && purchase["productName"]) ||
      product?.name ||
      "Business database";

    const industry =
      (typeof purchase["categoryName"] === "string" && purchase["categoryName"]) ||
      product?.categoryName ||
      product?.category_name ||
      "Verified buyer";

    const company = parsed.data.company || buyer.companyName?.trim() || "";
    const now = new Date();

    const existing = await db
      .collection<ReviewDocument>("reviews")
      .findOne({ userId: user.id, productId: parsed.data.productId });

    const id = existing?._id || crypto.randomUUID();
    const avatarTone = existing?.avatarTone || pickAvatarTone(user.id);
    const createdAt = existing?.createdAt || now;

    const doc: ReviewDocument = {
      _id: id,
      userId: user.id,
      productId: parsed.data.productId,
      productName,
      industry,
      reviewerName,
      role: parsed.data.role,
      company,
      city: parsed.data.city,
      rating: parsed.data.rating,
      quote: parsed.data.quote,
      avatarTone,
      createdAt,
      updatedAt: now,
    };

    await db
      .collection<ReviewDocument>("reviews")
      .updateOne({ userId: user.id, productId: parsed.data.productId }, { $set: doc }, { upsert: true });

    return NextResponse.json(
      {
        ok: true,
        updated: Boolean(existing),
        review: toPublicReview(doc),
        myReview: {
          id: doc._id,
          productId: doc.productId,
          rating: doc.rating,
          quote: doc.quote,
          role: doc.role,
          company: doc.company,
          city: doc.city,
          updatedAt: now.toISOString(),
        } satisfies MyReviewSummary,
      },
      { status: existing ? 200 : 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const { user } = await getAuthenticatedUser(request);
    const productId = new URL(request.url).searchParams.get("productId")?.trim() || "";
    if (!productId) {
      return NextResponse.json(
        { error: "Missing productId." },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    const db = await getMongoDb();
    await ensureReviewIndexes(db);
    await db.collection<ReviewDocument>("reviews").deleteOne({ userId: user.id, productId });

    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
