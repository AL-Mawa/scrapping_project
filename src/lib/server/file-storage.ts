import "server-only";

import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { GridFSBucket, ObjectId, type GridFSFile } from "mongodb";
import { getMongoDb } from "@/lib/server/mongodb";

export type ProductFileKind = "database" | "sample";
export type StoredProductFile = GridFSFile & {
  metadata?: {
    productId?: string;
    kind?: ProductFileKind;
    contentType?: string;
    originalName?: string;
  };
};

async function getFileBucket() {
  return new GridFSBucket(await getMongoDb(), { bucketName: "leadmarket_files" });
}

function isObjectId(value: string) {
  return /^[a-f\d]{24}$/i.test(value);
}

export async function storeProductFile(productId: string, kind: ProductFileKind, file: File) {
  const bucket = await getFileBucket();
  const originalName = file.name.replace(/[\\/]/g, "_").slice(0, 180) || "upload";
  const extension = originalName.includes(".") ? originalName.split(".").pop() : "";
  const filename = `${productId}/${randomUUID()}${extension ? `.${extension}` : ""}`;
  const upload = bucket.openUploadStream(filename, {
    metadata: {
      productId,
      kind,
      contentType: file.type || "application/octet-stream",
      originalName,
    },
  });
  await pipeline(Readable.from([Buffer.from(await file.arrayBuffer())]), upload);
  return upload.id.toString();
}

export async function findStoredProductFile(
  fileId: string,
  productId: string,
  kind: ProductFileKind,
): Promise<StoredProductFile | null> {
  if (!isObjectId(fileId)) return null;
  const bucket = await getFileBucket();
  return (await bucket
    .find({
      _id: new ObjectId(fileId),
      "metadata.productId": productId,
      "metadata.kind": kind,
    })
    .limit(1)
    .next()) as StoredProductFile | null;
}

export async function openStoredProductFile(
  fileId: string,
  productId: string,
  kind: ProductFileKind,
) {
  const bucket = await getFileBucket();
  const file = await findStoredProductFile(fileId, productId, kind);
  if (!file) return null;
  return { file, stream: bucket.openDownloadStream(file._id) };
}

export async function deleteStoredProductFile(
  fileId: string,
  productId: string,
  kind: ProductFileKind,
) {
  const file = await findStoredProductFile(fileId, productId, kind);
  if (!file) return false;
  const bucket = await getFileBucket();
  await bucket.delete(file._id);
  return true;
}
