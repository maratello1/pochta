import { NextRequest, NextResponse } from "next/server";
import {
  createItemQuestion,
  createItemReview,
  getPublicItemEngagement,
  hasCustomerPurchasedItem,
  readCatalogItemsOnly,
} from "@/lib/db";
import {
  consumeRateLimit,
  getClientIp,
  getRequestCustomerActor,
  readJsonBodyWithLimit,
  sanitizeText,
  verifySameOrigin,
} from "@/lib/security";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

const ENGAGEMENT_WINDOW_MS = 10 * 60 * 1000;
const ENGAGEMENT_MAX_PER_IP = 12;

/**
 * Returns published item reviews, verified purchase badges, rating breakdown, and Q&A.
 */
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const rawKind = sanitizeText(sp.get("kind") ?? "", 16);
  const kind: "product" | "service" =
    rawKind === "product" ? "product" : "service";
  const targetId = sanitizeText(sp.get("id") ?? "", 80);

  if (!targetId) {
    return NextResponse.json(
      { error: "Не указан идентификатор карточки." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const data = await getPublicItemEngagement(kind, targetId);
    return NextResponse.json(
      { ok: true, ...data },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("GET /api/engagement failed:", error);
    return NextResponse.json(
      { error: "Не удалось загрузить отзывы и вопросы." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * Submits a customer review (auto-verified/published if signed-in buyer purchased this SKU)
 * or Q&A question with CSRF, rate limiting, honeypot, and HTML/XSS sanitization.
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
    `engagement_ip:${clientIp}`,
    ENGAGEMENT_MAX_PER_IP,
    ENGAGEMENT_WINDOW_MS
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Слишком много отправок. Подождите ${rate.retryAfterSec} сек.` },
      {
        status: 429,
        headers: { ...NO_STORE_HEADERS, "Retry-After": String(rate.retryAfterSec) },
      }
    );
  }

  const parsed = await readJsonBodyWithLimit<{
    type?: unknown;
    targetKind?: unknown;
    targetId?: unknown;
    authorName?: unknown;
    rating?: unknown;
    pros?: unknown;
    cons?: unknown;
    text?: unknown;
    question?: unknown;
    website_hp?: unknown;
  }>(request, 12 * 1024);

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

  if (typeof body.website_hp === "string" && body.website_hp.trim().length > 0) {
    return NextResponse.json(
      { error: "Проверка безопасности не пройдена." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const type = body.type === "question" ? "question" : "review";
  const targetKind = body.targetKind === "product" ? "product" : "service";
  const targetId = sanitizeText(body.targetId, 80);
  const authorName = sanitizeText(body.authorName, 60);

  if (!targetId || authorName.length < 2) {
    return NextResponse.json(
      { error: "Укажите ваше имя (минимум 2 символа) и карточку товара/услуги." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const catalog = await readCatalogItemsOnly();
    const targetExists =
      targetKind === "product"
        ? catalog.products.some((p) => p.id === targetId)
        : catalog.services.some((s) => s.id === targetId);
    if (!targetExists) {
      return NextResponse.json(
        { error: "Указанный товар или услуга не найдены в каталоге." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    if (type === "question") {
      const question = sanitizeText(body.question, 300);
      if (question.length < 5) {
        return NextResponse.json(
          { error: "Вопрос должен содержать не менее 5 символов." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const created = await createItemQuestion({
        targetKind,
        targetId,
        authorName,
        question,
      });

      return NextResponse.json(
        {
          ok: true,
          question: created,
          message: "Вопрос отправлен мастеру студии и появится после ответа.",
        },
        { status: 201, headers: NO_STORE_HEADERS }
      );
    }

    const text = sanitizeText(body.text, 600);
    if (text.length < 5) {
      return NextResponse.json(
        { error: "Текст отзыва должен содержать не менее 5 символов." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const rawRating = Number(body.rating ?? 5);
    const rating = Number.isFinite(rawRating)
      ? Math.max(1, Math.min(5, Math.round(rawRating)))
      : 5;
    const pros = sanitizeText(body.pros, 160);
    const cons = sanitizeText(body.cons, 160);

    const customerActor = getRequestCustomerActor(request);
    const verifiedPurchase = customerActor
      ? await hasCustomerPurchasedItem(customerActor.phoneNormalized, targetId)
      : false;

    const status: "pending" | "published" = verifiedPurchase
      ? "published"
      : "pending";

    const created = await createItemReview({
      targetKind,
      targetId,
      authorName,
      rating,
      pros: pros || undefined,
      cons: cons || undefined,
      text,
      verifiedPurchase,
      status,
    });

    return NextResponse.json(
      {
        ok: true,
        review: created,
        publishedImmediately: status === "published",
        message:
          status === "published"
            ? "Отзыв подтверждён вашей покупкой и сразу опубликован на странице!"
            : "Спасибо! Отзыв отправлен на модерацию и скоро появится на сайте.",
      },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("POST /api/engagement failed:", error);
    return NextResponse.json(
      { error: "Не удалось сохранить отзыв или вопрос." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
