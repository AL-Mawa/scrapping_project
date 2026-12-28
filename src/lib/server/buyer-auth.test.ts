import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "mongodb";
import { POST as login } from "../../../app/api/auth/login/route";
import { POST as signup } from "../../../app/api/auth/signup/route";
import { GET as getSession } from "../../../app/api/auth/session/route";
import { DELETE as logout } from "../../../app/api/auth/session/route";
import { GET as getProtectedWorkspace } from "../../../app/api/customer/workspace/route";
import { getAuthenticatedUser } from "@/lib/server/auth";
import { getBuyerSessionUser, hashPassword, type BuyerUserDocument } from "@/lib/server/buyer-auth";

const mongoMocks = vi.hoisted(() => ({
  getMongoDb: vi.fn(),
  ensureIdentityIndexes: vi.fn(),
}));

vi.mock("@/lib/server/mongodb", () => mongoMocks);

const users = {
  findOne: vi.fn(),
  insertOne: vi.fn(),
};
const authSessions = {
  findOne: vi.fn(),
  insertOne: vi.fn(),
  deleteOne: vi.fn(),
};
const testDb = {
  collection: vi.fn((name: string) => {
    if (name === "users") return users;
    if (name === "auth_sessions") return authSessions;
    throw new Error(`Unexpected collection: ${name}`);
  }),
} as unknown as Db;

beforeEach(() => {
  vi.clearAllMocks();
  mongoMocks.getMongoDb.mockResolvedValue(testDb);
});

describe("MongoDB buyer authentication", () => {
  it("authenticates with a valid password and issues an HttpOnly session cookie", async () => {
    const passwordHash = await hashPassword("Correct horse battery staple 9");
    const user: BuyerUserDocument = {
      _id: "buyer-1",
      email: "buyer@example.com",
      emailNormalized: "buyer@example.com",
      passwordHash,
      emailVerified: true,
      fullName: "Buyer",
    };
    users.findOne.mockResolvedValue(user);
    authSessions.insertOne.mockResolvedValue({ acknowledged: true });

    const response = await login(
      new Request("https://leadmarket.example/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Real-IP": "192.0.2.10",
        },
        body: JSON.stringify({
          email: "BUYER@example.com",
          password: "Correct horse battery staple 9",
        }),
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toContain("leadmarket_buyer_session=");
    expect(response.headers.get("set-cookie")).toContain("HttpOnly");
    expect(body.user).toMatchObject({ id: "buyer-1", email: "buyer@example.com" });
    expect(JSON.stringify(body)).not.toContain("passwordHash");
    expect(authSessions.insertOne).toHaveBeenCalledOnce();

    authSessions.findOne.mockResolvedValue({
      _id: "hashed-session-token",
      userId: "buyer-1",
      expiresAt: new Date(Date.now() + 60_000),
    });
    users.findOne.mockResolvedValue(user);
    const cookie = response.headers.get("set-cookie")?.split(";")[0];
    const sessionResponse = await getSession(
      new Request("https://leadmarket.example/api/auth/session", {
        headers: cookie ? { Cookie: cookie } : {},
      }),
    );
    expect(await sessionResponse.json()).toMatchObject({
      user: { id: "buyer-1", email: "buyer@example.com" },
    });
  });

  it("rejects incorrect credentials without issuing a session", async () => {
    users.findOne.mockResolvedValue({
      _id: "buyer-2",
      email: "buyer@example.com",
      emailVerified: true,
      passwordHash: await hashPassword("Correct horse battery staple 9"),
    });

    const response = await login(
      new Request("https://leadmarket.example/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Real-IP": "192.0.2.11",
        },
        body: JSON.stringify({ email: "buyer@example.com", password: "incorrect password" }),
      }),
    );

    expect(response.status).toBe(401);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(authSessions.insertOne).not.toHaveBeenCalled();
  });

  it("does not accept a bearer token as buyer authentication", async () => {
    const request = new Request("https://leadmarket.example/api/customer/workspace", {
      headers: { Authorization: "Bearer arbitrary-token" },
    });

    await expect(getAuthenticatedUser(request)).rejects.toMatchObject({ status: 401 });
  });

  it("denies access to protected buyer APIs without a MongoDB session", async () => {
    const response = await getProtectedWorkspace(
      new Request("https://leadmarket.example/api/customer/workspace"),
    );

    expect(response.status).toBe(401);
  });

  it("treats an expired MongoDB session as unauthenticated", async () => {
    authSessions.findOne.mockResolvedValue(null);
    const request = new Request("https://leadmarket.example/api/auth/session", {
      headers: { Cookie: "leadmarket_buyer_session=expired-token" },
    });

    await expect(getBuyerSessionUser(request)).resolves.toBeNull();
    expect(authSessions.findOne).toHaveBeenCalledWith(
      expect.objectContaining({ expiresAt: expect.objectContaining({ $gt: expect.any(Date) }) }),
    );
  });

  it("revokes the current session on logout and expires its cookie", async () => {
    authSessions.deleteOne.mockResolvedValue({ acknowledged: true, deletedCount: 1 });
    const request = new Request("https://leadmarket.example/api/auth/session", {
      method: "DELETE",
      headers: { Cookie: "leadmarket_buyer_session=session-token" },
    });

    const response = await logout(request);

    expect(response.status).toBe(200);
    expect(authSessions.deleteOne).toHaveBeenCalledOnce();
    expect(response.headers.get("set-cookie")).toContain("Expires=Thu, 01 Jan 1970");
  });

  it("creates a verified user directly in MongoDB when SMTP settings are not configured", async () => {
    const emailVars = [
      "SMTP_HOST",
      "SMTP_PORT",
      "SMTP_USER",
      "SMTP_PASSWORD",
      "SMTP_FROM",
      "APP_BASE_URL",
    ] as const;
    const saved = Object.fromEntries(emailVars.map((name) => [name, process.env[name]]));
    for (const name of emailVars) delete process.env[name];

    try {
      users.findOne.mockResolvedValue(null);
      users.insertOne.mockResolvedValue({ acknowledged: true });
      authSessions.insertOne.mockResolvedValue({ acknowledged: true });

      const response = await signup(
        new Request("https://leadmarket.example/api/auth/signup", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Real-IP": "192.0.2.20",
          },
          body: JSON.stringify({
            email: "NewBuyer@example.com",
            password: "Correct horse battery staple 9",
            fullName: "New Buyer",
            companyName: "Example Co",
          }),
        }),
      );
      const body = await response.json();

      expect(response.status).toBe(201);
      expect(body.autoSignedIn).toBe(true);
      expect(body.message).toBe("Account created! You're now signed in.");
      expect(response.headers.get("set-cookie")).toContain("leadmarket_buyer_session=");
      expect(users.insertOne).toHaveBeenCalledWith(
        expect.objectContaining({
          email: "NewBuyer@example.com",
          emailNormalized: "newbuyer@example.com",
          fullName: "New Buyer",
          companyName: "Example Co",
          emailVerified: true,
          mustResetPassword: false,
        }),
      );
    } finally {
      for (const name of emailVars) {
        if (saved[name] === undefined) delete process.env[name];
        else process.env[name] = saved[name];
      }
    }
  });

  it("rejects duplicate unverified email on signup when SMTP settings are not configured", async () => {
    const emailVars = [
      "SMTP_HOST",
      "SMTP_PORT",
      "SMTP_USER",
      "SMTP_PASSWORD",
      "SMTP_FROM",
      "APP_BASE_URL",
    ] as const;
    const saved = Object.fromEntries(emailVars.map((name) => [name, process.env[name]]));
    for (const name of emailVars) delete process.env[name];

    try {
      users.findOne.mockResolvedValue({
        _id: "buyer-existing",
        email: "existing@example.com",
        emailNormalized: "existing@example.com",
        emailVerified: false,
      });

      const response = await signup(
        new Request("https://leadmarket.example/api/auth/signup", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Real-IP": "192.0.2.21",
          },
          body: JSON.stringify({
            email: "existing@example.com",
            password: "Correct horse battery staple 9",
            fullName: "Existing Buyer",
          }),
        }),
      );

      expect(response.status).toBe(409);
      expect(users.insertOne).not.toHaveBeenCalled();
    } finally {
      for (const name of emailVars) {
        if (saved[name] === undefined) delete process.env[name];
        else process.env[name] = saved[name];
      }
    }
  });
});
