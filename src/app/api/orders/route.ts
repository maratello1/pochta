import { NextRequest, NextResponse } from "next/server";
import {
  computePromoDiscount,
  computeServicePricing,
  extractBasePrice,
  normalizePromoCode,
  resolveCatalogVariant,
} from "@/lib/catalog";
import {
  BonusUnauthorizedError,
  countOrdersByPhoneNormalized,
  getCustomerProfileSummary,
  IdempotencyConflictError,
  insertOrderAtomic,
  markOutboxEventStatus,
  readStoreDb,
  StockConflictError,
  verifyCustomerByPhoneAndOrder,
} from "@/lib/db";
import {
  computeDesignerAssistFee,
  resolveDesignerAssistMode,
} from "@/lib/mockup";
import {
  consumeRateLimit,
  createCustomerSessionToken,
  CUSTOMER_COOKIE_NAME,
  CUSTOMER_SESSION_TTL_MS,
  getClientIp,
  getRequestCustomerActor,
  normalizePhoneKey,
  readJsonBodyWithLimit,
  sanitizeText,
  sanitizeUploadedPhotoDataUrl,
  sanitizeUploadId,
  verifySameOrigin,
} from "@/lib/security";
import { notifyOrderTelegram } from "@/lib/telegram";
import type { OrderLineItem } from "@/types/cms";

export const dynamic = "force-dynamic";

const ORDERS_WINDOW_MS = 10 * 60 * 1000;
const ORDERS_MAX_PER_IP = 25;

const GIFT_CERT_DENOMINATIONS: Record<string, number> = {
  "cert-500": 500,
  "cert-1000": 1000,
  "cert-2000": 2000,
  "cert-3000": 3000,
  "cert-5000": 5000,
};

function resolveGiftCertificateDenomination(rawVariantId: string): {
  variantId: string;
  amount: number;
  label: string;
} {
  const matchedKey = Object.prototype.hasOwnProperty.call(
    GIFT_CERT_DENOMINATIONS,
    rawVariantId
  )
    ? rawVariantId
    : "cert-1000";
  const amount = GIFT_CERT_DENOMINATIONS[matchedKey];
  return {
    variantId: matchedKey,
    amount,
    label: `Номинал ${amount.toLocaleString("ru-RU")} ₽`,
  };
}

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

async function attachCustomerCabinetCookie(
  request: NextRequest,
  response: NextResponse,
  customerName: string,
  customerPhone: string,
  orderId: string
): Promise<void> {
  try {
    const phoneNormalized = normalizePhoneKey(customerPhone);
    if (!phoneNormalized) return;

    const existingActor = getRequestCustomerActor(request);
    const alreadyAuthenticatedForPhone =
      existingActor?.phoneNormalized === phoneNormalized;

    if (!alreadyAuthenticatedForPhone) {
      const [profileSummary, totalOrders] = await Promise.all([
        getCustomerProfileSummary(phoneNormalized),
        countOrdersByPhoneNormalized(phoneNormalized),
      ]);
      // Prevent account takeover via unauthenticated checkout: never auto-issue a session
      // for a phone that already has a PIN or pre-existing order history (>1 including the new order).
      if (profileSummary.hasPin || totalOrders > 1) {
        return;
      }
    }

    const profile = await verifyCustomerByPhoneAndOrder(
      phoneNormalized,
      orderId,
      customerName
    );
    if (!profile) return;

    const token = createCustomerSessionToken({
      phoneNormalized,
      phoneLast4: profile.phoneLast4,
      displayName: profile.displayName,
    });
    const forwardedProto = request.headers.get("x-forwarded-proto");
    const secure = forwardedProto
      ? forwardedProto.split(",")[0]?.trim().toLowerCase() === "https"
      : request.url.startsWith("https://");

    response.cookies.set(CUSTOMER_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure,
      path: "/",
      maxAge: Math.floor(CUSTOMER_SESSION_TTL_MS / 1000),
    });
  } catch {
    // Non-fatal cabinet auto-unlock error should never break order placement
  }
}

interface SubmittedLineItem {
  kind?: unknown;
  itemId?: unknown;
  variantMode?: unknown;
  variantId?: unknown;
  variantLabel?: unknown;
  quantity?: unknown;
  designerAssist?: unknown;
  customText?: unknown;
  customPhotoName?: unknown;
  customPhotoDataUrl?: unknown;
  originalPhotoId?: unknown;
}

interface CreateOrderBody {
  customerName?: unknown;
  customerPhone?: unknown;
  serviceId?: unknown;
  variantMode?: unknown;
  variantId?: unknown;
  variantLabel?: unknown;
  quantity?: unknown;
  designerAssist?: unknown;
  customText?: unknown;
  customPhotoName?: unknown;
  customPhotoDataUrl?: unknown;
  originalPhotoId?: unknown;
  promoCode?: unknown;
  comment?: unknown;
  deliveryMethod?: unknown;
  items?: unknown;
  consent?: unknown;
  website_hp?: unknown;
  spendBonusPoints?: unknown;
  idempotencyKey?: unknown;
}

function normalizeQuantity(raw: unknown): number {
  const num = Number(raw);
  return Number.isFinite(num)
    ? Math.max(1, Math.min(500, Math.round(num)))
    : 1;
}

/**
 * Validates both single-service calculator submissions and multi-item /checkout cart orders,
 * enforcing same-origin CSRF check, rate limiting, honeypot, 152-FZ consent, HTML sanitization,
 * and server-trusted pricing before saving to store-db.json.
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
    `orders_ip:${clientIp}`,
    ORDERS_MAX_PER_IP,
    ORDERS_WINDOW_MS
  );
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Слишком много заявок за короткое время. Подождите ${rate.retryAfterSec} сек. или напишите в WhatsApp.`,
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

  const parsedBody = await readJsonBodyWithLimit<CreateOrderBody>(
    request,
    256 * 1024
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
      { error: "Некорректные данные формы." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (typeof body.website_hp === "string" && body.website_hp.trim().length > 0) {
    return NextResponse.json(
      { error: "Проверка безопасности не пройдена." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (body.consent !== true) {
    return NextResponse.json(
      { error: "Подтвердите согласие на обработку персональных данных (152-ФЗ)." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const customerName = sanitizeText(body.customerName, 80);
  const customerPhone = sanitizeText(body.customerPhone, 40);
  const phoneDigits = customerPhone.replace(/\D/g, "");

  if (customerName.length < 2) {
    return NextResponse.json(
      { error: "Укажите ваше имя (минимум 2 символа)." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (phoneDigits.length < 7) {
    return NextResponse.json(
      { error: "Укажите корректный номер телефона или контакт для связи." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const deliveryMethod =
    sanitizeText(body.deliveryMethod, 120) ||
    "Самовывоз: ТРК «Галерея», -1 этаж";
  const orderComment = sanitizeText(body.comment, 280);
  const requestedPromo = normalizePromoCode(body.promoCode);

  const rawIdem =
    request.headers.get("idempotency-key") ??
    (typeof body.idempotencyKey === "string" ? body.idempotencyKey : "");
  const cleanIdem = rawIdem.trim();
  const idempotencyKey = /^[a-zA-Z0-9._:-]{8,80}$/.test(cleanIdem)
    ? cleanIdem
    : undefined;

  const rawBonusSpend = Number(body.spendBonusPoints ?? 0);
  const spendBonusPoints =
    Number.isFinite(rawBonusSpend) && rawBonusSpend > 0
      ? Math.min(1_000_000, Math.floor(rawBonusSpend))
      : 0;

  const customerActor = getRequestCustomerActor(request);
  const phoneNormalized = normalizePhoneKey(customerPhone);
  if (
    spendBonusPoints > 0 &&
    (!customerActor || !phoneNormalized || customerActor.phoneNormalized !== phoneNormalized)
  ) {
    return NextResponse.json(
      {
        error: "Для списания бонусов войдите в личный кабинет с тем же номером телефона.",
        code: "BONUS_AUTH_REQUIRED",
      },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const db = await readStoreDb();

    if (Array.isArray(body.items) && body.items.length > 0) {
      const submittedItems = body.items.slice(0, 50) as SubmittedLineItem[];
      const verifiedItems: OrderLineItem[] = [];

      for (const rawItem of submittedItems) {
        if (typeof rawItem !== "object" || rawItem === null) continue;
        const itemId = sanitizeText(rawItem.itemId, 80);
        const qty = normalizeQuantity(rawItem.quantity);
        const rawVariantId = sanitizeText(rawItem.variantId, 40);
        const customText = sanitizeText(rawItem.customText, 240);
        const customPhotoName = sanitizeText(rawItem.customPhotoName, 80);
        const customPhotoDataUrl = sanitizeUploadedPhotoDataUrl(
          rawItem.customPhotoDataUrl
        );
        const originalPhotoId = sanitizeUploadId(rawItem.originalPhotoId);

        if (rawItem.kind === "product") {
          const product = db.products.find((p) => p.id === itemId);
          if (!product) {
            return NextResponse.json(
              { error: "Один из выбранных товаров не найден в каталоге." },
              { status: 404, headers: NO_STORE_HEADERS }
            );
          }

          const matchedVariant = rawVariantId
            ? resolveCatalogVariant(product.variants, rawVariantId)
            : undefined;
          const unitPrice = matchedVariant
            ? matchedVariant.price
            : (extractBasePrice(product.priceDisplay) ?? 0);
          const variantLabel =
            sanitizeText(rawItem.variantLabel, 80) ||
            matchedVariant?.label ||
            "Готовый товар из зала";

          verifiedItems.push({
            kind: "product",
            itemId: product.id,
            title: product.title,
            variantId: matchedVariant?.id,
            variantLabel,
            quantity: qty,
            unitPrice,
            lineTotal: unitPrice * qty,
            customText: customText || undefined,
            customPhotoName: customPhotoName || undefined,
            customPhotoDataUrl,
            originalPhotoId,
          });
          continue;
        }

        if (itemId === "srv-gift-certificate") {
          const cert = resolveGiftCertificateDenomination(rawVariantId);
          verifiedItems.push({
            kind: "service",
            itemId: "srv-gift-certificate",
            title: "Подарочный сертификат «Почта Радости»",
            variantMode: "order",
            variantId: cert.variantId,
            variantLabel: cert.label,
            quantity: qty,
            unitPrice: cert.amount,
            lineTotal: cert.amount * qty,
            wholesaleApplied: false,
            customText: customText || undefined,
          });
          continue;
        }

        const service = db.services.find((s) => s.id === itemId);
        if (!service) {
          return NextResponse.json(
            { error: "Одна из выбранных услуг не найдена в каталоге." },
            { status: 404, headers: NO_STORE_HEADERS }
          );
        }
        if (!service.active) {
          return NextResponse.json(
            { error: "Одна из выбранных услуг временно недоступна." },
            { status: 400, headers: NO_STORE_HEADERS }
          );
        }

        const mode = rawItem.variantMode === "stock" ? "stock" : "order";
        const pricing = computeServicePricing(
          service,
          mode,
          qty,
          db.settings.discountPercent,
          rawVariantId || undefined
        );
        const variantLabel =
          sanitizeText(rawItem.variantLabel, 80) || pricing.variantLabel;
        const assistFee = computeDesignerAssistFee(
          resolveDesignerAssistMode(rawItem.designerAssist),
          pricing.finalTotal
        );

        verifiedItems.push({
          kind: "service",
          itemId: service.id,
          title: service.title,
          variantMode: pricing.effectiveVariantMode,
          variantId: pricing.variantId,
          variantLabel,
          quantity: qty,
          unitPrice: pricing.unitPrice,
          lineTotal: pricing.finalTotal + assistFee,
          wholesaleApplied: pricing.wholesaleApplied,
          customText: customText || undefined,
          customPhotoName: customPhotoName || undefined,
          customPhotoDataUrl,
          originalPhotoId,
        });
      }

      if (verifiedItems.length === 0) {
        return NextResponse.json(
          { error: "Корзина не содержит корректных позиций." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const totalQuantity = verifiedItems.reduce((sum, item) => sum + item.quantity, 0);
      const rawSubtotal = verifiedItems.reduce(
        (sum, item) => sum + item.lineTotal,
        0
      );

      let promoCodeApplied: string | undefined;
      let promoDiscountApplied: number | undefined;
      let estimatedTotal = rawSubtotal;

      if (requestedPromo) {
        const promo = (db.promos ?? []).find(
          (p) => p.code.toUpperCase() === requestedPromo
        );
        const promoResult = computePromoDiscount(rawSubtotal, promo);
        if (!promoResult.valid || !promo) {
          return NextResponse.json(
            {
              error:
                promoResult.reason ||
                "Промокод недействителен или сумма заказа ниже минимальной.",
            },
            { status: 400, headers: NO_STORE_HEADERS }
          );
        }
        promoCodeApplied = promo.code;
        promoDiscountApplied = promoResult.discountAmount;
        estimatedTotal = promoResult.finalTotal;
      }

      const firstItem = verifiedItems[0];
      const firstOriginalPhoto = verifiedItems.find((i) => i.originalPhotoId)?.originalPhotoId;
      const serviceTitle =
        verifiedItems.length === 1
          ? firstItem.title
          : `Заказ из корзины (${verifiedItems.length} поз.): ${firstItem.title} и др.`;

      const customNotes = verifiedItems
        .map((item) => item.customText)
        .filter((txt): txt is string => Boolean(txt))
        .join(" | ");

      const createdAt = new Date().toISOString();
      const atomicResult = await insertOrderAtomic(
        {
          createdAt,
          customerName,
          customerPhone,
          serviceId:
            verifiedItems.length === 1 ? firstItem.itemId : "cart-multi-order",
          serviceTitle: serviceTitle.slice(0, 180),
          variantId: verifiedItems.length === 1 ? firstItem.variantId : undefined,
          variantLabel:
            verifiedItems.length === 1
              ? firstItem.variantLabel
              : "Корзина интернет-магазина",
          quantity: totalQuantity,
          customText:
            sanitizeText(customNotes || orderComment, 240) ||
            "Без дополнительных комментариев",
          deliveryMethod,
          estimatedTotal,
          promoCode: promoCodeApplied,
          promoDiscount: promoDiscountApplied,
          status: "new",
          statusUpdatedAt: createdAt,
          statusHistory: [{ status: "new", at: createdAt }],
          comment: orderComment || undefined,
          originalPhotoId: firstOriginalPhoto,
          items: verifiedItems,
        },
        {
          idempotencyKey,
          spendBonusPoints,
          authenticatedPhoneNormalized: customerActor?.phoneNormalized,
          enforceStock: true,
        }
      );

      if (atomicResult.idempotentReplay) {
        return NextResponse.json(
          { ok: true, order: atomicResult.order, idempotentReplay: true },
          { status: 200, headers: NO_STORE_HEADERS }
        );
      }

      if (atomicResult.outboxEventId) {
        const eventId = atomicResult.outboxEventId;
        void notifyOrderTelegram(atomicResult.order).then((tgRes) =>
          markOutboxEventStatus(
            eventId,
            tgRes.ok ? (tgRes.skipped ? "skipped" : "sent") : "failed",
            tgRes.error
          ).catch(() => undefined)
        );
      }

      const response = NextResponse.json(
        { ok: true, order: atomicResult.order },
        { status: 201, headers: NO_STORE_HEADERS }
      );
      await attachCustomerCabinetCookie(
        request,
        response,
        customerName,
        customerPhone,
        atomicResult.order.id
      );
      return response;
    }

    const serviceId = sanitizeText(body.serviceId, 80);
    const quantity = normalizeQuantity(body.quantity);
    const rawVariantId = sanitizeText(body.variantId, 40);

    const isGiftCert = serviceId === "srv-gift-certificate";
    const service = isGiftCert
      ? undefined
      : db.services.find((item) => item.id === serviceId);

    if (!isGiftCert && !service) {
      return NextResponse.json(
        { error: "Выбранная услуга не найдена в каталоге." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }
    if (!isGiftCert && service && !service.active) {
      return NextResponse.json(
        { error: "Выбранная услуга временно недоступна для заказа." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const mode = body.variantMode === "stock" ? "stock" : "order";
    const pricing = isGiftCert
      ? (() => {
          const cert = resolveGiftCertificateDenomination(rawVariantId);
          return {
            effectiveVariantMode: "order" as const,
            variantId: cert.variantId,
            variantLabel: cert.label,
            unitPrice: cert.amount,
            baseTotal: cert.amount * quantity,
            wholesaleApplied: false,
            finalTotal: cert.amount * quantity,
          };
        })()
      : computeServicePricing(
          service!,
          mode,
          quantity,
          db.settings.discountPercent,
          rawVariantId || undefined
        );

    const singleAssistFee = isGiftCert
      ? 0
      : computeDesignerAssistFee(
          resolveDesignerAssistMode(body.designerAssist),
          pricing.finalTotal
        );
    const subtotalWithAssist = pricing.finalTotal + singleAssistFee;
    let estimatedTotal = subtotalWithAssist;
    let promoCodeApplied: string | undefined;
    let promoDiscountApplied: number | undefined;
    if (requestedPromo) {
      const promo = (db.promos ?? []).find(
        (p) => p.code.toUpperCase() === requestedPromo
      );
      const promoResult = computePromoDiscount(subtotalWithAssist, promo);
      if (!promoResult.valid || !promo) {
        return NextResponse.json(
          {
            error:
              promoResult.reason ||
              "Промокод недействителен или сумма заказа ниже минимальной.",
          },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      promoCodeApplied = promo.code;
      promoDiscountApplied = promoResult.discountAmount;
      estimatedTotal = promoResult.finalTotal;
    }

    const variantLabel =
      sanitizeText(body.variantLabel, 80) || pricing.variantLabel;
    const customText =
      sanitizeText(body.customText, 240) || "Без дополнительной надписи";
    const customPhotoName = sanitizeText(body.customPhotoName, 80);
    const customPhotoDataUrl = sanitizeUploadedPhotoDataUrl(
      body.customPhotoDataUrl
    );
    const originalPhotoId = sanitizeUploadId(body.originalPhotoId);

    const createdAt = new Date().toISOString();
    const atomicResult = await insertOrderAtomic(
      {
        createdAt,
        customerName,
        customerPhone,
        serviceId: isGiftCert ? "srv-gift-certificate" : service!.id,
        serviceTitle: isGiftCert
          ? "Подарочный сертификат «Почта Радости»"
          : service!.title,
        variantId: pricing.variantId,
        variantLabel,
        quantity,
        customText,
        deliveryMethod,
        estimatedTotal,
        promoCode: promoCodeApplied,
        promoDiscount: promoDiscountApplied,
        status: "new",
        statusUpdatedAt: createdAt,
        statusHistory: [{ status: "new", at: createdAt }],
        comment: orderComment || undefined,
        customPhotoName: customPhotoName || undefined,
        customPhotoDataUrl,
        originalPhotoId,
      },
      {
        idempotencyKey,
        spendBonusPoints,
        authenticatedPhoneNormalized: customerActor?.phoneNormalized,
        enforceStock: false,
      }
    );

    if (atomicResult.idempotentReplay) {
      return NextResponse.json(
        { ok: true, order: atomicResult.order, idempotentReplay: true },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    if (atomicResult.outboxEventId) {
      const eventId = atomicResult.outboxEventId;
      void notifyOrderTelegram(atomicResult.order).then((tgRes) =>
        markOutboxEventStatus(
          eventId,
          tgRes.ok ? (tgRes.skipped ? "skipped" : "sent") : "failed",
          tgRes.error
        ).catch(() => undefined)
      );
    }

    const response = NextResponse.json(
      { ok: true, order: atomicResult.order },
      { status: 201, headers: NO_STORE_HEADERS }
    );
    await attachCustomerCabinetCookie(
      request,
      response,
      customerName,
      customerPhone,
      atomicResult.order.id
    );
    return response;
  } catch (error) {
    if (error instanceof StockConflictError) {
      return NextResponse.json(
        {
          error: error.message,
          code: "OUT_OF_STOCK",
          productId: error.productId,
          available: error.available,
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }
    if (error instanceof BonusUnauthorizedError) {
      return NextResponse.json(
        { error: error.message, code: "BONUS_AUTH_REQUIRED" },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }
    if (error instanceof IdempotencyConflictError) {
      return NextResponse.json(
        { error: error.message, code: "IDEMPOTENCY_CONFLICT" },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }
    console.error("POST /api/orders failed:", error);
    return NextResponse.json(
      {
        error:
          "Не удалось сохранить заявку. Попробуйте написать в WhatsApp или Telegram.",
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
