import { NextRequest, NextResponse } from "next/server";
import { findOrderByIdAndPhoneLast4 } from "@/lib/db";
import {
  consumeRateLimit,
  getClientIp,
  isRateLimited,
  readJsonBodyWithLimit,
  sanitizeText,
  verifySameOrigin,
} from "@/lib/security";

export const dynamic = "force-dynamic";

const STATUS_WINDOW_MS = 10 * 60 * 1000;
const STATUS_MAX_PER_IP = 25;
const TARGET_WINDOW_MS = 15 * 60 * 1000;
const TARGET_MAX_FAILURES = 6;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

interface StatusLookupBody {
  orderId?: unknown;
  phoneLast4?: unknown;
}

/**
 * Privacy-first order production status lookup requiring BOTH exact Order ID
 * and the customer's last 4 phone digits, with strict rate limiting and zero PII output.
 */
export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "Запрос отклонён проверкой источника (CSRF)." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const clientIp = getClientIp(request);
  const ipRate = consumeRateLimit(
    `order_status_ip:${clientIp}`,
    STATUS_MAX_PER_IP,
    STATUS_WINDOW_MS
  );
  if (!ipRate.allowed) {
    return NextResponse.json(
      {
        error: `Слишком много проверок статуса. Попробуйте снова через ${ipRate.retryAfterSec} сек.`,
      },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          "Retry-After": String(ipRate.retryAfterSec),
        },
      }
    );
  }

  const parsedBody = await readJsonBodyWithLimit<StatusLookupBody>(
    request,
    4 * 1024
  );
  if (!parsedBody.ok) {
    return NextResponse.json(
      { error: parsedBody.error },
      { status: parsedBody.status, headers: NO_STORE_HEADERS }
    );
  }
  const body = parsedBody.data;
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Некорректный формат запроса." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const rawOrderId = sanitizeText(body.orderId, 24).toUpperCase();
  const phoneLast4 = sanitizeText(body.phoneLast4, 12).replace(/\D/g, "");

  if (!/^ORD-\d{1,8}$/.test(rawOrderId) || !/^\d{4}$/.test(phoneLast4)) {
    return NextResponse.json(
      {
        error:
          "Укажите номер заказа в формате ORD-1042 и последние 4 цифры телефона.",
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const targetLimit = isRateLimited(
    `order_status_target:${rawOrderId}`,
    TARGET_MAX_FAILURES,
    TARGET_WINDOW_MS
  );
  if (targetLimit.limited) {
    return NextResponse.json(
      {
        error: `Временно заблокированы повторные попытки для ${rawOrderId}. Подождите ${targetLimit.retryAfterSec} сек.`,
      },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          "Retry-After": String(targetLimit.retryAfterSec),
        },
      }
    );
  }

  try {
    const matched = await findOrderByIdAndPhoneLast4(rawOrderId, phoneLast4);

    if (!matched) {
      consumeRateLimit(
        `order_status_target:${rawOrderId}`,
        TARGET_MAX_FAILURES,
        TARGET_WINDOW_MS
      );
      return NextResponse.json(
        {
          error:
            "Заказ не найден. Проверьте номер заказа и последние 4 цифры телефона.",
        },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const itemsSummary =
      matched.items && matched.items.length > 0
        ? matched.items.map((line) => ({
            title: line.title,
            quantity: line.quantity,
            variantLabel: line.variantLabel,
          }))
        : [
            {
              title: matched.serviceTitle,
              quantity: matched.quantity,
              variantLabel: matched.variantLabel,
            },
          ];

    return NextResponse.json(
      {
        ok: true,
        order: {
          id: matched.id,
          status: matched.status,
          createdAt: matched.createdAt,
          statusUpdatedAt: matched.statusUpdatedAt ?? matched.createdAt,
          statusHistory:
            matched.statusHistory && matched.statusHistory.length > 0
              ? matched.statusHistory
              : [{ status: matched.status, at: matched.createdAt }],
          promoCode: matched.promoCode,
          deliveryMethod: matched.deliveryMethod,
          estimatedTotal: matched.estimatedTotal,
          quantity: matched.quantity,
          itemsSummary,
        },
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("POST /api/orders/status failed:", error);
    return NextResponse.json(
      { error: "Не удалось проверить статус заказа." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
