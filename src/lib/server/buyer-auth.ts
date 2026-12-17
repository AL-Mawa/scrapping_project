import "server-only";

import bcrypt from "bcryptjs";
import { createHash, randomBytes, scrypt as nodeScrypt, timingSafeEqual } from "node:crypto";
import type { Document } from "mongodb";
import type { NextResponse } from "next/server";
import { ensureIdentityIndexes, getMongoDb } from "@/lib/server/mongodb";

export const BUYER_SESSION_COOKIE = "leadmarket_buyer_session";
export const BUYER_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const PASSWORD_HASH_BYTES = 64;
const SCRYPT_COST = 16384;

export type BuyerUserDocument = Omit<Document, "_id"> & {
  _id: string;
  email?: string;
  emailNormalized?: string;
  passwordHash?: string | null;
  fullName?: string;
  companyName?: string;
  emailVerified?: boolean;
  mustResetPassword?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
};

export type AuthSessionDocument = Omit<Document, "_id"> & {
  _id: string;
  userId: string;
  createdAt: Date;
  expiresAt: Date;
};

export type OneTimeTokenDocument = Omit<Document, "_id"> & {
  _id: string;
  userId: string;
  createdAt: Date;
  expiresAt: Date;
};

export type BuyerSessionUser = {
  id: string;
  email: string;
  user_metadata: {
    full_name?: string;
    company_name?: string;
  };
};

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function validatePassword(password: string) {
  return password.length >= 12 && password.length <= 256;
}

function derivePasswordHash(password: string, salt: Buffer, keyLength: number, cost: number) {
  return new Promise<Buffer>((resolve, reject) => {
    nodeScrypt(
      password,
      salt,
      keyLength,
      { N: cost, r: 8, p: 1, maxmem: 512 * 1024 * 1024 },
      (error, derivedKey) => {
        if (error) reject(error);
        else resolve(derivedKey);
      },
    );
  });
}

export async function hashPassword(password: string) {
  const passwordDigest = createHash("sha256").update(password, "utf8").digest("hex");
  return `bcrypt-sha256$${await bcrypt.hash(passwordDigest, 12)}`;
}

async function verifyLegacyScryptPassword(password: string, encodedHash: string) {
  const [algorithm, costText, saltText, hashText] = encodedHash.split("$");
  const cost = Number(costText);
  if (
    algorithm !== "scrypt" ||
    !Number.isInteger(cost) ||
    cost < 16384 ||
    cost > 131072 ||
    !saltText ||
    !hashText
  ) {
    return false;
  }

  const expected = Buffer.from(hashText, "base64url");
  if (expected.length !== PASSWORD_HASH_BYTES) return false;

  const actual = await derivePasswordHash(
    password,
    Buffer.from(saltText, "base64url"),
    expected.length,
    cost,
  );
  return timingSafeEqual(actual, expected);
}

export async function verifyPassword(password: string, encodedHash: string) {
  if (encodedHash.startsWith("bcrypt-sha256$")) {
    const bcryptHash = encodedHash.slice("bcrypt-sha256$".length);
    if (!/^\$2[aby]\$\d{2}\$/.test(bcryptHash)) return false;
    const passwordDigest = createHash("sha256").update(password, "utf8").digest("hex");
    return bcrypt.compare(passwordDigest, bcryptHash);
  }
  if (/^\$2[aby]\$\d{2}\$/.test(encodedHash)) return bcrypt.compare(password, encodedHash);
  return verifyLegacyScryptPassword(password, encodedHash);
}

function hashOpaqueToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function getCookieValue(request: Request, name: string) {
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) return null;

  const prefix = `${name}=`;
  const cookie = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  if (!cookie) return null;
  try {
    return decodeURIComponent(cookie.slice(prefix.length));
  } catch {
    return null;
  }
}

export async function createBuyerSession(userId: string) {
  const db = await getMongoDb();
  await ensureIdentityIndexes(db);

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + BUYER_SESSION_TTL_MS);
  await db.collection<AuthSessionDocument>("auth_sessions").insertOne({
    _id: hashOpaqueToken(token),
    userId,
    createdAt: new Date(),
    expiresAt,
  });
  return { token, expiresAt };
}

export async function getBuyerSessionUser(request: Request): Promise<BuyerUserDocument | null> {
  const token = getCookieValue(request, BUYER_SESSION_COOKIE);
  if (!token) return null;

  const db = await getMongoDb();
  await ensureIdentityIndexes(db);
  const session = await db.collection<AuthSessionDocument>("auth_sessions").findOne({
    _id: hashOpaqueToken(token),
    expiresAt: { $gt: new Date() },
  });
  if (!session || typeof session["userId"] !== "string") return null;

  return db.collection<BuyerUserDocument>("users").findOne({ _id: session["userId"] });
}

export async function revokeBuyerSession(request: Request) {
  const token = getCookieValue(request, BUYER_SESSION_COOKIE);
  if (!token) return;

  const db = await getMongoDb();
  await db
    .collection<AuthSessionDocument>("auth_sessions")
    .deleteOne({ _id: hashOpaqueToken(token) });
}

export function toBuyerSessionUser(user: BuyerUserDocument): BuyerSessionUser | null {
  if (!user["email"]) return null;
  return {
    id: user._id,
    email: user["email"],
    user_metadata: {
      ...(user["fullName"] ? { full_name: user["fullName"] } : {}),
      ...(user["companyName"] ? { company_name: user["companyName"] } : {}),
    },
  };
}

export function setBuyerSessionCookie(response: NextResponse, token: string, expiresAt: Date) {
  response.cookies.set(BUYER_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export function clearBuyerSessionCookie(response: NextResponse) {
  response.cookies.set(BUYER_SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
}

export function createOpaqueToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashOpaqueToken(token) };
}

export { hashOpaqueToken };
