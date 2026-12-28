import { NextResponse } from "next/server";
import { maskPreviewCell, parseCsvPreviewRows } from "@/lib/csv-utils";
import { ApiError, apiErrorResponse } from "@/lib/server/auth";
import { getProductById, getProductFile } from "@/lib/server/catalog";
import { openStoredProductFile } from "@/lib/server/file-storage";

export const runtime = "nodejs";
const MAX_PREVIEW_BYTES = 512 * 1024; // Read up to 512 KB for instant preview

async function readStreamPrefix(stream: NodeJS.ReadableStream, maxBytes: number): Promise<string> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of stream) {
    const buf =
      Buffer.isBuffer(chunk)
        ? chunk
        : typeof chunk === "string"
          ? Buffer.from(chunk, "utf8")
          : Buffer.from(chunk);
    if (total + buf.length > maxBytes) {
      chunks.push(buf.subarray(0, maxBytes - total));
      break;
    }
    chunks.push(buf);
    total += buf.length;
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function GET(request: Request) {
  try {
    const productId = new URL(request.url).searchParams.get("productId");
    if (!productId) throw new ApiError("A product ID is required.", 400);

    const product = await getProductById(productId);
    if (!product?.is_published || !product.sample_enabled) {
      return NextResponse.json(
        { headers: [], rows: [], totalSampleRows: 0, available: false },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const fileRecord = await getProductFile(productId);
    const sampleFileId = fileRecord?.sample_object_path;
    if (!sampleFileId) {
      return NextResponse.json(
        { headers: [], rows: [], totalSampleRows: 0, available: false },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const storedFile = await openStoredProductFile(sampleFileId, productId, "sample");
    if (!storedFile) {
      return NextResponse.json(
        { headers: [], rows: [], totalSampleRows: 0, available: false },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const name = storedFile.file.metadata?.originalName ?? storedFile.file.filename ?? "";
    const isCsv = name.toLowerCase().endsWith(".csv");
    if (!isCsv) {
      storedFile.stream.destroy();
      return NextResponse.json(
        { headers: [], rows: [], totalSampleRows: 0, available: false, format: "xlsx" },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const text = await readStreamPrefix(storedFile.stream, MAX_PREVIEW_BYTES);
    const table = parseCsvPreviewRows(text, 6, 8);
    const maskedRows = table.rows.map((row) =>
      row.map((cell, idx) => maskPreviewCell(table.headers[idx] ?? "", cell)),
    );

    return NextResponse.json(
      {
        headers: table.headers,
        rows: maskedRows,
        totalSampleRows: table.totalSampleRows,
        available: table.headers.length > 0,
        masked: true,
        format: "csv",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
