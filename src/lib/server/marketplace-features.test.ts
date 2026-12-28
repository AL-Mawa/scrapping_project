import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "mongodb";
import { maskPreviewCell, parseCsvPreviewRows } from "@/lib/csv-utils";
import { POST as createContactMessage } from "../../../app/api/contact/route";
import { GET as listAdminCustomers } from "../../../app/api/admin/customers/route";
import { GET as getAdminSummary } from "../../../app/api/admin/summary/route";

const mongoMocks = vi.hoisted(() => ({
  getMongoDb: vi.fn(),
  ensureIdentityIndexes: vi.fn(),
  ensureWorkspaceIndexes: vi.fn(),
  ensureSampleRequestIndexes: vi.fn(),
  ensureContactMessageIndexes: vi.fn(),
}));
const authMocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
}));

vi.mock("@/lib/server/mongodb", () => mongoMocks);
vi.mock("@/lib/server/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/server/auth")>();
  return { ...actual, requireAdmin: authMocks.requireAdmin };
});

const contactMessages = {
  insertOne: vi.fn(),
  countDocuments: vi.fn(),
};
const users = {
  find: vi.fn(),
  countDocuments: vi.fn(),
};
const wallets = {
  find: vi.fn(),
};
const purchases = {
  aggregate: vi.fn(),
};
const sampleRequests = {
  countDocuments: vi.fn(),
};
const topups = {
  countDocuments: vi.fn(),
};

const testDb = {
  collection: vi.fn((name: string) => {
    if (name === "contact_messages") return contactMessages;
    if (name === "users") return users;
    if (name === "wallets") return wallets;
    if (name === "purchases") return purchases;
    if (name === "sample_requests") return sampleRequests;
    if (name === "topups") return topups;
    throw new Error(`Unexpected collection: ${name}`);
  }),
} as unknown as Db;

beforeEach(() => {
  vi.clearAllMocks();
  mongoMocks.getMongoDb.mockResolvedValue(testDb);
  authMocks.requireAdmin.mockResolvedValue({ user: { id: "admin@example.com", email: "admin@example.com" } });
});

describe("CSV preview masking helpers", () => {
  it("masks emails and phone numbers while leaving company names visible", () => {
    expect(maskPreviewCell("Work Email", "rohan@cloudscale.in")).toBe("r***@cloudscale.in");
    expect(maskPreviewCell("Mobile", "+91 98765 43210")).toBe("••••••3210");
    expect(maskPreviewCell("Company", "CloudScale India")).toBe("CloudScale India");
  });

  it("parses bounded preview table rows", () => {
    const csv = "Company,Email\nAcme,a@acme.com\nBeta,b@beta.com\nGamma,c@gamma.com\n";
    const table = parseCsvPreviewRows(csv, 2, 5);
    expect(table.headers).toEqual(["Company", "Email"]);
    expect(table.rows).toHaveLength(2);
    expect(table.totalSampleRows).toBe(3);
  });
});

describe("Contact, customers, and summary APIs", () => {
  it("saves valid contact messages and rejects cross-origin calls", async () => {
    contactMessages.insertOne.mockResolvedValue({ acknowledged: true });
    const okRes = await createContactMessage(
      new Request("https://leadmarket.example/api/contact", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://leadmarket.example",
          "X-Real-IP": "203.0.113.1",
        },
        body: JSON.stringify({
          name: "Priya Nair",
          email: "priya@example.com",
          subject: "Need custom list",
          message: "Looking for 5,000 hospital contacts in Pune.",
        }),
      }),
    );
    expect(okRes.status).toBe(201);
    expect(contactMessages.insertOne).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Priya Nair",
        emailNormalized: "priya@example.com",
        status: "new",
      }),
    );

    const badOrigin = await createContactMessage(
      new Request("https://leadmarket.example/api/contact", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://evil.example",
          "X-Real-IP": "203.0.113.2",
        },
        body: JSON.stringify({
          name: "Priya",
          email: "priya@example.com",
          subject: "Test",
          message: "Hello there!",
        }),
      }),
    );
    expect(badOrigin.status).toBe(403);
  });

  it("lists customers with wallet and purchase totals and without passwordHash", async () => {
    users.find.mockReturnValue({
      sort: () => ({
        limit: () => ({
          toArray: vi.fn().mockResolvedValue([
            {
              _id: "u1",
              email: "buyer@example.com",
              fullName: "Buyer One",
              companyName: "Acme",
              emailVerified: true,
              createdAt: new Date("2026-12-22T12:00:00.000Z"),
            },
          ]),
        }),
      }),
    });
    wallets.find.mockReturnValue({
      toArray: vi.fn().mockResolvedValue([{ _id: "u1", userId: "u1", balancePaise: 150000 }]),
    });
    purchases.aggregate.mockReturnValue({
      toArray: vi.fn().mockResolvedValue([{ _id: "u1", count: 3 }]),
    });

    const response = await listAdminCustomers(
      new Request("https://leadmarket.example/api/admin/customers"),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.customers[0]).toMatchObject({
      id: "u1",
      email: "buyer@example.com",
      walletBalancePaise: 150000,
      purchaseCount: 3,
      emailVerified: true,
    });
    expect(JSON.stringify(body)).not.toContain("passwordHash");
  });

  it("returns admin summary counts", async () => {
    users.countDocuments.mockResolvedValue(4);
    sampleRequests.countDocuments.mockResolvedValue(2);
    contactMessages.countDocuments.mockResolvedValue(5);
    topups.countDocuments.mockResolvedValue(1);

    const response = await getAdminSummary(
      new Request("https://leadmarket.example/api/admin/summary"),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      customers: 4,
      newSampleRequests: 2,
      unreadMessages: 5,
      pendingTopups: 1,
    });
  });
});
