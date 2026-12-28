import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "mongodb";
import { POST as createSampleRequest } from "../../../app/api/sample-requests/route";
import { GET as listSampleRequests } from "../../../app/api/admin/sample-requests/route";
import {
  DELETE as deleteSampleRequest,
  PATCH as updateSampleRequest,
} from "../../../app/api/admin/sample-requests/[requestId]/route";

const mongoMocks = vi.hoisted(() => ({
  getMongoDb: vi.fn(),
  ensureSampleRequestIndexes: vi.fn(),
}));

const authMocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
}));

vi.mock("@/lib/server/mongodb", () => mongoMocks);
vi.mock("@/lib/server/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/server/auth")>();
  return {
    ...actual,
    requireAdmin: authMocks.requireAdmin,
  };
});

const sampleRequests = {
  insertOne: vi.fn(),
  find: vi.fn(),
  findOneAndUpdate: vi.fn(),
  deleteOne: vi.fn(),
};

const testDb = {
  collection: vi.fn((name: string) => {
    if (name === "sample_requests") return sampleRequests;
    throw new Error(`Unexpected collection: ${name}`);
  }),
} as unknown as Db;

beforeEach(() => {
  vi.clearAllMocks();
  mongoMocks.getMongoDb.mockResolvedValue(testDb);
  authMocks.requireAdmin.mockResolvedValue({ user: { id: "admin@example.com", email: "admin@example.com" } });
});

describe("Sample request APIs", () => {
  it("saves a valid sample request to MongoDB and returns 201", async () => {
    sampleRequests.insertOne.mockResolvedValue({ acknowledged: true });

    const response = await createSampleRequest(
      new Request("https://leadmarket.example/api/sample-requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://leadmarket.example",
          "X-Real-IP": "198.51.100.1",
        },
        body: JSON.stringify({
          name: "Rohan Mehta",
          mobile: "+91 98765 43210",
          email: "Rohan@Company.com",
          requiredDatabase: "B2B Company Database",
          source: "modal",
        }),
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.ok).toBe(true);
    expect(sampleRequests.insertOne).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Rohan Mehta",
        mobile: "+91 98765 43210",
        email: "Rohan@Company.com",
        emailNormalized: "rohan@company.com",
        requiredDatabase: "B2B Company Database",
        source: "modal",
        status: "new",
      }),
    );
  });

  it("rejects invalid mobile number and email with 400", async () => {
    const response = await createSampleRequest(
      new Request("https://leadmarket.example/api/sample-requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://leadmarket.example",
          "X-Real-IP": "198.51.100.2",
        },
        body: JSON.stringify({
          name: "Test",
          mobile: "123",
          email: "not-an-email",
          requiredDatabase: "B2B Company Database",
        }),
      }),
    );

    expect(response.status).toBe(400);
    expect(sampleRequests.insertOne).not.toHaveBeenCalled();
  });

  it("rejects cross-origin submissions with 403", async () => {
    const response = await createSampleRequest(
      new Request("https://leadmarket.example/api/sample-requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://evil.example",
          "X-Real-IP": "198.51.100.3",
        },
        body: JSON.stringify({
          name: "Rohan",
          mobile: "+91 98765 43210",
          email: "rohan@company.com",
          requiredDatabase: "B2B Company Database",
        }),
      }),
    );

    expect(response.status).toBe(403);
    expect(sampleRequests.insertOne).not.toHaveBeenCalled();
  });

  it("lists requests for admin", async () => {
    const now = new Date("2026-12-23T04:40:00.000Z");
    sampleRequests.find.mockReturnValue({
      sort: () => ({
        limit: () => ({
          toArray: vi.fn().mockResolvedValue([
            {
              _id: "req-1",
              name: "Priya",
              mobile: "9876543210",
              email: "priya@example.com",
              requiredDatabase: "SaaS & Tech Decision Makers",
              source: "modal",
              status: "new",
              createdAt: now,
              updatedAt: now,
            },
          ]),
        }),
      }),
    });

    const response = await listSampleRequests(
      new Request("https://leadmarket.example/api/admin/sample-requests"),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.requests).toHaveLength(1);
    expect(body.requests[0]).toMatchObject({
      id: "req-1",
      name: "Priya",
      status: "new",
      createdAt: now.toISOString(),
    });
  });

  it("updates status and deletes a sample request for admin", async () => {
    const now = new Date("2026-12-23T04:45:00.000Z");
    sampleRequests.findOneAndUpdate.mockResolvedValue({
      _id: "req-1",
      name: "Priya",
      mobile: "9876543210",
      email: "priya@example.com",
      requiredDatabase: "SaaS & Tech Decision Makers",
      source: "modal",
      status: "sent",
      createdAt: now,
      updatedAt: now,
    });

    const patchRes = await updateSampleRequest(
      new Request("https://leadmarket.example/api/admin/sample-requests/req-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "sent" }),
      }),
      { params: Promise.resolve({ requestId: "req-1" }) },
    );
    expect(patchRes.status).toBe(200);
    expect((await patchRes.json()).request.status).toBe("sent");

    sampleRequests.deleteOne.mockResolvedValue({ deletedCount: 1 });
    const delRes = await deleteSampleRequest(
      new Request("https://leadmarket.example/api/admin/sample-requests/req-1", {
        method: "DELETE",
      }),
      { params: Promise.resolve({ requestId: "req-1" }) },
    );
    expect(delRes.status).toBe(200);
  });

  it("allows home_custom_form submissions without a mobile number", async () => {
    sampleRequests.insertOne.mockResolvedValue({ acknowledged: true });

    const response = await createSampleRequest(
      new Request("https://leadmarket.example/api/sample-requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://leadmarket.example",
          "X-Real-IP": "198.51.100.4",
        },
        body: JSON.stringify({
          name: "Custom List (arjun)",
          mobile: "",
          email: "arjun@outbound.in",
          requiredDatabase: "SaaS (Bengaluru, India) — 10,000 leads",
          source: "home_custom_form",
        }),
      }),
    );

    expect(response.status).toBe(201);
    expect(sampleRequests.insertOne).toHaveBeenCalledWith(
      expect.objectContaining({
        mobile: "",
        emailNormalized: "arjun@outbound.in",
        source: "home_custom_form",
        status: "new",
      }),
    );
  });
});
