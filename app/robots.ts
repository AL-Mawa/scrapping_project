import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env["APP_BASE_URL"]?.replace(/\/$/, "") || "https://leadmarket.in";
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/catalog", "/categories", "/about", "/contact"],
        disallow: ["/admin", "/admin/", "/dashboard", "/api/"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
