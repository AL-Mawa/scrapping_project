import { NextResponse } from "next/server";
import {
  type BuyerUserDocument,
  createBuyerSession,
  hashOpaqueToken,
  type OneTimeTokenDocument,
  setBuyerSessionCookie,
  toBuyerSessionUser,
} from "@/lib/server/buyer-auth";
import { checkAuthRateLimit } from "@/lib/server/auth-rate-limit";
import { getMongoDb } from "@/lib/server/mongodb";

export async function POST(request: Request) {
  const rateLimit = checkAuthRateLimit(request, "verify-email", 10);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Too many verification attempts. Try again later." },
      { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds) } },
    );
  }

  try {
    const body = await request.json();
    const token = typeof body.token === "string" ? body.token : "";
    if (!token || token.length > 256)
      return NextResponse.json(
        { error: "The verification link is invalid or expired." },
        { status: 400 },
      );

    const db = await getMongoDb();
    const tokenHash = hashOpaqueToken(token);
    const verification = await db.collection<OneTimeTokenDocument>("email_verifications").findOne({
      _id: tokenHash,
      expiresAt: { $gt: new Date() },
    });
    if (!verification) {
      return NextResponse.json(
        { error: "The verification link is invalid or expired." },
        { status: 400 },
      );
    }
    const consumed = await db.collection<OneTimeTokenDocument>("email_verifications").deleteOne({
      _id: tokenHash,
      expiresAt: { $gt: new Date() },
    });
    if (consumed.deletedCount !== 1) {
      return NextResponse.json(
        { error: "The verification link is invalid or expired." },
        { status: 400 },
      );
    }

    const result = await db
      .collection<BuyerUserDocument>("users")
      .findOneAndUpdate(
        { _id: verification["userId"] },
        { $set: { emailVerified: true, updatedAt: new Date() } },
        { returnDocument: "after", includeResultMetadata: false },
      );
    if (!result) {
      return NextResponse.json(
        { error: "The account for this link could not be found." },
        { status: 404 },
      );
    }

    const session = await createBuyerSession(String(result._id));
    const response = NextResponse.json(
      { user: toBuyerSessionUser(result) },
      { headers: { "Cache-Control": "no-store" } },
    );
    setBuyerSessionCookie(response, session.token, session.expiresAt);
    return response;
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
    }
    console.error("[Auth] Email verification failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return NextResponse.json(
      { error: "Email verification is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
