import type { MetadataRoute } from "next";
import { canonicalUrl } from "@/lib/seo";

/**
 * Instructs search crawlers not to index internal admin, API, or transactional utility pages.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/api/",
          "/cart",
          "/checkout",
          "/cabinet",
          "/favorites",
        ],
      },
    ],
    sitemap: canonicalUrl("/sitemap.xml"),
  };
}
