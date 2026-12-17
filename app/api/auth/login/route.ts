import { NextResponse } from "next/server";
import {
  type BuyerUserDocument,
  createBuyerSession,
  normalizeEmail,
  setBuyerSessionCookie,
  toBuyerSessionUser,
  verifyPassword,
} from "@/lib/server/buyer-auth";
import { checkAuthRateLimit } from "@/lib/server/auth-rate-limit";
import { ensureIdentityIndexes, getMongoDb } from "@/lib/server/mongodb";

export async function POST(request: Request) {
  const rateLimit = checkAuthRateLimit(request, "login", 10);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Too many sign-in attempts. Try again later." },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": String(rateLimit.retryAfterSeconds),
        },
      },
    );
  }

  try {
    const body = await request.json();
    const emailNormalized = typeof body.email === "string" ? normalizeEmail(body.email) : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!emailNormalized || emailNormalized.length > 254 || !password || password.length > 256) {
      return NextResponse.json({ error: "Enter your email and password." }, { status: 400 });
    }

    const db = await getMongoDb();
    await ensureIdentityIndexes(db);
    const user = await db.collection<BuyerUserDocument>("users").findOne({ emailNormalized });
    if (!user) {
      return NextResponse.json(
        { error: "Email or password is incorrect." },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (user["mustResetPassword"]) {
      return NextResponse.json(
        { error: "This account was migrated. Use Forgot password to choose a new password." },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (!user["emailVerified"]) {
      return NextResponse.json(
        { error: "Verify your email address before signing in." },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (
      typeof user["passwordHash"] !== "string" ||
      !(await verifyPassword(password, user["passwordHash"]))
    ) {
      return NextResponse.json(
        { error: "Email or password is incorrect." },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }

    const session = await createBuyerSession(String(user._id));
    const response = NextResponse.json(
      { user: toBuyerSessionUser(user) },
      { headers: { "Cache-Control": "no-store" } },
    );
    setBuyerSessionCookie(response, session.token, session.expiresAt);
    return response;
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
    }
    console.error("[Auth] Sign-in request failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return NextResponse.json(
      { error: "Sign-in is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
