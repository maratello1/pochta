import { readStoreDb } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Generates an AI-search / LLM-friendly plain-text overview of Pochta Radosti storefront,
 * services pricing, catalog categories, TRK Galereya floor -1 pickup & Ozon PVZ sync info.
 */
export async function GET() {
  const db = await readStoreDb();
  const baseUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.trim()?.replace(/\/$/, "") ||
    (process.env.RAILWAY_PUBLIC_DOMAIN?.trim()
      ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN.trim()}`
      : "https://web-production-883c91ba.up.railway.app");

  const activeServices = db.services.filter((s) => s.active);

  const lines = [
    `# ${db.settings.shopName}`,
    "",
    `> ${db.settings.tagline}`,
    "",
    "## Location & Contact",
    `- Address: ${db.settings.address}`,
    `- Hours: ${db.settings.hours}`,
    `- Phone: ${db.settings.phoneDisplay}`,
    `- Email: ${db.settings.email}`,
    `- Delivery: ${db.settings.ozonNote}`,
    `- Wholesale: -${db.settings.discountPercent}% discount on eligible print orders from 10 pcs`,
    "",
    "## Key Storefront Routes",
    `- Home & Live Mockup Calculator: ${baseUrl}/`,
    `- Gift Catalog (Anime, K-pop, Blindboxes, Sweets, Gift Boxes): ${baseUrl}/catalog`,
    `- Custom Print Studio Services: ${baseUrl}/services`,
    `- Interactive Gift Box Builder: ${baseUrl}/box-builder`,
    `- Express 30-Min Print & Ozon PVZ Pickup: ${baseUrl}/express`,
    `- Corporate & Schools Bulk Merch Portal (-20% from 10 pcs): ${baseUrl}/corporate`,
    `- Delivery & Pickup Timing Estimator (Ozon PVZ / TRK Galereya): ${baseUrl}/delivery`,
    `- Portfolio of Completed Prints: ${baseUrl}/portfolio`,
    `- Order Status Lookup: ${baseUrl}/orders`,
    "",
    "## Print Studio Services & Pricing",
    ...activeServices.map(
      (srv) =>
        `- ${srv.title} (${srv.turnaround}) — ${srv.priceDisplay} -> ${baseUrl}/services/${srv.id}`
    ),
    "",
    "## Gift & Souvenir Catalog Highlights",
    ...db.products.map(
      (prod) =>
        `- ${prod.title} (${prod.priceDisplay}, ${
          prod.inStock ? "in stock" : "on request"
        }) -> ${baseUrl}/product/${prod.id}`
    ),
  ];

  return new Response(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
