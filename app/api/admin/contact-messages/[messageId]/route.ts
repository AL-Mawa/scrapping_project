import { NextResponse } from "next/server";
import { z } from "zod";
import {
  CONTACT_MESSAGE_STATUSES,
  type ContactMessageDocument,
} from "@/lib/contact-messages";
import { ApiError, apiErrorResponse, requireAdmin } from "@/lib/server/auth";
import { ensureContactMessageIndexes, getMongoDb } from "@/lib/server/mongodb";

export const runtime = "nodejs";

const statusSchema = z.object({ status: z.enum(CONTACT_MESSAGE_STATUSES) });

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ messageId: string }> },
) {
  try {
    await requireAdmin(request);
    const { messageId } = await params;
    const body = await request.json();
    const parsed = statusSchema.safeParse(body);
    if (!parsed.success) throw new ApiError("Invalid status value.", 400);

    const db = await getMongoDb();
    await ensureContactMessageIndexes(db);
    const updated = await db
      .collection<ContactMessageDocument>("contact_messages")
      .findOneAndUpdate(
        { _id: messageId },
        { $set: { status: parsed.data.status, updatedAt: new Date() } },
        { returnDocument: "after", includeResultMetadata: false },
      );

    if (!updated) throw new ApiError("Contact message not found.", 404);

    return NextResponse.json(
      {
        ok: true,
        message: {
          id: updated._id,
          name: updated.name,
          email: updated.email,
          subject: updated.subject,
          message: updated.message,
          status: updated.status,
          createdAt:
            updated.createdAt instanceof Date
              ? updated.createdAt.toISOString()
              : String(updated.createdAt),
          updatedAt:
            updated.updatedAt instanceof Date
              ? updated.updatedAt.toISOString()
              : String(updated.updatedAt),
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ messageId: string }> },
) {
  try {
    await requireAdmin(request);
    const { messageId } = await params;

    const db = await getMongoDb();
    await ensureContactMessageIndexes(db);
    const result = await db
      .collection<ContactMessageDocument>("contact_messages")
      .deleteOne({ _id: messageId });

    if (result.deletedCount !== 1) throw new ApiError("Contact message not found.", 404);

    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
