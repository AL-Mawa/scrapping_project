import { beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "../../../app/api/admin/products/route";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  ensureCatalogIndexes: vi.fn(),
  getMongoDb: vi.fn(),
  storeProductFile: vi.fn(),
  deleteStoredProductFile: vi.fn(),
}));

vi.mock("@/lib/server/auth", () => ({
  ApiError: class ApiError extends Error {
    constructor(
      message: string,
      readonly status: number,
    ) {
      super(message);
    }
  },
  apiErrorResponse: (error: unknown) =>
    Response.json(
      { error: error instanceof Error ? error.message : "Request failed." },
      {
        status:
          typeof error === "object" &&
          error !== null &&
          "status" in error &&
          typeof error.status === "number"
            ? error.status
            : 500,
      },
    ),
  requireAdmin: mocks.requireAdmin,
}));

vi.mock("@/lib/server/mongodb", () => mocks);
vi.mock("@/lib/server/file-storage", () => ({
  storeProductFile: mocks.storeProductFile,
  deleteStoredProductFile: mocks.deleteStoredProductFile,
}));

const products = {
  insertOne: vi.fn(),
  updateOne: vi.fn(),
  updateMany: vi.fn(),
};
const productFiles = {
  findOne: vi.fn(),
  updateOne: vi.fn(),
};
const db = {
  collection: vi.fn((name: string) => {
    if (name === "products") return products;
    if (name === "product_files") return productFiles;
    throw new Error(`Unexpected collection: ${name}`);
  }),
};

describe("admin product upload", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getMongoDb.mockResolvedValue(db);
    mocks.ensureCatalogIndexes.mockResolvedValue(undefined);
    mocks.requireAdmin.mockResolvedValue(undefined);
    mocks.storeProductFile.mockResolvedValue("private-gridfs-file-id");
    mocks.deleteStoredProductFile.mockResolvedValue(true);
    products.insertOne.mockResolvedValue({ acknowledged: true });
    products.updateMany.mockResolvedValue({ acknowledged: true });
    productFiles.findOne.mockResolvedValue(null);
    productFiles.updateOne.mockResolvedValue({ acknowledged: true });
  });

  it("stores an uploaded database privately and can unpublish other listings", async () => {
    const form = new FormData();
    form.set(
      "payload",
      JSON.stringify({
        name: "Directors India Database",
        slug: "directors-india-database",
        category_id: "directors-category",
        description: "India-wide database of 10,000 director records.",
        lead_count: 10000,
        location_coverage: "India",
        original_price: 999,
        selling_price: 999,
        is_demo: false,
        is_published: true,
        sample_enabled: false,
      }),
    );
    const workbook = new File(["private workbook"], "Directors_India_Testing_10000.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    form.set("databaseFile", workbook);
    form.set("unpublishOthers", "true");

    const request = new Request("http://localhost/api/admin/products", {
      method: "POST",
      headers: { "Content-Type": "multipart/form-data; boundary=test" },
    });
    vi.spyOn(request, "formData").mockResolvedValue(form);
    const response = await POST(request);

    const result = await response.json();
    expect(response.status, JSON.stringify(result)).toBe(200);
    expect(mocks.storeProductFile).toHaveBeenCalledWith(expect.any(String), "database", workbook);
    expect(products.insertOne).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Directors India Database",
        category_id: "directors-category",
        is_demo: false,
        is_published: true,
        database_available: true,
      }),
    );
    expect(productFiles.updateOne).toHaveBeenCalledWith(
      { product_id: expect.any(String) },
      expect.objectContaining({
        $set: expect.objectContaining({
          database_object_path: "private-gridfs-file-id",
        }),
        $setOnInsert: expect.objectContaining({ sample_object_path: null }),
      }),
      { upsert: true },
    );
    expect(productFiles.updateOne.mock.calls[0]?.[1]?.$setOnInsert).not.toHaveProperty(
      "database_object_path",
    );
    expect(products.updateMany).toHaveBeenCalledWith(
      { $nor: [{ _id: expect.any(String) }, { id: expect.any(String) }] },
      { $set: expect.objectContaining({ is_published: false }) },
    );
  });
});
