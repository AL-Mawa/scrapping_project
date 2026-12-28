import { NextResponse } from "next/server";
import { z } from "zod";
import { type SampleRequestDocument } from "@/lib/sample-requests";
import { AdminOriginError, assertSameOrigin } from "@/lib/server/admin-session";
import { ApiError, apiErrorResponse } from "@/lib/server/auth";
import { checkAuthRateLimit } from "@/lib/server/auth-rate-limit";
import { ensureSampleRequestIndexes, getMongoDb } from "@/lib/server/mongodb";

export const runtime = "nodejs";

const sampleRequestSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Enter your full name.")
      .max(120, "Name must be 120 characters or fewer."),
    mobile: z.string().trim().max(24, "Mobile number is too long.").optional().default(""),
    email: z
      .string()
      .trim()
      .email("Enter a valid email address.")
      .max(254, "Email address is too long."),
    requiredDatabase: z
      .string()
      .trim()
      .min(2, "Select a required database.")
      .max(160, "Database selection is too long."),
    source: z.enum(["modal", "home_custom_form", "catalog"]).optional().default("modal"),
  })
  .superRefine((data, ctx) => {
    const mobileProvided = data.mobile.length > 0;
    if (data.source === "modal" || mobileProvided) {
      const digits = data.mobile.replace(/\D/g, "");
      if (digits.length < 7 || digits.length > 15 || !/^[+\d\s()-]+$/.test(data.mobile)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["mobile"],
          message: "Enter a valid mobile number.",
        });
      }
    }
  });

export async function POST(request: Request) {
  try {
    try {
      assertSameOrigin(request);
    } catch (error) {
      if (error instanceof AdminOriginError) throw new ApiError(error.message, 403);
      throw new ApiError("Cross-origin requests are not allowed.", 403);
    }

    const rateLimit = checkAuthRateLimit(request, "sample-request", 8);
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "Too many sample requests. Please try again later." },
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
    const parsed = sampleRequestSchema.safeParse(body);
    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message || "Please check the form details.";
      return NextResponse.json(
        { error: firstError },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    const { name, mobile, email, requiredDatabase, source } = parsed.data;
    const now = new Date();
    const doc: SampleRequestDocument = {
      _id: crypto.randomUUID(),
      name,
      mobile,
      email,
      emailNormalized: email.toLowerCase(),
      requiredDatabase,
      source,
      status: "new",
      createdAt: now,
      updatedAt: now,
    };

    const db = await getMongoDb();
    await ensureSampleRequestIndexes(db);
    await db.collection<SampleRequestDocument>("sample_requests").insertOne(doc);

    return NextResponse.json(
      {
        ok: true,
        id: doc._id,
        message: "Thank you! Your free sample request has been saved. Our team will reach out shortly.",
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
