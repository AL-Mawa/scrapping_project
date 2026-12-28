import type { MetadataRoute } from "next";
import { getCatalog } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env["APP_BASE_URL"]?.replace(/\/$/, "") || "https://leadmarket.in";
  const now = new Date();
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${baseUrl}/catalog`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${baseUrl}/categories`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${baseUrl}/about`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: `${baseUrl}/contact`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
  ];

  try {
    const catalog = await getCatalog({ publishedOnly: true, activeOnly: true });
    const productRoutes: MetadataRoute.Sitemap = catalog.products.map((product) => ({
      url: `${baseUrl}/catalog/${encodeURIComponent(product.slug)}`,
      lastModified: new Date(product.updated_at),
      changeFrequency: "weekly",
      priority: 0.85,
    }));
    return [...staticRoutes, ...productRoutes];
  } catch {
    return staticRoutes;
  }
}
