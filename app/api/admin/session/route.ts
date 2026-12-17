import { NextResponse } from "next/server";

import {
  AdminAuthConfigurationError,
  AdminOriginError,
  adminSessionCookie,
  assertLocalDemoAdminRequest,
  assertSameOrigin,
  clearAdminLoginFailures,
  clearAdminSessionCookie,
  createAdminSessionToken,
  getAdminClientAddress,
  isAdminDemoModeEnabled,
  getAdminLoginRetryAfter,
  getAdminSessionToken,
  recordAdminLoginFailure,
  revokeAdminSessionToken,
  verifyAdminCredentials,
  verifyAdminSessionToken,
} from "@/lib/server/admin-session";

export const runtime = "nodejs";

const noStore = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  try {
    const session = await verifyAdminSessionToken(
      getAdminSessionToken(request.headers.get("cookie")),
    );
    if (!session) {
      return NextResponse.json(
        { error: "Administrator sign-in is required." },
        { status: 401, headers: noStore },
      );
    }
    return NextResponse.json({ authenticated: true }, { headers: noStore });
  } catch (error) {
    if (error instanceof AdminAuthConfigurationError) {
      return NextResponse.json({ error: error.message }, { status: 503, headers: noStore });
    }
    return NextResponse.json(
      { error: "Admin session could not be verified." },
      { status: 500, headers: noStore },
    );
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    if (isAdminDemoModeEnabled()) assertLocalDemoAdminRequest(request);
    const address = getAdminClientAddress(request);
    const retryAfter = getAdminLoginRetryAfter(address);
    if (retryAfter > 0) {
      return NextResponse.json(
        { error: "Too many sign-in attempts. Try again later." },
        { status: 429, headers: { ...noStore, "Retry-After": String(retryAfter) } },
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Enter a valid username/email and password." },
        { status: 400, headers: noStore },
      );
    }
    if (
      typeof body !== "object" ||
      body === null ||
      !("email" in body) ||
      !("password" in body) ||
      typeof body.email !== "string" ||
      typeof body.password !== "string" ||
      body.email.length > 254 ||
      body.password.length > 1024
    ) {
      return NextResponse.json(
        { error: "Enter a valid username/email and password." },
        { status: 400, headers: noStore },
      );
    }

    if (!(await verifyAdminCredentials(body.email, body.password))) {
      recordAdminLoginFailure(address);
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401, headers: noStore },
      );
    }

    clearAdminLoginFailures(address);
    const response = NextResponse.json({ ok: true }, { headers: noStore });
    response.headers.set("Set-Cookie", adminSessionCookie(await createAdminSessionToken()));
    return response;
  } catch (error) {
    if (error instanceof AdminAuthConfigurationError) {
      return NextResponse.json({ error: error.message }, { status: 503, headers: noStore });
    }
    if (error instanceof AdminOriginError) {
      return NextResponse.json({ error: error.message }, { status: 403, headers: noStore });
    }
    if (error instanceof Error && error.name === "MongoServerSelectionError") {
      return NextResponse.json(
        { error: "Admin sign-in is unavailable because MongoDB cannot be reached." },
        { status: 503, headers: noStore },
      );
    }
    return NextResponse.json(
      { error: "Admin sign-in could not be completed." },
      { status: 500, headers: noStore },
    );
  }
}

export async function DELETE(request: Request) {
  try {
    assertSameOrigin(request);
    await revokeAdminSessionToken(getAdminSessionToken(request.headers.get("cookie")));
    const response = NextResponse.json({ ok: true }, { headers: noStore });
    response.headers.set("Set-Cookie", clearAdminSessionCookie());
    return response;
  } catch (error) {
    if (!(error instanceof AdminOriginError)) {
      return NextResponse.json(
        { error: "Admin sign-out could not be completed." },
        { status: 500, headers: noStore },
      );
    }
    return NextResponse.json(
      { error: "Cross-origin admin requests are not allowed." },
      { status: 403, headers: noStore },
    );
  }
}
