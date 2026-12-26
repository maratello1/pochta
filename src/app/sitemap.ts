import type { MetadataRoute } from "next";
import { PRODUCT_CATEGORIES } from "@/lib/catalog";
import { readStoreDb } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Generates dynamic XML sitemap covering main storefront sections, categories,
 * products, and active print studio services (excluding /admin, /cart, /checkout).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const rawSiteUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    (process.env.RAILWAY_PUBLIC_DOMAIN?.trim()
      ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN.trim()}`
      : "http://localhost:3010");
  const baseUrl = rawSiteUrl.replace(/\/$/, "");
  const db = await readStoreDb();
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, lastModified: now, priority: 1.0 },
    { url: `${baseUrl}/catalog`, lastModified: now, priority: 0.9 },
    { url: `${baseUrl}/services`, lastModified: now, priority: 0.9 },
    { url: `${baseUrl}/box-builder`, lastModified: now, priority: 0.85 },
    { url: `${baseUrl}/gift-certificate`, lastModified: now, priority: 0.85 },
    { url: `${baseUrl}/express`, lastModified: now, priority: 0.85 },
    { url: `${baseUrl}/corporate`, lastModified: now, priority: 0.85 },
    { url: `${baseUrl}/portfolio`, lastModified: now, priority: 0.8 },
    { url: `${baseUrl}/delivery`, lastModified: now, priority: 0.7 },
    { url: `${baseUrl}/orders`, lastModified: now, priority: 0.6 },
    { url: `${baseUrl}/privacy`, lastModified: now, priority: 0.3 },
    { url: `${baseUrl}/consent`, lastModified: now, priority: 0.3 },
    { url: `${baseUrl}/offer`, lastModified: now, priority: 0.3 },
  ];

  const categoryRoutes: MetadataRoute.Sitemap = PRODUCT_CATEGORIES.map(
    (category) => ({
      url: `${baseUrl}/catalog/${category.id}`,
      lastModified: now,
      priority: 0.8,
    })
  );

  const productRoutes: MetadataRoute.Sitemap = db.products.map((product) => ({
    url: `${baseUrl}/product/${product.id}`,
    lastModified: now,
    priority: 0.7,
  }));

  const serviceRoutes: MetadataRoute.Sitemap = db.services
    .filter((service) => service.active)
    .map((service) => ({
      url: `${baseUrl}/services/${service.id}`,
      lastModified: now,
      priority: 0.8,
    }));

  return [
    ...staticRoutes,
    ...categoryRoutes,
    ...productRoutes,
    ...serviceRoutes,
  ];
}
