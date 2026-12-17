import {
  demoCustomerDataKey,
  emptyDemoCustomerData,
  loadDemoCustomerData,
} from "@/lib/demo-customer-data";

describe("loadDemoCustomerData", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it("returns an empty workspace when no session data exists", () => {
    expect(loadDemoCustomerData()).toEqual(emptyDemoCustomerData);
  });

  it("migrates existing demo orders into the customer workspace", () => {
    window.sessionStorage.setItem(
      "leadmarket-demo-orders",
      JSON.stringify([
        {
          id: "DEMO-1",
          productId: "product-1",
          productName: "Directors Database",
          productSlug: "directors",
          amount: 1250,
          createdAt: "2026-01-01T10:00:00.000Z",
          outcome: "completed",
        },
        {
          id: "DEMO-2",
          productId: "product-2",
          productName: "Schools Database",
          productSlug: "schools",
          amount: 900,
          createdAt: "2026-01-02T10:00:00.000Z",
          outcome: "failed",
        },
      ]),
    );

    const data = loadDemoCustomerData();

    expect(data.purchases).toHaveLength(2);
    expect(data.purchases[0]).toMatchObject({
      id: "DEMO-1",
      productName: "Directors Database",
      outcome: "completed",
      status: "New",
      notes: "",
      reviewAt: "",
    });
    expect(data.purchases[1]?.outcome).toBe("failed");
  });

  it("rejects malformed saved workspace data", () => {
    window.sessionStorage.setItem(demoCustomerDataKey, JSON.stringify({ purchases: [] }));

    expect(() => loadDemoCustomerData()).toThrow("Saved demo customer data is invalid.");
  });
});
