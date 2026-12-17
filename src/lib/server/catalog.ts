import "server-only";

import type { CatalogCategory, CatalogProduct, ProductFileRecord } from "@/lib/catalog-types";
import { ensureCatalogIndexes, getMongoDb } from "@/lib/server/mongodb";

export type { CatalogCategory, CatalogProduct, ProductFileRecord } from "@/lib/catalog-types";

type CatalogProductWithCategory = CatalogProduct & {
  category: Pick<CatalogCategory, "name" | "slug"> | null;
};

type StoredCategory = CatalogCategory & { _id?: string };
type StoredProduct = CatalogProduct & { _id?: string };

export async function getCatalog(options: { publishedOnly?: boolean; activeOnly?: boolean } = {}) {
  const db = await getMongoDb();
  await ensureCatalogIndexes(db);
  const categoryFilter = options.activeOnly ? { is_active: true } : {};
  const productFilter = options.publishedOnly ? { is_published: true } : {};

  const [categories, products] = await Promise.all([
    db
      .collection<StoredCategory>("categories")
      .find(categoryFilter)
      .sort({ display_order: 1 })
      .toArray(),
    db.collection<StoredProduct>("products").find(productFilter).sort({ updated_at: -1 }).toArray(),
  ]);
  const categoryById = new Map(categories.map((category) => [category.id, category]));

  return {
    categories: categories.map(({ _id: _storedId, ...category }) => category),
    products: products.map(({ _id: _storedId, ...product }): CatalogProductWithCategory => ({
      ...product,
      category: product.category_id
        ? (() => {
            const category = categoryById.get(product.category_id);
            return category ? { name: category.name, slug: category.slug } : null;
          })()
        : null,
    })),
  };
}

export async function getProductById(
  productId: string,
): Promise<CatalogProductWithCategory | null> {
  const db = await getMongoDb();
  await ensureCatalogIndexes(db);
  const product = await db.collection<StoredProduct>("products").findOne({
    $or: [{ _id: productId }, { id: productId }],
  });
  if (!product) return null;
  const category = product.category_id
    ? await db.collection<StoredCategory>("categories").findOne({
        $or: [{ _id: product.category_id }, { id: product.category_id }],
      })
    : null;
  const { _id: _storedId, ...record } = product;
  return {
    ...record,
    category: category ? { name: category.name, slug: category.slug } : null,
  };
}

export async function getProductFile(productId: string) {
  const db = await getMongoDb();
  return db.collection<ProductFileRecord>("product_files").findOne({ product_id: productId });
}
