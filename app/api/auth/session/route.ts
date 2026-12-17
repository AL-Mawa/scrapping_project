import { NextResponse } from "next/server";
import {
  clearBuyerSessionCookie,
  getBuyerSessionUser,
  revokeBuyerSession,
  toBuyerSessionUser,
  type BuyerUserDocument,
} from "@/lib/server/buyer-auth";
import { ApiError, apiErrorResponse, getAuthenticatedUser } from "@/lib/server/auth";
import { getMongoDb } from "@/lib/server/mongodb";

export async function GET(request: Request) {
  try {
    const user = await getBuyerSessionUser(request);
    return NextResponse.json(
      { user: user ? toBuyerSessionUser(user) : null },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const { user } = await getAuthenticatedUser(request);
    const body = await request.json();
    const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
    const companyName = typeof body.companyName === "string" ? body.companyName.trim() : "";
    if (fullName.length > 120 || companyName.length > 160) {
      throw new ApiError("Profile details are too long.", 400);
    }

    const db = await getMongoDb();
    const result = await db
      .collection<BuyerUserDocument>("users")
      .findOneAndUpdate(
        { _id: user.id },
        { $set: { fullName, companyName, updatedAt: new Date() } },
        { returnDocument: "after", includeResultMetadata: false },
      );
    if (!result) throw new ApiError("Your account could not be found.", 404);
    return NextResponse.json(
      { user: toBuyerSessionUser(result) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function DELETE(request: Request) {
  try {
    await revokeBuyerSession(request);
    const response = NextResponse.json(
      { message: "Signed out." },
      { headers: { "Cache-Control": "no-store" } },
    );
    clearBuyerSessionCookie(response);
    return response;
  } catch (error) {
    return apiErrorResponse(error);
  }
}
