import { NextResponse } from "next/server";
import { apiErrorResponse, getAuthenticatedUser } from "@/lib/server/auth";
import { getMongoDb } from "@/lib/server/mongodb";
import type { CatalogOrder, CatalogProduct } from "@/lib/catalog-types";

type StoredOrder = CatalogOrder & { _id?: string };
type StoredProduct = CatalogProduct & { _id?: string };

export async function GET(request: Request) {
  try {
    const { user } = await getAuthenticatedUser(request);
    const db = await getMongoDb();
    const orders = await db
      .collection<StoredOrder>("orders")
      .find({ user_id: user.id })
      .sort({ created_at: -1 })
      .limit(200)
      .toArray();
    const productIds = [...new Set(orders.map((order) => order.product_id))];
    const products = productIds.length
      ? await db
          .collection<StoredProduct>("products")
          .find({ id: { $in: productIds } })
          .toArray()
      : [];
    const productsById = new Map(products.map((product) => [product.id, product]));

    return NextResponse.json(
      {
        orders: orders.map(({ _id, ...order }) => {
          const product = productsById.get(order.product_id);
          return {
            ...order,
            id: order.id || String(_id),
            product: product ? { name: product.name, slug: product.slug } : null,
          };
        }),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
