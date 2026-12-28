import { NextResponse } from "next/server";
import {
  type BuyerUserDocument,
  createBuyerSession,
  createOpaqueToken,
  hashPassword,
  isValidEmail,
  normalizeEmail,
  type OneTimeTokenDocument,
  setBuyerSessionCookie,
  toBuyerSessionUser,
  validatePassword,
} from "@/lib/server/buyer-auth";
import { checkAuthRateLimit } from "@/lib/server/auth-rate-limit";
import {
  assertEmailDeliveryConfigured,
  hasEmailDeliverySettings,
  sendEmailVerification,
} from "@/lib/server/email";
import { ensureIdentityIndexes, getMongoDb } from "@/lib/server/mongodb";

export async function POST(request: Request) {
  const rateLimit = checkAuthRateLimit(request, "signup", 5);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Too many sign-up attempts. Try again later." },
      { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds) } },
    );
  }

  try {
    const body = await request.json();
    const email = typeof body.email === "string" ? body.email.trim() : "";
    const emailNormalized = normalizeEmail(email);
    const password = typeof body.password === "string" ? body.password : "";
    const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
    const companyName = typeof body.companyName === "string" ? body.companyName.trim() : "";

    if (emailNormalized.length > 254 || !isValidEmail(emailNormalized)) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }
    if (!validatePassword(password)) {
      return NextResponse.json(
        { error: "Use a password between 12 and 256 characters." },
        { status: 400 },
      );
    }
    if (fullName.length > 120 || companyName.length > 160) {
      return NextResponse.json({ error: "Profile details are too long." }, { status: 400 });
    }

    const emailEnabled = hasEmailDeliverySettings();
    if (emailEnabled) {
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
    }
    const db = await getMongoDb();
    await ensureIdentityIndexes(db);

    let user = await db.collection<BuyerUserDocument>("users").findOne({ emailNormalized });
    if (user?.["mustResetPassword"]) {
      return NextResponse.json(
        { error: "This account was migrated. Use Forgot password to set a new password." },
        { status: 409 },
      );
    }
    if (user?.["emailVerified"] || (!emailEnabled && user)) {
      return NextResponse.json(
        { error: "This email is already registered. Sign in or reset your password." },
        { status: 409 },
      );
    }

    if (!user) {
      const userId = crypto.randomUUID();
      const passwordHash = await hashPassword(password);
      user = {
        _id: userId,
        email,
        emailNormalized,
        passwordHash,
        fullName,
        companyName,
        emailVerified: !emailEnabled,
        mustResetPassword: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      await db.collection<BuyerUserDocument>("users").insertOne(user);
    }

    if (!emailEnabled) {
      const buyerSession = await createBuyerSession(String(user._id));
      const response = NextResponse.json(
        {
          message: "Account created! You're now signed in.",
          user: toBuyerSessionUser(user),
          autoSignedIn: true,
        },
        { status: 201, headers: { "Cache-Control": "no-store" } },
      );
      setBuyerSessionCookie(response, buyerSession.token, buyerSession.expiresAt);
      return response;
    }

    const { token, tokenHash } = createOpaqueToken();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    if (!user) throw new Error("Unable to create the account.");
    await db
      .collection<OneTimeTokenDocument>("email_verifications")
      .deleteMany({ userId: user._id });
    await db.collection<OneTimeTokenDocument>("email_verifications").insertOne({
      _id: tokenHash,
      userId: user._id,
      expiresAt,
      createdAt: new Date(),
    });

    try {
      await sendEmailVerification(email, token);
    } catch (error) {
      await db
        .collection<OneTimeTokenDocument>("email_verifications")
        .deleteOne({ _id: tokenHash });
      console.error("[Auth] Verification email delivery failed.", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      return NextResponse.json(
        {
          error:
            "The verification email could not be sent. Check the email service settings and retry.",
        },
        { status: 503 },
      );
    }

    return NextResponse.json(
      { message: "Check your email for a verification link." },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
    }
    console.error("[Auth] Sign-up request failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return NextResponse.json(
      { error: "The sign-up request could not be completed." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
