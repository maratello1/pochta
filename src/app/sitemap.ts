import type { MetadataRoute } from "next";
import { PRODUCT_CATEGORIES } from "@/lib/catalog";
import { readStoreDb } from "@/lib/db";
import { canonicalUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

/**
 * Generates XML sitemap covering main storefront sections, categories,
 * products, and active print studio services (excluding private/utility routes).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const db = await readStoreDb();
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: canonicalUrl("/"), lastModified: now, changeFrequency: "daily", priority: 1.0 },
    { url: canonicalUrl("/catalog"), lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: canonicalUrl("/services"), lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: canonicalUrl("/box-builder"), lastModified: now, changeFrequency: "weekly", priority: 0.85 },
    { url: canonicalUrl("/gift-certificate"), lastModified: now, changeFrequency: "monthly", priority: 0.85 },
    { url: canonicalUrl("/express"), lastModified: now, changeFrequency: "weekly", priority: 0.85 },
    { url: canonicalUrl("/corporate"), lastModified: now, changeFrequency: "monthly", priority: 0.85 },
    { url: canonicalUrl("/portfolio"), lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: canonicalUrl("/delivery"), lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: canonicalUrl("/orders"), lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: canonicalUrl("/privacy"), lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: canonicalUrl("/consent"), lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: canonicalUrl("/offer"), lastModified: now, changeFrequency: "yearly", priority: 0.3 },
  ];

  const categoryRoutes: MetadataRoute.Sitemap = PRODUCT_CATEGORIES.map(
    (category) => ({
      url: canonicalUrl(`/catalog/${category.id}`),
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
    })
  );

  const productRoutes: MetadataRoute.Sitemap = db.products.map((product) => ({
    url: canonicalUrl(`/product/${product.id}`),
    lastModified: now,
    changeFrequency: "weekly",
    priority: 0.7,
  }));

  const serviceRoutes: MetadataRoute.Sitemap = db.services
    .filter((service) => service.active)
    .map((service) => ({
      url: canonicalUrl(`/services/${service.id}`),
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
    }));

  return [
    ...staticRoutes,
    ...categoryRoutes,
    ...productRoutes,
    ...serviceRoutes,
  ];
}
