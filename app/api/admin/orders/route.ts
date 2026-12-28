import { NextResponse } from "next/server";

import { apiErrorResponse, requireAdmin } from "@/lib/server/auth";
import type { BuyerUserDocument } from "@/lib/server/buyer-auth";
import { getMongoDb } from "@/lib/server/mongodb";
import type { CatalogOrder, CatalogProduct } from "@/lib/catalog-types";

export const runtime = "nodejs";
const noStore = { "Cache-Control": "no-store" };

type AdminOrder = CatalogOrder & {
  product: Pick<CatalogProduct, "name" | "slug"> | null;
  customer: { fullName: string; email: string } | null;
};

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const db = await getMongoDb();
    const [orderRecords, products, users] = await Promise.all([
      db
        .collection<CatalogOrder & { _id?: string }>("orders")
        .find({})
        .sort({ created_at: -1 })
        .toArray(),
      db.collection<CatalogProduct & { _id?: string }>("products").find({}).toArray(),
      db
        .collection<BuyerUserDocument>("users")
        .find({}, { projection: { fullName: 1, email: 1 } })
        .toArray(),
    ]);
    const productsById = new Map(products.map((product) => [product.id, product]));
    const usersById = new Map(
      users.map((user) => [
        String(user._id),
        {
          fullName: typeof user["fullName"] === "string" ? user["fullName"] : "",
          email: typeof user["email"] === "string" ? user["email"] : "",
        },
      ]),
    );
    const orders: AdminOrder[] = orderRecords.map(({ _id, ...order }) => {
      const product = productsById.get(order.product_id);
      const customer = usersById.get(order.user_id) ?? null;
      return {
        ...order,
        id: order.id || String(_id),
        product: product ? { name: product.name, slug: product.slug } : null,
        customer,
      };
    });
    return NextResponse.json({ orders }, { headers: noStore });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
