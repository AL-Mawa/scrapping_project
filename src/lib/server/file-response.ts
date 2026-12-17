import "server-only";

import { Readable } from "node:stream";

export function streamFileResponse(
  stream: Readable,
  filename: string,
  contentType: string | undefined,
) {
  const safeFilename = filename.replace(/[\r\n"\\]/g, "_").slice(0, 180) || "download";
  const safeContentType =
    contentType && /^[\w!#$&^_.+-]+\/[\w!#$&^_.+-]+$/.test(contentType)
      ? contentType
      : "application/octet-stream";
  const body = Readable.toWeb(stream) as unknown as ReadableStream<Uint8Array>;
  return new Response(body, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="${safeFilename}"; filename*=UTF-8''${encodeURIComponent(safeFilename)}`,
      "Content-Type": safeContentType,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
