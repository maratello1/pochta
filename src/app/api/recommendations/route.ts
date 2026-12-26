import { NextRequest, NextResponse } from "next/server";
import { getCoPurchaseCountsForItem, readStoreDb } from "@/lib/db";
import { computeComplementaryProducts } from "@/lib/recommendations";
import { sanitizeText } from "@/lib/security";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

/**
 * Returns complementary cross-sell / upsell gift items based on co-purchase history and category affinity.
 */
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const kind = sp.get("kind") === "service" ? "service" : "product";
  const targetId = sanitizeText(sp.get("id") ?? "", 80);
  const excludeRaw = sanitizeText(sp.get("exclude") ?? "", 400);
  const excludeProductIds = excludeRaw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  try {
    const [db, coPurchaseCounts] = await Promise.all([
      readStoreDb(),
      targetId ? getCoPurchaseCountsForItem(targetId) : Promise.resolve(new Map()),
    ]);

    const targetCategory =
      kind === "product"
        ? db.products.find((p) => p.id === targetId)?.category
        : db.services.find((s) => s.id === targetId)?.category;

    const items = computeComplementaryProducts({
      products: db.products,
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
