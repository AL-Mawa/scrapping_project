import { NextResponse } from "next/server";

import { apiErrorResponse, requireAdmin } from "@/lib/server/auth";
import { getMongoDb } from "@/lib/server/mongodb";
import type { CatalogOrder, CatalogProduct } from "@/lib/catalog-types";

export const runtime = "nodejs";
const noStore = { "Cache-Control": "no-store" };

type AdminOrder = CatalogOrder & {
  product: Pick<CatalogProduct, "name" | "slug"> | null;
};

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const db = await getMongoDb();
    const [orderRecords, products] = await Promise.all([
      db
        .collection<CatalogOrder & { _id?: string }>("orders")
        .find({})
        .sort({ created_at: -1 })
        .toArray(),
      db.collection<CatalogProduct & { _id?: string }>("products").find({}).toArray(),
    ]);
    const productsById = new Map(products.map((product) => [product.id, product]));
    const orders: AdminOrder[] = orderRecords.map(({ _id, ...order }) => {
      const product = productsById.get(order.product_id);
      return {
        ...order,
        id: order.id || String(_id),
        product: product ? { name: product.name, slug: product.slug } : null,
      };
    });
    return NextResponse.json({ orders }, { headers: noStore });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
