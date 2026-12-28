import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, apiErrorResponse, requireAdmin } from "@/lib/server/auth";
import { ensureSampleRequestIndexes, getMongoDb } from "@/lib/server/mongodb";
import {
  SAMPLE_REQUEST_STATUSES,
  type SampleRequestDocument,
} from "@/lib/sample-requests";

export const runtime = "nodejs";

const statusSchema = z.object({
  status: z.enum(SAMPLE_REQUEST_STATUSES),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ requestId: string }> },
) {
  try {
    await requireAdmin(request);
    const { requestId } = await params;
    const body = await request.json();
    const parsed = statusSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError("Invalid status value.", 400);
    }

    const db = await getMongoDb();
    await ensureSampleRequestIndexes(db);
    const updated = await db
      .collection<SampleRequestDocument>("sample_requests")
      .findOneAndUpdate(
        { _id: requestId },
        { $set: { status: parsed.data.status, updatedAt: new Date() } },
        { returnDocument: "after", includeResultMetadata: false },
      );

    if (!updated) throw new ApiError("Sample request not found.", 404);

    return NextResponse.json(
      {
        ok: true,
        request: {
          id: updated._id,
          name: updated.name,
          mobile: updated.mobile,
          email: updated.email,
          requiredDatabase: updated.requiredDatabase,
          source: updated.source,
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
  { params }: { params: Promise<{ requestId: string }> },
) {
  try {
    await requireAdmin(request);
    const { requestId } = await params;

    const db = await getMongoDb();
    await ensureSampleRequestIndexes(db);
    const result = await db
      .collection<SampleRequestDocument>("sample_requests")
      .deleteOne({ _id: requestId });

    if (result.deletedCount !== 1) throw new ApiError("Sample request not found.", 404);

    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
