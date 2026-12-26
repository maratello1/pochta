import { NextRequest, NextResponse } from "next/server";
import { computePromoDiscount, normalizePromoCode } from "@/lib/catalog";
import { findPromoByCode } from "@/lib/db";
import {
  consumeRateLimit,
  getClientIp,
  readJsonBodyWithLimit,
  verifySameOrigin,
} from "@/lib/security";

export const dynamic = "force-dynamic";

const PROMO_WINDOW_MS = 5 * 60 * 1000;
const PROMO_MAX_PER_IP = 25;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

/**
 * Server-side promo code validator that checks code eligibility without leaking
 * active promo lists to callers.
 */
export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "Запрос отклонён проверкой источника (CSRF)." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const clientIp = getClientIp(request);
  const rate = consumeRateLimit(
    `promo_ip:${clientIp}`,
    PROMO_MAX_PER_IP,
    PROMO_WINDOW_MS
  );
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Слишком много проверок промокодов. Подождите ${rate.retryAfterSec} сек.`,
      },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          "Retry-After": String(rate.retryAfterSec),
        },
      }
    );
  }

  const parsedBody = await readJsonBodyWithLimit<{
    code?: unknown;
    subtotal?: unknown;
  }>(request, 4 * 1024);
  if (!parsedBody.ok) {
    return NextResponse.json(
      { error: parsedBody.error },
      { status: parsedBody.status, headers: NO_STORE_HEADERS }
    );
  }
  const body = parsedBody.data;
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Ожидался валидный JSON." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const normalized = normalizePromoCode(body.code);
  const rawSubtotal = Number(body.subtotal);
  const subtotal = Number.isFinite(rawSubtotal)
    ? Math.max(0, Math.round(rawSubtotal))
    : 0;

  if (normalized.length < 3) {
    return NextResponse.json(
      { valid: false, error: "Введите корректный промокод." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const matched = (await findPromoByCode(normalized)) ?? undefined;
  const result = computePromoDiscount(subtotal, matched);

  if (!result.valid || !matched) {
    return NextResponse.json(
      {
        valid: false,
        error: result.reason || "Промокод не найден или неактивен.",
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    {
      valid: true,
      promo: {
        code: matched.code,
        label: matched.label,
        discountType: matched.discountType,
        value: matched.value,
        minOrderTotal: matched.minOrderTotal ?? 0,
      },
      discountAmount: result.discountAmount,
      finalTotal: result.finalTotal,
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
