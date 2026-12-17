import { NextResponse } from "next/server";
import {
  createOpaqueToken,
  normalizeEmail,
  isValidEmail,
  type BuyerUserDocument,
  type OneTimeTokenDocument,
} from "@/lib/server/buyer-auth";
import { checkAuthRateLimit } from "@/lib/server/auth-rate-limit";
import { assertEmailDeliveryConfigured, sendPasswordResetEmail } from "@/lib/server/email";
import { ensureIdentityIndexes, getMongoDb } from "@/lib/server/mongodb";

export async function POST(request: Request) {
  const rateLimit = checkAuthRateLimit(request, "password-reset", 5);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Too many password reset requests. Try again later." },
      { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds) } },
    );
  }

  try {
    const body = await request.json();
    const emailNormalized = typeof body.email === "string" ? normalizeEmail(body.email) : "";
    if (emailNormalized.length > 254 || !isValidEmail(emailNormalized)) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }

    try {
      assertEmailDeliveryConfigured();
    } catch (error) {
      return NextResponse.json(
        {
          error:
            error instanceof Error
              ? error.message
              : "Email delivery is not configured. Check the server email settings.",
        },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }
    const db = await getMongoDb();
    await ensureIdentityIndexes(db);
    const user = await db.collection<BuyerUserDocument>("users").findOne({ emailNormalized });
    if (user && typeof user["email"] === "string") {
      const { token, tokenHash } = createOpaqueToken();
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
      await db.collection<OneTimeTokenDocument>("password_resets").deleteMany({ userId: user._id });
      await db.collection<OneTimeTokenDocument>("password_resets").insertOne({
        _id: tokenHash,
        userId: user._id,
        expiresAt,
        createdAt: new Date(),
      });
      try {
        await sendPasswordResetEmail(user["email"], token);
      } catch (error) {
        await db.collection<OneTimeTokenDocument>("password_resets").deleteOne({ _id: tokenHash });
        console.error("[Auth] Password reset email delivery failed.", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        return NextResponse.json(
          {
            error:
              "The password reset email could not be sent. Check the email service settings and retry.",
          },
          { status: 503, headers: { "Cache-Control": "no-store" } },
        );
      }
    }

    return NextResponse.json(
      { message: "If the account is eligible, a password reset link will be sent." },
      { status: 202, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Password reset is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
