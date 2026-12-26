import type { MetadataRoute } from "next";

/**
 * Instructs search crawlers not to index internal admin, API, cart, or checkout pages.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/api/", "/cart", "/checkout"],
      },
    ],
  };
}
