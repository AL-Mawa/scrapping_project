import { NextResponse } from "next/server";
import {
  type AuthSessionDocument,
  type BuyerUserDocument,
  hashOpaqueToken,
  hashPassword,
  type OneTimeTokenDocument,
  validatePassword,
} from "@/lib/server/buyer-auth";
import { checkAuthRateLimit } from "@/lib/server/auth-rate-limit";
import { getMongoDb } from "@/lib/server/mongodb";

export async function POST(request: Request) {
  const rateLimit = checkAuthRateLimit(request, "password-reset-confirm", 10);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Too many password reset attempts. Try again later." },
      { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds) } },
    );
  }

  try {
    const body = await request.json();
    const token = typeof body.token === "string" ? body.token : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!token || token.length > 256 || !validatePassword(password)) {
      return NextResponse.json(
        {
          error:
            "The reset link is invalid or expired, or the password does not meet requirements.",
        },
        { status: 400 },
      );
    }

    const db = await getMongoDb();
    const tokenHash = hashOpaqueToken(token);
    const reset = await db.collection<OneTimeTokenDocument>("password_resets").findOne({
      _id: tokenHash,
      expiresAt: { $gt: new Date() },
    });
    if (!reset) {
      return NextResponse.json({ error: "The reset link is invalid or expired." }, { status: 400 });
    }

    const consumed = await db.collection<OneTimeTokenDocument>("password_resets").deleteOne({
      _id: tokenHash,
      expiresAt: { $gt: new Date() },
    });
    if (consumed.deletedCount !== 1) {
      return NextResponse.json({ error: "The reset link is invalid or expired." }, { status: 400 });
    }

    const passwordHash = await hashPassword(password);
    const result = await db.collection<BuyerUserDocument>("users").updateOne(
      { _id: reset["userId"] },
      {
        $set: {
          passwordHash,
          emailVerified: true,
          mustResetPassword: false,
          updatedAt: new Date(),
        },
      },
    );
    if (result.matchedCount !== 1) {
      return NextResponse.json(
        { error: "The account for this reset link could not be found." },
        { status: 404 },
      );
    }
    await db
      .collection<AuthSessionDocument>("auth_sessions")
      .deleteMany({ userId: reset["userId"] });

    return NextResponse.json(
      { message: "Password updated. You can now sign in." },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
    }
    console.error("[Auth] Password reset failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return NextResponse.json(
      { error: "Password reset is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
