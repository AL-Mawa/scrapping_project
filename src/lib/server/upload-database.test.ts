import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "mongodb";
import { parseCsvPreview, titleFromFilename } from "@/lib/csv-utils";
import { POST as uploadDatabase } from "../../../app/api/admin/upload-database/route";

const mongoMocks = vi.hoisted(() => ({
  getMongoDb: vi.fn(),
  ensureCatalogIndexes: vi.fn(),
}));
const authMocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
}));
const fileStorageMocks = vi.hoisted(() => ({
  storeProductFile: vi.fn(),
}));

vi.mock("@/lib/server/mongodb", () => mongoMocks);
vi.mock("@/lib/server/file-storage", () => fileStorageMocks);
vi.mock("@/lib/server/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/server/auth")>();
  return {
    ...actual,
    requireAdmin: authMocks.requireAdmin,
  };
});

const categories = {
  findOne: vi.fn(),
  find: vi.fn(() => ({
    sort: () => ({ limit: () => ({ next: vi.fn().mockResolvedValue(null) }) }),
  })),
  insertOne: vi.fn(),
};
const products = {
  findOne: vi.fn(),
  insertOne: vi.fn(),
};
const productFiles = {
  insertOne: vi.fn(),
};

const testDb = {
  collection: vi.fn((name: string) => {
    if (name === "categories") return categories;
    if (name === "products") return products;
    if (name === "product_files") return productFiles;
    throw new Error(`Unexpected collection: ${name}`);
  }),
} as unknown as Db;

beforeEach(() => {
  vi.clearAllMocks();
  mongoMocks.getMongoDb.mockResolvedValue(testDb);
  authMocks.requireAdmin.mockResolvedValue({ user: { id: "admin@example.com", email: "admin@example.com" } });
  categories.findOne.mockResolvedValue(null);
  products.findOne.mockResolvedValue(null);
  fileStorageMocks.storeProductFile
    .mockResolvedValueOnce("gridfs-db-id")
    .mockResolvedValueOnce("gridfs-sample-id");
});

describe("CSV utils", () => {
  it("parses headers, quoted commas, row count, and limits sample rows", () => {
    const csv = [
      "\uFEFFCompany,City,Email",
      '"Acme, Inc.",Mumbai,hello@acme.com',
      "Beta LLC,Pune,hi@beta.com",
      "Gamma Co,Delhi,info@gamma.com",
    ].join("\r\n");

    const preview = parseCsvPreview(csv, 2);
    expect(preview.headers).toEqual(["Company", "City", "Email"]);
    expect(preview.rowCount).toBe(3);
    expect(preview.sampleCsv.split("\r\n")).toHaveLength(3);
  });

  it("formats readable titles from filenames", () => {
    expect(titleFromFilename("mumbai_saas-founders_2026.csv")).toBe("Mumbai Saas Founders 2026");
  });
});

describe("POST /api/admin/upload-database", () => {
  it("stores CSV in GridFS, auto-creates category and sample, and publishes to catalog", async () => {
    const csvContent = "Company,Email,City\nAcme,a@acme.com,Mumbai\nBeta,b@beta.com,Pune\n";
    const form = new FormData();
    const csvFile = new File([csvContent], "saas_leads.csv", { type: "text/csv" });
    Object.defineProperty(csvFile, "text", { value: async () => csvContent });
    form.set("file", csvFile);
    form.set("newCategoryName", "SaaS Companies");
    form.set("originalPrice", "1999");
    form.set("sellingPrice", "999");
    form.set("publishNow", "true");
    form.set("autoSample", "true");

    const request = new Request("http://localhost/api/admin/upload-database", {
      method: "POST",
      headers: { "Content-Type": "multipart/form-data; boundary=test" },
    });
    vi.spyOn(request, "formData").mockResolvedValue(form);
    const response = await uploadDatabase(request);
    const body = await response.json();

    expect(response.status, JSON.stringify(body)).toBe(201);
    expect(body).toMatchObject({
      ok: true,
      title: "Saas Leads",
      leadCount: 2,
      published: true,
      autoSampleCreated: true,
      detectedColumns: ["Company", "Email", "City"],
    });
    expect(categories.insertOne).toHaveBeenCalledOnce();
    expect(fileStorageMocks.storeProductFile).toHaveBeenCalledTimes(2);
    expect(productFiles.insertOne).toHaveBeenCalledWith(
      expect.objectContaining({
        database_object_path: "gridfs-db-id",
        sample_object_path: "gridfs-sample-id",
      }),
    );
    expect(products.insertOne).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Saas Leads",
        lead_count: 2,
        is_demo: false,
        is_published: true,
        database_available: true,
        sample_enabled: true,
      }),
    );
  });

  it("rejects unsupported file extensions", async () => {
    const form = new FormData();
    form.set("file", new File(["hello"], "malware.exe", { type: "application/octet-stream" }));

    const request = new Request("http://localhost/api/admin/upload-database", {
      method: "POST",
      headers: { "Content-Type": "multipart/form-data; boundary=test" },
    });
    vi.spyOn(request, "formData").mockResolvedValue(form);
    const response = await uploadDatabase(request);

    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/Only CSV/);
    expect(products.insertOne).not.toHaveBeenCalled();
  });

  it("rejects selling price higher than original price", async () => {
    const form = new FormData();
    form.set("file", new File(["A,B\n1,2\n"], "leads.csv", { type: "text/csv" }));
    form.set("originalPrice", "500");
    form.set("sellingPrice", "900");

    const request = new Request("http://localhost/api/admin/upload-database", {
      method: "POST",
      headers: { "Content-Type": "multipart/form-data; boundary=test" },
    });
    vi.spyOn(request, "formData").mockResolvedValue(form);
    const response = await uploadDatabase(request);

    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/Selling price/);
    expect(products.insertOne).not.toHaveBeenCalled();
  });
});
