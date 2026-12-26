import { NextRequest, NextResponse } from "next/server";
import { getCustomerCloudCart, saveCustomerCloudCart } from "@/lib/db";
import {
  consumeRateLimit,
  getClientIp,
  getRequestCustomerActor,
  readJsonBodyWithLimit,
  sanitizeText,
  sanitizeUploadedPhotoDataUrl,
  sanitizeUploadId,
  sanitizeUrl,
  verifySameOrigin,
} from "@/lib/security";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

function parseStoredJsonArray(raw: string): unknown[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Returns the authenticated customer's synced cloud cart & favorites.
 * Guests cleanly receive HTTP 200 `{ authenticated: false }` with zero console noise.
 */
export async function GET(request: NextRequest) {
  const actor = getRequestCustomerActor(request);
  if (!actor) {
    return NextResponse.json(
      { authenticated: false },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const cloud = await getCustomerCloudCart(actor.phoneNormalized);
    return NextResponse.json(
      {
        authenticated: true,
        items: parseStoredJsonArray(cloud.itemsJson),
        favorites: parseStoredJsonArray(cloud.favoritesJson),
        updatedAt: cloud.updatedAt,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("GET /api/customer/cart failed:", error);
    return NextResponse.json(
      { error: "Не удалось загрузить облачную корзину." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * Saves sanitized cart & favorites snapshots into SQLite customer_carts for cross-device sync.
 */
export async function PUT(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "Запрос отклонён проверкой источника (CSRF)." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const actor = getRequestCustomerActor(request);
  if (!actor) {
    return NextResponse.json(
      { error: "Требуется авторизация в личном кабинете." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const clientIp = getClientIp(request);
  const rate = consumeRateLimit(
    `cart_sync:${actor.phoneNormalized}:${clientIp}`,
    60,
    60_000
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Слишком частая синхронизация корзины. Повторите через минуту." },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          "Retry-After": String(rate.retryAfterSec),
        },
      }
    );
  }

  const parsed = await readJsonBodyWithLimit<{
    items?: unknown;
    favorites?: unknown;
  }>(request, 64 * 1024);

  if (!parsed.ok) {
    return NextResponse.json(
      { error: parsed.error },
      { status: parsed.status, headers: NO_STORE_HEADERS }
    );
  }

  const body = parsed.data;
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Ожидался JSON-объект." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const rawItems = Array.isArray(body.items) ? body.items.slice(0, 50) : [];
  const cleanItems = rawItems
    .filter((entry): entry is Record<string, unknown> => typeof entry === "object" && entry !== null)
    .map((entry) => {
      const qtyRaw = Number(entry.quantity ?? 1);
      const priceRaw = Number(entry.unitPrice ?? 0);
      return {
        key: sanitizeText(entry.key, 180),
        kind: entry.kind === "product" ? "product" : "service",
        itemId: sanitizeText(entry.itemId, 80),
        title: sanitizeText(entry.title, 180),
        shortLabel: sanitizeText(entry.shortLabel, 80),
        imageUrl: sanitizeUrl(entry.imageUrl, ""),
        priceDisplay: sanitizeText(entry.priceDisplay, 80),
        unitPrice: Number.isFinite(priceRaw) ? Math.max(0, Math.round(priceRaw)) : 0,
        priceIsEstimate: Boolean(entry.priceIsEstimate),
        variantMode:
          entry.variantMode === "stock" || entry.variantMode === "order"
            ? entry.variantMode
            : undefined,
        variantId: entry.variantId ? sanitizeText(entry.variantId, 40) : undefined,
        variantLabel: sanitizeText(entry.variantLabel, 80),
        quantity: Number.isFinite(qtyRaw)
          ? Math.max(1, Math.min(500, Math.round(qtyRaw)))
          : 1,
        wholesaleEligible: Boolean(entry.wholesaleEligible),
        designerAssist:
          entry.designerAssist === "remove-bg" || entry.designerAssist === "collage"
            ? entry.designerAssist
            : "none",
        customText: entry.customText ? sanitizeText(entry.customText, 240) : undefined,
        customPhotoName: entry.customPhotoName
          ? sanitizeText(entry.customPhotoName, 80)
          : undefined,
        customPhotoDataUrl: sanitizeUploadedPhotoDataUrl(entry.customPhotoDataUrl),
        originalPhotoId: sanitizeUploadId(entry.originalPhotoId),
        href: sanitizeUrl(entry.href, "/catalog"),
      };
    })
    .filter((item) => item.key.length > 0 && item.itemId.length > 0);

  const rawFavs = Array.isArray(body.favorites) ? body.favorites.slice(0, 60) : [];
  const cleanFavs = rawFavs
    .filter((entry): entry is Record<string, unknown> => typeof entry === "object" && entry !== null)
    .map((entry) => ({
      key: sanitizeText(entry.key, 120),
      kind: entry.kind === "product" ? "product" : "service",
      itemId: sanitizeText(entry.itemId, 80),
      title: sanitizeText(entry.title, 180),
      shortLabel: sanitizeText(entry.shortLabel, 80),
      imageUrl: sanitizeUrl(entry.imageUrl, ""),
      priceDisplay: sanitizeText(entry.priceDisplay, 80),
      unitPrice: Number.isFinite(Number(entry.unitPrice))
        ? Math.max(0, Math.round(Number(entry.unitPrice)))
        : 0,
      priceIsEstimate: Boolean(entry.priceIsEstimate),
      wholesaleEligible: Boolean(entry.wholesaleEligible),
      categoryLabel: sanitizeText(entry.categoryLabel, 80),
      href: sanitizeUrl(entry.href, "/catalog"),
    }))
    .filter((fav) => fav.key.length > 0 && fav.itemId.length > 0);

  try {
    const updatedAt = await saveCustomerCloudCart(
      actor.phoneNormalized,
      JSON.stringify(cleanItems),
      JSON.stringify(cleanFavs)
    );
    return NextResponse.json(
      { ok: true, count: cleanItems.length, updatedAt },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("PUT /api/customer/cart failed:", error);
    return NextResponse.json(
      { error: "Не удалось синхронизировать облачную корзину." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
