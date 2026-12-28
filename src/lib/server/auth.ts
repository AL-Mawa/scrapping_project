import "server-only";

import {
  AdminAuthConfigurationError,
  AdminOriginError,
  assertSameOrigin,
  getAdminSessionToken,
  verifyAdminSessionToken,
} from "@/lib/server/admin-session";
import { getBuyerSessionUser } from "@/lib/server/buyer-auth";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function getAuthenticatedUser(request: Request) {
  if (["POST", "PUT", "PATCH", "DELETE"].includes(request.method.toUpperCase())) {
    try {
      assertSameOrigin(request);
    } catch (error) {
      if (error instanceof AdminOriginError) throw new ApiError(error.message, 403);
      throw new ApiError("Cross-origin requests are not allowed.", 403);
    }
  }

  const user = await getBuyerSessionUser(request);
  if (!user || !user.email) throw new ApiError("Sign in to continue.", 401);
  return { user: { id: user._id, email: user.email }, buyer: user };
}

export async function getBuyerOrAdminSession(request: Request) {
  const buyer = await getBuyerSessionUser(request);
  if (buyer?.email) {
    return { role: "buyer" as const, id: buyer._id, email: buyer.email };
  }
  const admin = await verifyAdminSessionToken(
    getAdminSessionToken(request.headers.get("cookie")),
  );
  if (admin) {
    return { role: "admin" as const, id: admin.email, email: admin.email };
  }
  throw new ApiError("Sign in to continue.", 401);
}

export async function requireAdmin(request: Request) {
  if (["POST", "PUT", "PATCH", "DELETE"].includes(request.method.toUpperCase())) {
    try {
      assertSameOrigin(request);
    } catch (error) {
      if (error instanceof AdminOriginError) {
        throw new ApiError(error.message, 403);
      }
      throw new ApiError("Cross-origin admin requests are not allowed.", 403);
    }
  }
  const session = await verifyAdminSessionToken(
    getAdminSessionToken(request.headers.get("cookie")),
  );
  if (!session) throw new ApiError("Administrator sign-in is required.", 401);
  return { user: { id: session.email, email: session.email } };
}

export function apiErrorResponse(error: unknown) {
  if (error instanceof ApiError) {
    return Response.json(
      { error: error.message },
      { status: error.status, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (error instanceof AdminAuthConfigurationError) {
    return Response.json(
      { error: error.message },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (error instanceof Error && error.name === "ServerConfigurationError") {
    return Response.json(
      { error: error.message },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
    return Response.json(
      { error: "This action has already been recorded." },
      { status: 409, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (error instanceof SyntaxError) {
    return Response.json(
      { error: "Request body must be valid JSON." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  console.error("[API] Request failed.", {
    errorName: error instanceof Error ? error.name : "UnknownError",
  });
  return Response.json(
    { error: "The request could not be completed. Check server logs." },
    { status: 500, headers: { "Cache-Control": "no-store" } },
  );
}
