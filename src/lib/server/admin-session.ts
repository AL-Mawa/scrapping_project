import "server-only";

import bcrypt from "bcryptjs";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Document } from "mongodb";
import { ensureAdminSessionIndexes, getMongoDb } from "@/lib/server/mongodb";

export const ADMIN_SESSION_COOKIE = "leadmarket_admin_session";
export const ADMIN_SESSION_DURATION_SECONDS = 8 * 60 * 60;

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 5;

type AdminSession = { email: string; expiresAt: number };
type AttemptBucket = { count: number; resetAt: number };
type AdminAccountDocument = Omit<Document, "_id"> & {
  _id: string;
  email: string;
  passwordHash: string;
  createdAt: Date;
  updatedAt: Date;
};
type AdminSessionDocument = Omit<Document, "_id"> & {
  _id: string;
  email: string;
  createdAt: Date;
  expiresAt: Date;
};

const globalForAdminSession = globalThis as typeof globalThis & {
  adminLoginAttempts?: Map<string, AttemptBucket>;
};

let configuredPasswordHash: { fingerprint: string; hash: Promise<string> } | undefined;

function getAttempts() {
  globalForAdminSession.adminLoginAttempts ??= new Map();
  return globalForAdminSession.adminLoginAttempts;
}

export class AdminAuthConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdminAuthConfigurationError";
  }
}

export class AdminOriginError extends Error {
  constructor(message = "Cross-origin admin requests are not allowed.") {
    super(message);
    this.name = "AdminOriginError";
  }
}

export function getAdminDemoCredentials() {
  if (process.env["ADMIN_DEMO_MODE"] !== "true" || process.env.NODE_ENV !== "development") {
    return null;
  }

  const username = process.env["ADMIN_DEMO_USERNAME"]?.trim().toLowerCase();
  const password = process.env["ADMIN_PASSWORD"];
  if (!username || !password) {
    throw new AdminAuthConfigurationError(
      "Local demo admin sign-in requires ADMIN_DEMO_USERNAME and ADMIN_PASSWORD.",
    );
  }
  if (username.length > 64 || password.length < 8 || password.length > 1024) {
    throw new AdminAuthConfigurationError("Local demo admin credentials are invalid.");
  }

  return { username, password };
}

export function isAdminDemoModeEnabled() {
  return process.env["ADMIN_DEMO_MODE"] === "true";
}

export function assertLocalDemoAdminRequest(request: Request) {
  const hostname = new URL(request.url).hostname.toLowerCase();
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(hostname)) {
    throw new AdminOriginError("Local demo admin sign-in is only available on localhost.");
  }
}

function getAdminConfig() {
  if (process.env["ADMIN_DEMO_MODE"] === "true" && process.env.NODE_ENV !== "development") {
    throw new AdminAuthConfigurationError(
      "Demo admin credentials are only allowed in development.",
    );
  }
  const demoCredentials = getAdminDemoCredentials();
  const email = demoCredentials?.username ?? process.env["ADMIN_EMAIL"]?.trim().toLowerCase();
  const password = demoCredentials?.password ?? process.env["ADMIN_PASSWORD"];
  const sessionSecret = process.env["ADMIN_SESSION_SECRET"];
  const missing = [
    !email ? (demoCredentials ? "ADMIN_DEMO_USERNAME" : "ADMIN_EMAIL") : "",
    !password ? "ADMIN_PASSWORD" : "",
    !sessionSecret ? "ADMIN_SESSION_SECRET" : "",
  ].filter(Boolean);

  if (missing.length) {
    throw new AdminAuthConfigurationError(
      `Admin authentication is not configured. Set ${missing.join(", ")} on the server.`,
    );
  }
  if (demoCredentials) {
    if (password!.length < 8) {
      throw new AdminAuthConfigurationError(
        "Local demo admin passwords must be at least 8 characters.",
      );
    }
  } else {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email!)) {
      throw new AdminAuthConfigurationError("ADMIN_EMAIL must be a valid email address.");
    }
    if (password!.length < 16) {
      throw new AdminAuthConfigurationError("ADMIN_PASSWORD must be at least 16 characters.");
    }
  }
  if (sessionSecret!.length < 32) {
    throw new AdminAuthConfigurationError("ADMIN_SESSION_SECRET must be at least 32 characters.");
  }

  return { email: email!, password: password!, sessionSecret: sessionSecret! };
}

function safeEqual(left: string, right: string) {
  const leftHash = createHash("sha256").update(left).digest();
  const rightHash = createHash("sha256").update(right).digest();
  return timingSafeEqual(leftHash, rightHash);
}

export function verifyAdminCredentials(email: string, password: string) {
  return verifyAdminPassword(email, password);
}

async function verifyAdminPassword(email: string, password: string) {
  const config = getAdminConfig();
  const emailMatches = safeEqual(email.trim().toLowerCase(), config.email);
  const fingerprint = createHash("sha256").update(config.password).digest("hex");
  if (!configuredPasswordHash || configuredPasswordHash.fingerprint !== fingerprint) {
    configuredPasswordHash = {
      fingerprint,
      hash: bcrypt.hash(config.password, 12),
    };
  }
  const passwordMatches = await bcrypt.compare(password, await configuredPasswordHash.hash);
  if (!emailMatches || !passwordMatches) return false;

  const db = await getMongoDb();
  const admins = db.collection<AdminAccountDocument>("admin_accounts");
  const passwordHash = await configuredPasswordHash.hash;
  await admins.updateOne(
    { _id: config.email },
    {
      $set: { email: config.email, passwordHash, updatedAt: new Date() },
      $setOnInsert: { createdAt: new Date() },
    },
    { upsert: true },
  );
  const admin = await admins.findOne({ _id: config.email });
  return Boolean(admin && (await bcrypt.compare(password, admin.passwordHash)));
}

export function getAdminClientAddress(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const realIp = request.headers.get("x-real-ip")?.trim();
  const address = realIp || forwarded || "unknown";
  return address.slice(0, 128);
}

export function getAdminLoginRetryAfter(address: string, now = Date.now()) {
  const bucket = getAttempts().get(address);
  if (!bucket) return 0;
  if (bucket.resetAt <= now) {
    getAttempts().delete(address);
    return 0;
  }
  if (bucket.count < MAX_LOGIN_ATTEMPTS) return 0;
  return Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
}

export function recordAdminLoginFailure(address: string, now = Date.now()) {
  const attempts = getAttempts();
  for (const [key, bucket] of attempts) {
    if (bucket.resetAt <= now) attempts.delete(key);
  }
  if (attempts.size > 2000) attempts.clear();

  const bucket = attempts.get(address);
  if (!bucket || bucket.resetAt <= now) {
    attempts.set(address, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
    return;
  }
  bucket.count += 1;
}

export function clearAdminLoginFailures(address: string) {
  getAttempts().delete(address);
}

export async function createAdminSessionToken(now = Date.now()) {
  const { sessionSecret } = getAdminConfig();
  const expiresAt = now + ADMIN_SESSION_DURATION_SECONDS * 1000;
  const payload = Buffer.from(
    JSON.stringify({
      subject: "admin",
      expiresAt,
      nonce: randomBytes(16).toString("base64url"),
    }),
  ).toString("base64url");
  const signature = createHmac("sha256", sessionSecret).update(payload).digest("base64url");
  const token = `${payload}.${signature}`;
  const db = await getMongoDb();
  await ensureAdminSessionIndexes(db);
  await db.collection<AdminSessionDocument>("admin_sessions").insertOne({
    _id: createHash("sha256").update(token).digest("hex"),
    email: getAdminConfig().email,
    createdAt: new Date(now),
    expiresAt: new Date(expiresAt),
  });
  return token;
}

export async function verifyAdminSessionToken(token: string | undefined, now = Date.now()) {
  if (!token) return null;
  const { sessionSecret, email: configuredEmail } = getAdminConfig();
  const [payload, encodedSignature, extra] = token.split(".");
  if (!payload || !encodedSignature || extra !== undefined) return null;

  const expected = createHmac("sha256", sessionSecret).update(payload).digest();
  let actual: Buffer;
  try {
    actual = Buffer.from(encodedSignature, "base64url");
  } catch {
    return null;
  }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;

  let claims: { subject?: unknown; expiresAt?: unknown; nonce?: unknown };
  try {
    claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as typeof claims;
  } catch {
    return null;
  }
  if (
    claims.subject !== "admin" ||
    typeof claims.expiresAt !== "number" ||
    claims.expiresAt <= now ||
    typeof claims.nonce !== "string"
  ) {
    return null;
  }
  const db = await getMongoDb();
  await ensureAdminSessionIndexes(db);
  const storedSession = await db.collection<AdminSessionDocument>("admin_sessions").findOne({
    _id: createHash("sha256").update(token).digest("hex"),
    email: configuredEmail,
    expiresAt: { $gt: new Date(now) },
  });
  if (!storedSession) return null;
  return { email: configuredEmail, expiresAt: claims.expiresAt } satisfies AdminSession;
}

export async function revokeAdminSessionToken(token: string | undefined) {
  if (!token) return;
  const db = await getMongoDb();
  await db
    .collection<AdminSessionDocument>("admin_sessions")
    .deleteOne({ _id: createHash("sha256").update(token).digest("hex") });
}

export function getAdminSessionToken(cookieHeader: string | null) {
  if (!cookieHeader) return undefined;
  const entry = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${ADMIN_SESSION_COOKIE}=`));
  return entry?.slice(ADMIN_SESSION_COOKIE.length + 1);
}

export function adminSessionCookie(token: string, maxAge = ADMIN_SESSION_DURATION_SECONDS) {
  const secure = process.env["NODE_ENV"] === "production" ? "; Secure" : "";
  return `${ADMIN_SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export function clearAdminSessionCookie() {
  return adminSessionCookie("", 0);
}

export function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  try {
    if (!origin || new URL(origin).origin !== new URL(request.url).origin) {
      throw new AdminOriginError();
    }
  } catch {
    throw new AdminOriginError();
  }
}
