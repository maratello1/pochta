import { NextRequest, NextResponse } from "next/server";
import {
  authenticateOrRegisterCustomerPin,
  findOrdersByPhoneNormalized,
  getCustomerLoyaltySummary,
  getCustomerProfileSummary,
  listCustomerDrafts,
  setCustomerProfilePin,
  verifyCustomerByPhoneAndOrder,
  verifyCustomerPin,
} from "@/lib/db";
import {
  consumeRateLimit,
  createCustomerSessionToken,
  CUSTOMER_COOKIE_NAME,
  CUSTOMER_SESSION_TTL_MS,
  type CustomerSessionActor,
  getClientIp,
  getRequestCustomerActor,
  isRateLimited,
  isSecureTransport,
  maskPhoneDisplay,
  normalizePhoneKey,
  readJsonBodyWithLimit,
  resetRateLimit,
  revokeSessionToken,
  sanitizeText,
  verifySameOrigin,
} from "@/lib/security";
import type { OrderLead } from "@/types/cms";

export const dynamic = "force-dynamic";

const CUST_AUTH_WINDOW_MS = 10 * 60 * 1000;
const CUST_IP_MAX_ATTEMPTS = 12;
const CUST_PHONE_MAX_ATTEMPTS = 8;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

function sanitizeCustomerOrder(order: OrderLead) {
  const safeItems = Array.isArray(order.items)
    ? order.items.map((item) => {
        const copy = { ...item };
        delete copy.originalPhotoId;
        return copy;
      })
    : undefined;
  return {
    id: order.id,
    createdAt: order.createdAt,
    serviceId: order.serviceId,
    serviceTitle: order.serviceTitle,
    variantId: order.variantId,
    variantLabel: order.variantLabel,
    quantity: order.quantity,
    customText: order.customText,
    deliveryMethod: order.deliveryMethod,
    estimatedTotal: order.estimatedTotal,
    promoCode: order.promoCode,
    promoDiscount: order.promoDiscount,
    bonusSpent: order.bonusSpent,
    bonusEarned: order.bonusEarned,
    status: order.status,
    statusUpdatedAt: order.statusUpdatedAt ?? order.createdAt,
    statusHistory:
      order.statusHistory && order.statusHistory.length > 0
        ? order.statusHistory
        : [{ status: order.status, at: order.createdAt }],
    customPhotoName: order.customPhotoName,
    items: safeItems,
  };
}

async function buildCabinetPayload(actor: CustomerSessionActor) {
  const [rawOrders, drafts, profile, loyalty] = await Promise.all([
    findOrdersByPhoneNormalized(actor.phoneNormalized),
    listCustomerDrafts(actor.phoneNormalized),
    getCustomerProfileSummary(actor.phoneNormalized),
    getCustomerLoyaltySummary(actor.phoneNormalized),
  ]);

  return {
    authenticated: true as const,
    customer: {
      displayName: profile.displayName || actor.displayName,
      maskedPhone: maskPhoneDisplay(actor.phoneNormalized),
      phoneLast4: actor.phoneLast4,
      hasPin: profile.hasPin,
    },
    loyalty,
    orders: rawOrders.map(sanitizeCustomerOrder),
    drafts,
  };
}

/**
 * Returns the authenticated customer's sanitized order history and cloud drafts, or `{ authenticated: false }`.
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
    const payload = await buildCabinetPayload(actor);
    return NextResponse.json(payload, { status: 200, headers: NO_STORE_HEADERS });
  } catch (error) {
    console.error("GET /api/customer/session failed:", error);
    return NextResponse.json(
      { error: "Не удалось загрузить личный кабинет." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * Signs in or registers a customer cabinet session via phone + Order ID or phone + 4-digit PIN,
 * or updates the 4-digit PIN when already authenticated (`mode === "set-pin"`).
 */
export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "Запрос отклонён проверкой источника (CSRF)." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = await readJsonBodyWithLimit<{
    mode?: unknown;
    phone?: unknown;
    orderId?: unknown;
    pin?: unknown;
    currentPin?: unknown;
    displayName?: unknown;
  }>(request, 8 * 1024);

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

  const mode = sanitizeText(body.mode, 20).toLowerCase();
  const pin = sanitizeText(body.pin, 12).replace(/\D/g, "");
  const currentPin = sanitizeText(body.currentPin, 12).replace(/\D/g, "");

  if (mode === "set-pin") {
    const actor = getRequestCustomerActor(request);
    if (!actor) {
      return NextResponse.json(
        { error: "Войдите в личный кабинет, чтобы установить PIN-код." },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }
    if (!/^\d{4}$/.test(pin)) {
      return NextResponse.json(
        { error: "PIN-код должен состоять ровно из 4 цифр." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    const clientIp = getClientIp(request);
    const pinRotateLimit = isRateLimited(
      `cust_set_pin:${actor.phoneNormalized}`,
      CUST_PHONE_MAX_ATTEMPTS,
      CUST_AUTH_WINDOW_MS
    );
    if (pinRotateLimit.limited) {
      return NextResponse.json(
        {
          error: `Слишком много попыток смены PIN. Повторите через ${pinRotateLimit.retryAfterSec} сек.`,
        },
        {
          status: 429,
          headers: {
            ...NO_STORE_HEADERS,
            "Retry-After": String(pinRotateLimit.retryAfterSec),
          },
        }
      );
    }
    try {
      const summary = await getCustomerProfileSummary(actor.phoneNormalized);
      if (summary.hasPin) {
        const currentOk = await verifyCustomerPin(
          actor.phoneNormalized,
          currentPin
        );
        if (!currentOk) {
          consumeRateLimit(
            `cust_set_pin:${actor.phoneNormalized}`,
            CUST_PHONE_MAX_ATTEMPTS,
            CUST_AUTH_WINDOW_MS
          );
          consumeRateLimit(
            `cust_auth_ip:${clientIp}`,
            CUST_IP_MAX_ATTEMPTS,
            CUST_AUTH_WINDOW_MS
          );
          return NextResponse.json(
            {
              error:
                "Для смены существующего PIN-кода укажите верный текущий 4-значный PIN.",
              code: "CURRENT_PIN_REQUIRED",
            },
            { status: 401, headers: NO_STORE_HEADERS }
          );
        }
      }

      resetRateLimit(`cust_set_pin:${actor.phoneNormalized}`);
      const prevToken = request.cookies.get(CUSTOMER_COOKIE_NAME)?.value;
      const nextTv = await setCustomerProfilePin(
        actor.phoneNormalized,
        pin,
        actor.displayName
      );
      revokeSessionToken(prevToken);
      const freshToken = createCustomerSessionToken({
        ...actor,
        tokenVersion: nextTv,
      });
      const pinResp = NextResponse.json(
        { ok: true, hasPin: true },
        { status: 200, headers: NO_STORE_HEADERS }
      );
      pinResp.cookies.set(CUSTOMER_COOKIE_NAME, freshToken, {
        httpOnly: true,
        sameSite: "lax",
        secure: isSecureTransport(request),
        path: "/",
        maxAge: Math.floor(CUSTOMER_SESSION_TTL_MS / 1000),
      });
      return pinResp;
    } catch (error) {
      console.error("POST /api/customer/session set-pin failed:", error);
      return NextResponse.json(
        { error: "Не удалось сохранить PIN-код." },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }
  }

  const clientIp = getClientIp(request);
  const ipRate = isRateLimited(
    `cust_auth_ip:${clientIp}`,
    CUST_IP_MAX_ATTEMPTS,
    CUST_AUTH_WINDOW_MS
  );
  if (ipRate.limited) {
    return NextResponse.json(
      {
        error: `Слишком много попыток входа. Повторите через ${ipRate.retryAfterSec} сек.`,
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

  const phoneNormalized = normalizePhoneKey(body.phone);
  if (!phoneNormalized) {
    return NextResponse.json(
      { error: "Укажите корректный номер телефона." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const phoneRate = isRateLimited(
    `cust_auth_phone:${phoneNormalized}`,
    CUST_PHONE_MAX_ATTEMPTS,
    CUST_AUTH_WINDOW_MS
  );
  if (phoneRate.limited) {
    return NextResponse.json(
      {
        error: `Вход для этого номера временно ограничен. Повторите через ${phoneRate.retryAfterSec} сек.`,
      },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          "Retry-After": String(phoneRate.retryAfterSec),
        },
      }
    );
  }

  const orderId = sanitizeText(body.orderId, 24).toUpperCase();
  const displayNameHint = sanitizeText(body.displayName, 40);
  const usePinMode = mode === "pin" || (!orderId && pin.length > 0);

  let actor: CustomerSessionActor | null = null;
  let created = false;

  if (usePinMode) {
    if (!/^\d{4}$/.test(pin)) {
      return NextResponse.json(
        { error: "Укажите 4-значный PIN-код." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    const authRes = await authenticateOrRegisterCustomerPin(
      phoneNormalized,
      pin,
      displayNameHint
    );
    if (!authRes.ok) {
      consumeRateLimit(`cust_auth_ip:${clientIp}`, CUST_IP_MAX_ATTEMPTS, CUST_AUTH_WINDOW_MS);
      consumeRateLimit(
        `cust_auth_phone:${phoneNormalized}`,
        CUST_PHONE_MAX_ATTEMPTS,
        CUST_AUTH_WINDOW_MS
      );
      return NextResponse.json(
        { error: authRes.error, code: authRes.code },
        { status: authRes.status, headers: NO_STORE_HEADERS }
      );
    }
    actor = {
      phoneNormalized,
      phoneLast4: authRes.phoneLast4,
      displayName: authRes.displayName,
    };
    created = authRes.created;
  } else {
    if (!/^ORD-\d{1,8}$/.test(orderId)) {
      return NextResponse.json(
        { error: "Укажите номер заказа в формате ORD-1041." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    const existingProfile = await getCustomerProfileSummary(phoneNormalized);
    if (existingProfile.hasPin) {
      consumeRateLimit(
        `cust_auth_ip:${clientIp}`,
        CUST_IP_MAX_ATTEMPTS,
        CUST_AUTH_WINDOW_MS
      );
      consumeRateLimit(
        `cust_auth_phone:${phoneNormalized}`,
        CUST_PHONE_MAX_ATTEMPTS,
        CUST_AUTH_WINDOW_MS
      );
      return NextResponse.json(
        {
          error:
            "Для этого номера установлен защитный PIN-код. Войдите по вкладке «По телефону и PIN-коду».",
          code: "PIN_REQUIRED",
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }
    const verified = await verifyCustomerByPhoneAndOrder(
      phoneNormalized,
      orderId,
      displayNameHint
    );
    if (!verified) {
      consumeRateLimit(`cust_auth_ip:${clientIp}`, CUST_IP_MAX_ATTEMPTS, CUST_AUTH_WINDOW_MS);
      consumeRateLimit(
        `cust_auth_phone:${phoneNormalized}`,
        CUST_PHONE_MAX_ATTEMPTS,
        CUST_AUTH_WINDOW_MS
      );
      return NextResponse.json(
        {
          error:
            "Заказ с таким номером и телефоном не найден. Проверьте номер телефона и ORD-...",
        },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }
    actor = {
      phoneNormalized,
      phoneLast4: verified.phoneLast4,
      displayName: verified.displayName,
    };
  }

  resetRateLimit(`cust_auth_ip:${clientIp}`);
  resetRateLimit(`cust_auth_phone:${phoneNormalized}`);

  const payload = await buildCabinetPayload(actor);
  const token = createCustomerSessionToken(actor);

  const response = NextResponse.json(
    { ok: true, created, ...payload },
    { status: 200, headers: NO_STORE_HEADERS }
  );

  response.cookies.set(CUSTOMER_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureTransport(request),
    path: "/",
    maxAge: Math.floor(CUSTOMER_SESSION_TTL_MS / 1000),
  });

  return response;
}

/**
 * Logs out of the customer personal cabinet by revoking and clearing the session cookie.
 */
export async function DELETE(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "Запрос отклонён проверкой источника (CSRF)." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const existingToken = request.cookies.get(CUSTOMER_COOKIE_NAME)?.value;
  revokeSessionToken(existingToken);

  const response = NextResponse.json(
    { ok: true },
    { status: 200, headers: NO_STORE_HEADERS }
  );

  response.cookies.set(CUSTOMER_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureTransport(request),
    path: "/",
    maxAge: 0,
  });

  return response;
}
