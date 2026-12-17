import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET as getDatabaseHealth } from "../../../app/api/admin/database-health/route";
import { DELETE, GET, POST } from "../../../app/api/admin/session/route";
import {
  ADMIN_SESSION_COOKIE,
  clearAdminLoginFailures,
  createAdminSessionToken,
  verifyAdminSessionToken,
} from "./admin-session";

const mongoMocks = vi.hoisted(() => ({
  getMongoDb: vi.fn(),
  ensureAdminSessionIndexes: vi.fn(),
}));

vi.mock("@/lib/server/mongodb", () => mongoMocks);

const email = "owner@example.test";
const password = "a-strong-admin-password-for-tests";
const sessionSecret = "test-session-secret-with-more-than-thirty-two-characters";
const adminSessions = {
  insertOne: vi.fn(),
  findOne: vi.fn(),
  deleteOne: vi.fn(),
};
let adminAccount: {
  _id: string;
  email: string;
  passwordHash: string;
  createdAt: Date;
  updatedAt: Date;
} | null = null;
const adminAccounts = {
  updateOne: vi.fn(
    async (
      filter: { _id: string },
      update: {
        $set: { email: string; passwordHash: string; updatedAt: Date };
        $setOnInsert: { createdAt: Date };
      },
    ) => {
      adminAccount = {
        _id: filter._id,
        ...update.$set,
        createdAt: adminAccount?.createdAt ?? update.$setOnInsert.createdAt,
      };
      return { acknowledged: true, upsertedId: filter._id };
    },
  ),
  findOne: vi.fn(async () => adminAccount),
};
const testDb = {
  collection: vi.fn((name: string) => {
    if (name === "admin_sessions") return adminSessions;
    if (name === "admin_accounts") return adminAccounts;
    throw new Error(`Unexpected collection: ${name}`);
  }),
};

function loginRequest(body: unknown, address = "192.0.2.20") {
  return new Request("http://localhost/api/admin/session", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "http://localhost",
      "X-Real-IP": address,
    },
    body: JSON.stringify(body),
  });
}

function sessionRequest(cookie?: string) {
  return new Request("http://localhost/api/admin/session", {
    headers: cookie ? { Cookie: cookie } : {},
  });
}

describe("environment-configured admin sessions", () => {
  beforeEach(() => {
    vi.stubEnv("ADMIN_EMAIL", email);
    vi.stubEnv("ADMIN_PASSWORD", password);
    vi.stubEnv("ADMIN_SESSION_SECRET", sessionSecret);
    vi.stubEnv("NODE_ENV", "test");
    mongoMocks.getMongoDb.mockResolvedValue(testDb);
    mongoMocks.ensureAdminSessionIndexes.mockResolvedValue(undefined);
    adminSessions.insertOne.mockResolvedValue({ acknowledged: true });
    adminSessions.findOne.mockResolvedValue({ email, expiresAt: new Date(Date.now() + 1000) });
    adminAccount = null;
    adminSessions.deleteOne.mockImplementation(async () => {
      adminSessions.findOne.mockResolvedValue(null);
      return { acknowledged: true, deletedCount: 1 };
    });
    clearAdminLoginFailures("192.0.2.20");
    clearAdminLoginFailures("192.0.2.30");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("authenticates configured credentials and issues an HttpOnly session cookie", async () => {
    const response = await POST(loginRequest({ email: email.toUpperCase(), password }));
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toContain(`${ADMIN_SESSION_COOKIE}=`);
    expect(response.headers.get("set-cookie")).toContain("HttpOnly");
    expect(response.headers.get("set-cookie")).toContain("SameSite=Lax");
    expect(response.headers.get("set-cookie")).not.toContain("Secure");
    expect(await response.json()).toEqual({ ok: true });
    expect(adminAccounts.updateOne).toHaveBeenCalledOnce();
    expect(adminAccount?.email).toBe(email);
    expect(adminAccount?.passwordHash).not.toBe(password);
    expect(adminAccount?.passwordHash).toMatch(/^\$2[aby]\$/);

    const cookie = response.headers.get("set-cookie")?.split(";")[0];
    expect((await GET(sessionRequest(cookie))).status).toBe(200);
  });

  it("authenticates local demo credentials only from localhost", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("ADMIN_DEMO_MODE", "true");
    vi.stubEnv("ADMIN_DEMO_USERNAME", "admin");
    vi.stubEnv("ADMIN_PASSWORD", "admin@123");

    const localResponse = await POST(loginRequest({ email: "admin", password: "admin@123" }));
    expect(localResponse.status).toBe(200);
    expect(adminAccount?.email).toBe("admin");

    const remoteRequest = new Request("http://192.0.2.20/api/admin/session", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://192.0.2.20",
      },
      body: JSON.stringify({ email: "admin", password: "admin@123" }),
    });
    expect((await POST(remoteRequest)).status).toBe(403);
  });

  it("rejects local demo credentials outside development", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ADMIN_DEMO_MODE", "true");
    vi.stubEnv("ADMIN_DEMO_USERNAME", "admin");
    vi.stubEnv("ADMIN_PASSWORD", "admin@123");

    const response = await POST(loginRequest({ email: "admin", password: "admin@123" }));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: "Demo admin credentials are only allowed in development.",
    });
  });

  it("reports an unavailable MongoDB connection separately from invalid credentials", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("ADMIN_DEMO_MODE", "true");
    vi.stubEnv("ADMIN_DEMO_USERNAME", "admin");
    vi.stubEnv("ADMIN_PASSWORD", "admin@123");
    mongoMocks.getMongoDb.mockRejectedValueOnce(
      Object.assign(new Error("Database unavailable"), { name: "MongoServerSelectionError" }),
    );

    const response = await POST(loginRequest({ email: "admin", password: "admin@123" }));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: "Admin sign-in is unavailable because MongoDB cannot be reached.",
    });
  });

  it("rejects incorrect credentials without revealing which field failed", async () => {
    const response = await POST(loginRequest({ email, password: "incorrect-password" }));
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Invalid email or password." });
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("does not accept a buyer bearer token as an admin session", async () => {
    const request = new Request("http://localhost/api/admin/database-health", {
      headers: { Authorization: "Bearer buyer-access-token" },
    });
    const response = await getDatabaseHealth(request);
    expect(response.status).toBe(401);
  });

  it("rejects expired sessions", async () => {
    const expiredToken = await createAdminSessionToken(Date.now() - 9 * 60 * 60 * 1000);
    await expect(verifyAdminSessionToken(expiredToken)).resolves.toBeNull();
  });

  it("clears the session cookie on logout", async () => {
    const login = await POST(loginRequest({ email, password }));
    const cookie = login.headers.get("set-cookie")?.split(";")[0];
    expect((await GET(sessionRequest(cookie))).status).toBe(200);

    const response = await DELETE(
      new Request("http://localhost/api/admin/session", {
        method: "DELETE",
        headers: { Origin: "http://localhost", Cookie: cookie ?? "" },
      }),
    );
    expect(response.status).toBe(200);
    expect(adminSessions.deleteOne).toHaveBeenCalledOnce();
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(response.headers.get("set-cookie")).toContain("HttpOnly");
    expect((await GET(sessionRequest(cookie))).status).toBe(401);
  });

  it("marks the admin cookie Secure in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const response = await POST(loginRequest({ email, password }, "192.0.2.40"));
    expect(response.headers.get("set-cookie")).toContain("Secure");
  });

  it("rate-limits repeated failed sign-in attempts", async () => {
    const address = "192.0.2.30";
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect(
        (await POST(loginRequest({ email, password: "incorrect-password" }, address))).status,
      ).toBe(401);
    }
    const response = await POST(loginRequest({ email, password }, address));
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBeTruthy();
  });
});
