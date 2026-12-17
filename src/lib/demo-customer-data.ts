export type DemoWorkspaceStatus = "New" | "Reviewing" | "In use" | "Follow-up" | "Archived";

export type DemoPurchaseOutcome = "completed" | "failed";

export type DemoActivity = {
  id: string;
  message: string;
  createdAt: string;
};

export type DemoPurchase = {
  id: string;
  productId: string;
  productName: string;
  productSlug: string;
  categoryName: string;
  location: string;
  amount: number;
  credits: number;
  createdAt: string;
  outcome: DemoPurchaseOutcome;
  status: DemoWorkspaceStatus;
  notes: string;
  reviewAt: string;
  activity: DemoActivity[];
};

export type DemoCreditTransaction = {
  id: string;
  type: "demo_grant" | "demo_spend";
  credits: number;
  description: string;
  balanceAfter: number;
  createdAt: string;
};

export type DemoNotification = {
  id: string;
  type: "purchase" | "wallet" | "reminder";
  title: string;
  message: string;
  href: string;
  createdAt: string;
  read: boolean;
};

export type DemoCustomerData = {
  walletCredits: number;
  purchases: DemoPurchase[];
  transactions: DemoCreditTransaction[];
  notifications: DemoNotification[];
};

export const demoCustomerDataKey = "leadmarket-demo-customer-v1";
const legacyDemoOrdersKey = "leadmarket-demo-orders";

type LegacyDemoOrder = {
  id: string;
  productId: string;
  productName: string;
  productSlug: string;
  amount: number;
  createdAt: string;
  outcome: DemoPurchaseOutcome;
};

export const emptyDemoCustomerData: DemoCustomerData = {
  walletCredits: 0,
  purchases: [],
  transactions: [],
  notifications: [],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDemoActivity(value: unknown): value is DemoActivity {
  if (!isRecord(value)) return false;
  return (
    typeof value["id"] === "string" &&
    typeof value["message"] === "string" &&
    typeof value["createdAt"] === "string"
  );
}

function isDemoPurchase(value: unknown): value is DemoPurchase {
  if (!isRecord(value)) return false;
  return (
    typeof value["id"] === "string" &&
    typeof value["productId"] === "string" &&
    typeof value["productName"] === "string" &&
    typeof value["productSlug"] === "string" &&
    typeof value["categoryName"] === "string" &&
    typeof value["location"] === "string" &&
    typeof value["amount"] === "number" &&
    Number.isFinite(value["amount"]) &&
    typeof value["credits"] === "number" &&
    Number.isFinite(value["credits"]) &&
    typeof value["createdAt"] === "string" &&
    (value["outcome"] === "completed" || value["outcome"] === "failed") &&
    (value["status"] === "New" ||
      value["status"] === "Reviewing" ||
      value["status"] === "In use" ||
      value["status"] === "Follow-up" ||
      value["status"] === "Archived") &&
    typeof value["notes"] === "string" &&
    typeof value["reviewAt"] === "string" &&
    Array.isArray(value["activity"]) &&
    value["activity"].every(isDemoActivity)
  );
}

function isDemoTransaction(value: unknown): value is DemoCreditTransaction {
  if (!isRecord(value)) return false;
  return (
    typeof value["id"] === "string" &&
    (value["type"] === "demo_grant" || value["type"] === "demo_spend") &&
    typeof value["credits"] === "number" &&
    Number.isFinite(value["credits"]) &&
    typeof value["description"] === "string" &&
    typeof value["balanceAfter"] === "number" &&
    Number.isFinite(value["balanceAfter"]) &&
    typeof value["createdAt"] === "string"
  );
}

function isDemoNotification(value: unknown): value is DemoNotification {
  if (!isRecord(value)) return false;
  return (
    typeof value["id"] === "string" &&
    (value["type"] === "purchase" || value["type"] === "wallet" || value["type"] === "reminder") &&
    typeof value["title"] === "string" &&
    typeof value["message"] === "string" &&
    typeof value["href"] === "string" &&
    value["href"].startsWith("/") &&
    typeof value["createdAt"] === "string" &&
    typeof value["read"] === "boolean"
  );
}

function isLegacyDemoOrder(value: unknown): value is LegacyDemoOrder {
  if (!isRecord(value)) return false;
  return (
    typeof value["id"] === "string" &&
    typeof value["productId"] === "string" &&
    typeof value["productName"] === "string" &&
    typeof value["productSlug"] === "string" &&
    typeof value["amount"] === "number" &&
    Number.isFinite(value["amount"]) &&
    typeof value["createdAt"] === "string" &&
    (value["outcome"] === "completed" || value["outcome"] === "failed")
  );
}

export function isDemoCustomerData(value: unknown): value is DemoCustomerData {
  if (!isRecord(value)) return false;
  return (
    typeof value["walletCredits"] === "number" &&
    Number.isFinite(value["walletCredits"]) &&
    value["walletCredits"] >= 0 &&
    Array.isArray(value["purchases"]) &&
    value["purchases"].every(isDemoPurchase) &&
    Array.isArray(value["transactions"]) &&
    value["transactions"].every(isDemoTransaction) &&
    Array.isArray(value["notifications"]) &&
    value["notifications"].every(isDemoNotification)
  );
}

export function loadDemoCustomerData(): DemoCustomerData {
  const saved = window.sessionStorage.getItem(demoCustomerDataKey);
  if (saved) {
    const parsed: unknown = JSON.parse(saved);
    if (!isDemoCustomerData(parsed)) {
      throw new Error("Saved demo customer data is invalid.");
    }
    return parsed;
  }

  const legacyOrders = window.sessionStorage.getItem(legacyDemoOrdersKey);
  if (!legacyOrders) return emptyDemoCustomerData;

  const parsed: unknown = JSON.parse(legacyOrders);
  if (!Array.isArray(parsed) || !parsed.every(isLegacyDemoOrder)) {
    throw new Error("Saved demo order data is invalid.");
  }

  const orders = parsed.filter(isLegacyDemoOrder);
  return {
    ...emptyDemoCustomerData,
    purchases: orders.map((item) => ({
      id: item["id"],
      productId: item["productId"],
      productName: item["productName"],
      productSlug: item["productSlug"],
      categoryName: "",
      location: "",
      amount: item["amount"],
      credits: item["amount"],
      createdAt: item["createdAt"],
      outcome: item["outcome"],
      status: "New",
      notes: "",
      reviewAt: "",
      activity: [],
    })),
  };
}
