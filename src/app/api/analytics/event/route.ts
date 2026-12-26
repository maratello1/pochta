import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { recordAnalyticsEvent } from "@/lib/db";
import {
  consumeRateLimit,
  getClientIp,
  readJsonBodyWithLimit,
  sanitizeText,
  verifySameOrigin,
} from "@/lib/security";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

const ALLOWED_EVENT_TYPES = new Set([
  "view_item",
  "add_to_cart",
  "begin_checkout",
  "search",
]);

/**
 * Records an anonymous storefront funnel telemetry event in SQLite analytics_events.
 */
export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "Запрос отклонён проверкой источника (CSRF)." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const clientIp = getClientIp(request);
  const rate = consumeRateLimit(`analytics_ip:${clientIp}`, 90, 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: true },
      { status: 202, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = await readJsonBodyWithLimit<{
    eventType?: unknown;
    itemKind?: unknown;
    itemId?: unknown;
    itemTitle?: unknown;
    queryText?: unknown;
    resultsCount?: unknown;
    valueRub?: unknown;
  }>(request, 4 * 1024);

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

  const eventType = sanitizeText(body.eventType, 32);
  if (!ALLOWED_EVENT_TYPES.has(eventType)) {
    return NextResponse.json(
      { error: "Неизвестный тип события аналитики." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const dayBucket = new Date().toISOString().slice(0, 10);
  const ua = request.headers.get("user-agent") ?? "";
  const sessionHash = crypto
    .createHash("sha256")
    .update(`funnel:${dayBucket}:${clientIp}:${ua.slice(0, 60)}`)
    .digest("hex")
    .slice(0, 12);

  try {
    await recordAnalyticsEvent({
      eventType: eventType as "view_item" | "add_to_cart" | "begin_checkout" | "search",
      itemKind:
        body.itemKind === "product" || body.itemKind === "service"
          ? body.itemKind
          : undefined,
      itemId: body.itemId ? sanitizeText(body.itemId, 80) : undefined,
      itemTitle: body.itemTitle ? sanitizeText(body.itemTitle, 120) : undefined,
      queryText: body.queryText ? sanitizeText(body.queryText, 80) : undefined,
      resultsCount:
        typeof body.resultsCount === "number" && Number.isFinite(body.resultsCount)
          ? Math.max(0, Math.round(body.resultsCount))
          : undefined,
      valueRub:
        typeof body.valueRub === "number" && Number.isFinite(body.valueRub)
          ? Math.max(0, Math.round(body.valueRub))
          : undefined,
      sessionHash,
    });

    return NextResponse.json(
      { ok: true },
      { status: 202, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { ok: true },
      { status: 202, headers: NO_STORE_HEADERS }
    );
  }
}
