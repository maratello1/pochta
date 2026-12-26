import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { readStoreDb, recordAnalyticsEvent } from "@/lib/db";
import { smartSearchCatalog } from "@/lib/search";
import {
  consumeRateLimit,
  getClientIp,
  sanitizeText,
} from "@/lib/security";
import type { ProductCategory, ServiceCategory } from "@/types/cms";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

const SEARCH_WINDOW_MS = 60 * 1000;
const SEARCH_MAX_PER_MIN = 60;

/**
 * Smart multi-domain search API supporting keyboard layout correction (QWERTY<->ЙЦУКЕН),
 * typo tolerance, synonyms, price range facets, and zero-PII search analytics.
 */
export async function GET(request: NextRequest) {
  const clientIp = getClientIp(request);
  const rate = consumeRateLimit(
    `search_ip:${clientIp}`,
    SEARCH_MAX_PER_MIN,
    SEARCH_WINDOW_MS
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Слишком много поисковых запросов. Подождите немного." },
      {
        status: 429,
        headers: { ...NO_STORE_HEADERS, "Retry-After": String(rate.retryAfterSec) },
      }
    );
  }

  const sp = request.nextUrl.searchParams;
  const query = sanitizeText(sp.get("q") ?? "", 80);
  const rawKind = sanitizeText(sp.get("kind") ?? "all", 16);
  const kind: "all" | "service" | "product" =
    rawKind === "service" || rawKind === "product" ? rawKind : "all";
  const category = (sanitizeText(sp.get("category") ?? "all", 40) || "all") as
    | ServiceCategory
    | ProductCategory
    | "all";
  const onlyInStock = sp.get("inStock") === "1" || sp.get("inStock") === "true";

  const minRaw = sp.get("minPrice");
  const maxRaw = sp.get("maxPrice");
  const minPrice = minRaw ? Number.parseInt(minRaw, 10) : null;
  const maxPrice = maxRaw ? Number.parseInt(maxRaw, 10) : null;

  const rawSort = sanitizeText(sp.get("sort") ?? "default", 20);
  const sort: "default" | "price-asc" | "price-desc" | "title" =
    rawSort === "price-asc" || rawSort === "price-desc" || rawSort === "title"
      ? rawSort
      : "default";

  try {
    const db = await readStoreDb();
    const result = smartSearchCatalog({
      services: db.services,
      products: db.products,
      query,
      kind,
      category,
      onlyInStock,
      minPrice: Number.isFinite(minPrice) ? minPrice : null,
      maxPrice: Number.isFinite(maxPrice) ? maxPrice : null,
      sort,
    });

    if (query.length >= 2) {
      const dayBucket = new Date().toISOString().slice(0, 10);
      const sessionHash = crypto
        .createHash("sha256")
        .update(`search:${dayBucket}:${clientIp}`)
        .digest("hex")
        .slice(0, 12);

      void recordAnalyticsEvent({
        eventType: "search",
        queryText: query.slice(0, 80),
        resultsCount: result.totalMatches,
        sessionHash,
      }).catch(() => undefined);
    }

    return NextResponse.json(
      {
        ok: true,
        query,
        ...result,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("GET /api/search failed:", error);
    return NextResponse.json(
      { error: "Не удалось выполнить поиск по каталогу." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
