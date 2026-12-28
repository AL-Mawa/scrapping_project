import "server-only";

import { MongoClient, type Db, type Document } from "mongodb";

export type MongoStringIdDocument = Omit<Document, "_id"> & {
  _id: string;
  activity?: { id: string; message: string; createdAt: string }[];
};

const globalForMongo = globalThis as typeof globalThis & {
  leadMarketMongoClient: MongoClient | undefined;
  leadMarketMongoClientPromise: Promise<MongoClient> | undefined;
  leadMarketIndexPromise: Promise<void> | undefined;
  leadMarketIdentityIndexPromise: Promise<void> | undefined;
  leadMarketCatalogIndexPromise: Promise<void> | undefined;
  leadMarketAdminSessionIndexPromise: Promise<void> | undefined;
  leadMarketSampleRequestIndexPromise: Promise<void> | undefined;
  leadMarketContactMessageIndexPromise: Promise<void> | undefined;
  leadMarketReviewIndexPromise: Promise<void> | undefined;
};

export class ServerConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ServerConfigurationError";
  }
}

export async function getMongoDb(): Promise<Db> {
  const uri = process.env["MONGODB_URI"];
  if (!uri) {
    throw new ServerConfigurationError("Missing server environment variable: MONGODB_URI.");
  }

  if (!globalForMongo.leadMarketMongoClientPromise) {
    const client = new MongoClient(uri, { appName: "LeadMarket" });
    globalForMongo.leadMarketMongoClient = client;
    globalForMongo.leadMarketMongoClientPromise = client.connect().catch((error: unknown) => {
      globalForMongo.leadMarketMongoClient = undefined;
      globalForMongo.leadMarketMongoClientPromise = undefined;
      throw error;
    });
  }

  const client = await globalForMongo.leadMarketMongoClientPromise;
  return client.db(process.env["MONGODB_DB_NAME"] || "leadmarket");
}

export async function getMongoClient() {
  await getMongoDb();
  return globalForMongo.leadMarketMongoClientPromise!;
}

export async function ensureWorkspaceIndexes(db: Db) {
  if (!globalForMongo.leadMarketIndexPromise) {
    globalForMongo.leadMarketIndexPromise = Promise.all([
      db.collection("wallets").createIndex({ userId: 1 }, { unique: true }),
      db
        .collection("wallet_transactions")
        .createIndex({ userId: 1, reference: 1 }, { unique: true }),
      db.collection("purchases").createIndex({ userId: 1, productId: 1 }, { unique: true }),
      db.collection("purchases").createIndex({ userId: 1, createdAt: -1 }),
      db.collection("notifications").createIndex({ userId: 1, createdAt: -1 }),
      db.collection("topups").createIndex({ orderId: 1 }, { unique: true, sparse: true }),
      db.collection("topups").createIndex({ paymentId: 1 }, { unique: true, sparse: true }),
      db.collection("topups").createIndex({ status: 1, createdAt: 1 }),
    ])
      .then(() => undefined)
      .catch((error: unknown) => {
        globalForMongo.leadMarketIndexPromise = undefined;
        throw error;
      });
  }
  await globalForMongo.leadMarketIndexPromise;
}

export async function ensureIdentityIndexes(db: Db) {
  if (!globalForMongo.leadMarketIdentityIndexPromise) {
    globalForMongo.leadMarketIdentityIndexPromise = Promise.all([
      db
        .collection("users")
        .createIndex(
          { emailNormalized: 1 },
          { unique: true, partialFilterExpression: { emailNormalized: { $type: "string" } } },
        ),
      db.collection("auth_sessions").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      db.collection("auth_sessions").createIndex({ userId: 1 }),
      db.collection("password_resets").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      db.collection("email_verifications").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    ])
      .then(() => undefined)
      .catch((error: unknown) => {
        globalForMongo.leadMarketIdentityIndexPromise = undefined;
        throw error;
      });
  }
  await globalForMongo.leadMarketIdentityIndexPromise;
}

export async function ensureAdminSessionIndexes(db: Db) {
  if (!globalForMongo.leadMarketAdminSessionIndexPromise) {
    globalForMongo.leadMarketAdminSessionIndexPromise = Promise.all([
      db.collection("admin_sessions").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      db.collection("admin_sessions").createIndex({ email: 1 }),
    ])
      .then(() => undefined)
      .catch((error: unknown) => {
        globalForMongo.leadMarketAdminSessionIndexPromise = undefined;
        throw error;
      });
  }
  await globalForMongo.leadMarketAdminSessionIndexPromise;
}

export async function ensureSampleRequestIndexes(db: Db) {
  if (!globalForMongo.leadMarketSampleRequestIndexPromise) {
    globalForMongo.leadMarketSampleRequestIndexPromise = Promise.all([
      db.collection("sample_requests").createIndex({ createdAt: -1 }),
      db.collection("sample_requests").createIndex({ status: 1, createdAt: -1 }),
      db.collection("sample_requests").createIndex({ emailNormalized: 1, createdAt: -1 }),
    ])
      .then(() => undefined)
      .catch((error: unknown) => {
        globalForMongo.leadMarketSampleRequestIndexPromise = undefined;
        throw error;
      });
  }
  await globalForMongo.leadMarketSampleRequestIndexPromise;
}

export async function ensureContactMessageIndexes(db: Db) {
  if (!globalForMongo.leadMarketContactMessageIndexPromise) {
    globalForMongo.leadMarketContactMessageIndexPromise = Promise.all([
      db.collection("contact_messages").createIndex({ createdAt: -1 }),
      db.collection("contact_messages").createIndex({ status: 1, createdAt: -1 }),
    ])
      .then(() => undefined)
      .catch((error: unknown) => {
        globalForMongo.leadMarketContactMessageIndexPromise = undefined;
        throw error;
      });
  }
  await globalForMongo.leadMarketContactMessageIndexPromise;
}

export async function ensureReviewIndexes(db: Db) {
  if (!globalForMongo.leadMarketReviewIndexPromise) {
    globalForMongo.leadMarketReviewIndexPromise = Promise.all([
      db.collection("reviews").createIndex({ userId: 1, productId: 1 }, { unique: true }),
      db.collection("reviews").createIndex({ createdAt: -1 }),
    ])
      .then(() => undefined)
      .catch((error: unknown) => {
        globalForMongo.leadMarketReviewIndexPromise = undefined;
        throw error;
      });
  }
  await globalForMongo.leadMarketReviewIndexPromise;
}

export async function ensureCatalogIndexes(db: Db) {
  if (!globalForMongo.leadMarketCatalogIndexPromise) {
    globalForMongo.leadMarketCatalogIndexPromise = Promise.all([
      db.collection("categories").createIndex({ slug: 1 }, { unique: true }),
      db.collection("products").createIndex({ slug: 1 }, { unique: true }),
      db.collection("products").createIndex({ is_published: 1, updated_at: -1 }),
      db.collection("product_files").createIndex({ product_id: 1 }, { unique: true }),
      db.collection("orders").createIndex({ user_id: 1, created_at: -1 }),
    ])
      .then(() => undefined)
      .catch((error: unknown) => {
        globalForMongo.leadMarketCatalogIndexPromise = undefined;
        throw error;
      });
  }
  await globalForMongo.leadMarketCatalogIndexPromise;
}
