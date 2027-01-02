import { NextRequest, NextResponse } from "next/server";
import { getCoPurchaseCountsForItem, readCatalogItemsOnly } from "@/lib/db";
import { computeComplementaryProducts } from "@/lib/recommendations";
import { consumeRateLimit, getClientIp, sanitizeText } from "@/lib/security";

export const dynamic = "force-dynamic";

const REC_WINDOW_MS = 60 * 1000;
const REC_MAX_PER_IP = 60;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

/**
 * Returns complementary cross-sell / upsell gift items based on co-purchase history and category affinity.
 */
export async function GET(request: NextRequest) {
  const clientIp = getClientIp(request);
  const rate = consumeRateLimit(
    `recommendations_ip:${clientIp}`,
    REC_MAX_PER_IP,
    REC_WINDOW_MS
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: `Слишком много запросов. Подождите ${rate.retryAfterSec} сек.` },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          "Retry-After": String(rate.retryAfterSec),
        },
      }
    );
  }

  const sp = request.nextUrl.searchParams;
  const kind = sp.get("kind") === "service" ? "service" : "product";
  const targetId = sanitizeText(sp.get("id") ?? "", 80);
  const excludeRaw = sanitizeText(sp.get("exclude") ?? "", 400);
  const excludeProductIds = excludeRaw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  try {
    const [catalog, coPurchaseCounts] = await Promise.all([
      readCatalogItemsOnly(),
      targetId ? getCoPurchaseCountsForItem(targetId) : Promise.resolve(new Map()),
    ]);

    const targetCategory =
      kind === "product"
        ? catalog.products.find((p) => p.id === targetId)?.category
        : catalog.services.find((s) => s.id === targetId)?.category;

    const items = computeComplementaryProducts({
      products: catalog.products,
      targetKind: kind,
      targetId: targetId || undefined,
      targetCategory,
      excludeProductIds,
      coPurchaseCounts,
      limit: 4,
    });

    return NextResponse.json(
      { ok: true, items },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("GET /api/recommendations failed:", error);
    return NextResponse.json(
      { ok: true, items: [] },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }
}
