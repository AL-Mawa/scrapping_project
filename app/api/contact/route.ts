import { NextResponse } from "next/server";
import { z } from "zod";
import type { ContactMessageDocument } from "@/lib/contact-messages";
import { AdminOriginError, assertSameOrigin } from "@/lib/server/admin-session";
import { ApiError, apiErrorResponse } from "@/lib/server/auth";
import { checkAuthRateLimit } from "@/lib/server/auth-rate-limit";
import { ensureContactMessageIndexes, getMongoDb } from "@/lib/server/mongodb";

export const runtime = "nodejs";

const contactSchema = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(120),
  email: z.string().trim().email("Enter a valid email address.").max(254),
  subject: z.string().trim().min(2, "Enter a subject.").max(140),
  message: z.string().trim().min(5, "Enter a brief message.").max(5000),
});

export async function POST(request: Request) {
  try {
    try {
      assertSameOrigin(request);
    } catch (error) {
      if (error instanceof AdminOriginError) throw new ApiError(error.message, 403);
      throw new ApiError("Cross-origin requests are not allowed.", 403);
    }

    const rateLimit = checkAuthRateLimit(request, "contact-message", 6);
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "Too many messages sent. Please try again later." },
        {
          status: 429,
          headers: {
            "Cache-Control": "no-store",
            "Retry-After": String(rateLimit.retryAfterSeconds),
          },
        },
      );
    }

    const body = await request.json();
    const parsed = contactSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Please check your message details." },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    const now = new Date();
    const doc: ContactMessageDocument = {
      _id: crypto.randomUUID(),
      name: parsed.data.name,
      email: parsed.data.email,
      emailNormalized: parsed.data.email.toLowerCase(),
      subject: parsed.data.subject,
      message: parsed.data.message,
      status: "new",
      createdAt: now,
      updatedAt: now,
    };

    const db = await getMongoDb();
    await ensureContactMessageIndexes(db);
    await db.collection<ContactMessageDocument>("contact_messages").insertOne(doc);

    return NextResponse.json(
      {
        ok: true,
        id: doc._id,
        message: "Message sent! Our team has received it and will reply shortly.",
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
