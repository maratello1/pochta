"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Award,
  CheckCircle2,
  MessageCircle,
  PackageCheck,
  Send,
  ShoppingBag,
  TicketPercent,
  X,
} from "lucide-react";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { SafeImage } from "@/components/BrandLogo";
import { useCart } from "@/components/CartProvider";
import { trackStoreEvent } from "@/lib/analytics";
import { INITIAL_STORE_DB } from "@/data/initial-data";
import { generateStaticOrderId, IS_STATIC_EXPORT } from "@/lib/asset-path";
import {
  computePromoDiscount,
  DELIVERY_OPTIONS,
  formatRub,
} from "@/lib/catalog";
import { isSafeImageDataUrl } from "@/lib/mockup";
import { saveRecentOrder } from "@/lib/recent-orders";
import type {
  LoyaltySummary,
  OrderLead,
  PromoCode,
  ShopSettings,
} from "@/types/cms";

interface CheckoutPageClientProps {
  settings: ShopSettings;
  imageByItemId?: Record<string, string>;
}

/**
 * Multi-item checkout flow creating sanitized server-priced OrderLead records via POST /api/orders
 * with 152-FZ empty-by-default consent and honeypot protection.
 */
export function CheckoutPageClient({
  settings,
  imageByItemId = {},
}: CheckoutPageClientProps) {
  const { items, getLinePricing, getTotals, clearCart } = useCart();

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deliveryMethod, setDeliveryMethod] = useState(DELIVERY_OPTIONS[0]);
  const [comment, setComment] = useState("");
  const [promoInput, setPromoInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<Omit<PromoCode, "id" | "active"> | null>(null);
  const [promoChecking, setPromoChecking] = useState(false);
  const [promoFeedback, setPromoFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [consent, setConsent] = useState(false);
  const [websiteHp, setWebsiteHp] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<OrderLead | null>(null);
  const [cabinetSession, setCabinetSession] = useState<{
    displayName: string;
    maskedPhone: string;
    loyalty: LoyaltySummary | null;
  } | null>(null);
  const [useBonus, setUseBonus] = useState(false);
  const idempotencyKeyRef = useRef<string | null>(null);
  const trackedBeginCheckoutRef = useRef(false);
  const CHECKOUT_DRAFT_KEY = "pochta_checkout_draft_v1";

  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        const raw = window.sessionStorage.getItem(CHECKOUT_DRAFT_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as {
          customerName?: string;
          customerPhone?: string;
          deliveryMethod?: string;
          comment?: string;
          promoInput?: string;
        };
        if (typeof parsed.customerName === "string" && parsed.customerName) {
          setCustomerName(parsed.customerName);
        }
        if (typeof parsed.customerPhone === "string" && parsed.customerPhone) {
          setCustomerPhone(parsed.customerPhone);
        }
        if (
          typeof parsed.deliveryMethod === "string" &&
          DELIVERY_OPTIONS.includes(parsed.deliveryMethod)
        ) {
          setDeliveryMethod(parsed.deliveryMethod);
        }
        if (typeof parsed.comment === "string" && parsed.comment) {
          setComment(parsed.comment);
        }
        if (typeof parsed.promoInput === "string" && parsed.promoInput) {
          setPromoInput(parsed.promoInput);
        }
      } catch {
        // Ignore unavailable or corrupted sessionStorage
      }
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    if (createdOrder) return;
    const t = window.setTimeout(() => {
      try {
        window.sessionStorage.setItem(
          CHECKOUT_DRAFT_KEY,
          JSON.stringify({
            customerName,
            customerPhone,
            deliveryMethod,
            comment,
            promoInput,
          })
        );
      } catch {
        // Ignore storage quota errors
      }
    }, 250);
    return () => window.clearTimeout(t);
  }, [customerName, customerPhone, deliveryMethod, comment, promoInput, createdOrder]);

  const totals = getTotals(settings.discountPercent);
  const promoCalc = appliedPromo
    ? computePromoDiscount(totals.subtotal, {
        id: "applied",
        active: true,
        ...appliedPromo,
      })
    : { valid: false, discountAmount: 0, finalTotal: totals.subtotal };
  const payableAfterPromo = promoCalc.valid
    ? promoCalc.finalTotal
    : totals.subtotal;
  const maxBonusSpend =
    cabinetSession?.loyalty && cabinetSession.loyalty.balance > 0 && payableAfterPromo > 0
      ? Math.min(cabinetSession.loyalty.balance, Math.floor(payableAfterPromo * 0.3))
      : 0;
  const appliedBonus = useBonus && maxBonusSpend > 0 ? maxBonusSpend : 0;
  const payableTotal = Math.max(0, payableAfterPromo - appliedBonus);
  const estimatedCashback =
    payableTotal > 0
      ? Math.max(
          10,
          Math.round(
            payableTotal *
              ((cabinetSession?.loyalty?.cashbackPercent ?? 5) / 100)
          )
        )
      : 0;

  useEffect(() => {
    if (!trackedBeginCheckoutRef.current && items.length > 0) {
      trackedBeginCheckoutRef.current = true;
      trackStoreEvent({
        eventType: "begin_checkout",
        valueRub: totals.subtotal,
      });
    }
  }, [items.length, totals.subtotal]);

  useEffect(() => {
    if (IS_STATIC_EXPORT) return;
    let active = true;
    fetch("/api/customer/session", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            authenticated?: boolean;
            customer?: { displayName?: string; maskedPhone?: string };
            loyalty?: LoyaltySummary;
          } | null
        ) => {
          if (!active || !data?.authenticated) return;
          const displayName = data.customer?.displayName || "";
          setCabinetSession({
            displayName,
            maskedPhone: data.customer?.maskedPhone || "",
            loyalty: data.loyalty ?? null,
          });
          if (displayName) {
            setCustomerName((prev) => (prev.trim() ? prev : displayName));
          }
        }
      )
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    idempotencyKeyRef.current = null;
  }, [items, appliedPromo?.code, appliedBonus, customerPhone]);

  async function handleApplyPromo() {
    const code = promoInput.trim().toUpperCase();
    if (code.length < 3) {
      setPromoFeedback({
        type: "err",
        text: "Введите промокод (минимум 3 символа).",
      });
      return;
    }

    setPromoChecking(true);
    setPromoFeedback(null);

    if (IS_STATIC_EXPORT) {
      const found = (INITIAL_STORE_DB.promos ?? []).find(
        (p) => p.active && p.code.toUpperCase() === code
      );
      if (!found) {
        setAppliedPromo(null);
        setPromoFeedback({
          type: "err",
          text: "Промокод не найден или неактивен.",
        });
        setPromoChecking(false);
        return;
      }
      const check = computePromoDiscount(totals.subtotal, found);
      if (!check.valid) {
        setAppliedPromo(null);
        setPromoFeedback({
          type: "err",
          text: `Минимальная сумма заказа для ${found.code}: ${formatRub(found.minOrderTotal ?? 0)}.`,
        });
        setPromoChecking(false);
        return;
      }
      setAppliedPromo({
        code: found.code,
        label: found.label,
        discountType: found.discountType,
        value: found.value,
        minOrderTotal: found.minOrderTotal,
      });
      setPromoFeedback({
        type: "ok",
        text: `${found.code} применён (−${formatRub(check.discountAmount)}): ${found.label}`,
      });
      setPromoChecking(false);
      return;
    }

    try {
      const res = await fetch("/api/promos/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, subtotal: totals.subtotal }),
      });
      const payload = (await res.json()) as {
        valid?: boolean;
        promo?: Omit<PromoCode, "id" | "active">;
        discountAmount?: number;
        error?: string;
      };
      if (!res.ok || !payload.valid || !payload.promo) {
        setAppliedPromo(null);
        setPromoFeedback({
          type: "err",
          text: payload.error || "Промокод не найден или неактивен.",
        });
        return;
      }

      setAppliedPromo(payload.promo);
      setPromoFeedback({
        type: "ok",
        text: `${payload.promo.code} применён (−${formatRub(payload.discountAmount ?? 0)}): ${payload.promo.label}`,
      });
    } catch {
      setPromoFeedback({
        type: "err",
        text: "Не удалось проверить промокод. Попробуйте ещё раз.",
      });
    } finally {
      setPromoChecking(false);
    }
  }

  const buildWhatsappHref = (order: OrderLead) => {
    const lineSummary =
      order.items && order.items.length > 0
        ? order.items
            .map(
              (item) =>
                `• ${item.title} × ${item.quantity} (${item.variantLabel})${
                  item.customText ? ` — «${item.customText}»` : ""
                }`
            )
            .join("\n")
        : `• ${order.serviceTitle} (${order.quantity} шт.)`;

    const text = [
      `Здравствуйте, Почта Радости! Оформлен заказ ${order.id}:`,
      lineSummary,
      `• Получение: ${order.deliveryMethod}`,
      `• Сумма: ${formatRub(order.estimatedTotal)}`,
      `• Имя: ${order.customerName}, тел.: ${order.customerPhone}`,
    ].join("\n");

    return `${settings.whatsappUrl}?text=${encodeURIComponent(text)}`;
  };

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (items.length === 0) return;

    setErrorMessage(null);
    setSubmitting(true);

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `chk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }

    if (IS_STATIC_EXPORT) {
      const demoId = generateStaticOrderId();
      const orderPreview: OrderLead = {
        id: demoId,
        createdAt: new Date().toISOString(),
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        serviceId: items[0]?.itemId || "cart",
        serviceTitle:
          items.length === 1
            ? items[0].title
            : `Корзина (${items.length} поз.)`,
        variantLabel:
          items.length === 1 ? items[0].variantLabel : "Сборный заказ",
        quantity: items.reduce((s, i) => s + i.quantity, 0),
        customText: comment.trim() || "Заказ со статической витрины GitHub Pages",
        deliveryMethod,
        estimatedTotal: payableTotal,
        promoCode: promoCalc.valid ? appliedPromo?.code : undefined,
        promoDiscount: promoCalc.valid ? promoCalc.discountAmount : undefined,
        status: "new",
        items: items.map((it) => ({
          kind: it.kind,
          itemId: it.itemId,
          title: it.title,
          variantId: it.variantId,
          variantLabel: it.variantLabel,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          lineTotal: it.unitPrice * it.quantity,
          customText: it.customText,
          customPhotoName: it.customPhotoName,
          customPhotoDataUrl: it.customPhotoDataUrl,
        })),
      };
      saveRecentOrder({
        id: orderPreview.id,
        createdAt: orderPreview.createdAt,
        estimatedTotal: orderPreview.estimatedTotal,
        serviceTitle: orderPreview.serviceTitle,
        phoneLast4: customerPhone,
      });
      try {
        window.sessionStorage.removeItem(CHECKOUT_DRAFT_KEY);
      } catch {
        // Ignore storage errors
      }
      setCreatedOrder(orderPreview);
      clearCart();
      setSubmitting(false);
      return;
    }

    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKeyRef.current,
        },
        body: JSON.stringify({
          customerName,
          customerPhone,
          deliveryMethod,
          comment,
          promoCode: promoCalc.valid ? appliedPromo?.code : undefined,
          spendBonusPoints: appliedBonus > 0 ? appliedBonus : undefined,
          consent,
          website_hp: websiteHp,
          items: items.map((item) => ({
            kind: item.kind,
            itemId: item.itemId,
            variantMode: item.variantMode,
            variantId: item.variantId,
            variantLabel: item.variantLabel,
            quantity: item.quantity,
            designerAssist: item.designerAssist,
            customText: item.customText,
            customPhotoName: item.customPhotoName,
            customPhotoDataUrl: item.customPhotoDataUrl,
            originalPhotoId: item.originalPhotoId,
          })),
        }),
      });

      const payload = (await response.json()) as {
        ok?: boolean;
        order?: OrderLead;
        error?: string;
      };

      if (!response.ok || !payload.order) {
        setErrorMessage(
          payload.error || "Проверьте заполнение обязательных полей."
        );
        return;
      }

      saveRecentOrder({
        id: payload.order.id,
        createdAt: payload.order.createdAt,
        estimatedTotal: payload.order.estimatedTotal,
        serviceTitle: payload.order.serviceTitle,
        phoneLast4: customerPhone,
      });
      idempotencyKeyRef.current = null;
      try {
        window.sessionStorage.removeItem(CHECKOUT_DRAFT_KEY);
      } catch {
        // Ignore storage errors
      }
      setCreatedOrder(payload.order);
      clearCart();
    } catch {
      setErrorMessage(
        "Сетевая ошибка при отправке заказа. Пожалуйста, напишите нам в WhatsApp или Telegram."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="py-8 sm:py-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Breadcrumbs
          items={[
            { label: "Корзина", href: "/cart" },
            { label: "Оформление заказа" },
          ]}
        />

        {createdOrder ? (
          <div className="mx-auto max-w-3xl rounded-3xl border-2 border-[#0F766E] bg-white p-6 sm:p-8 shadow-lg space-y-6">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="h-9 w-9 shrink-0 text-[#0F766E]" />
              <div>
                <span className="font-mono-num text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                  Заказ принят · {createdOrder.id}
                </span>
                <h1 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
                  Спасибо, {createdOrder.customerName}!
                </h1>
                <p className="mt-1 text-sm sm:text-base text-[#475569]">
                  Заказ сохранён в студии «Почта Радости». Если в заказе есть
                  фотопечать, отправьте макеты или фото в WhatsApp / Telegram —
                  подтвердим сборку и готовность.
                </p>
              </div>
            </div>

            {createdOrder.items && createdOrder.items.length > 0 && (
              <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                  Состав заказа ({createdOrder.quantity} шт.)
                </div>
                <ul className="space-y-1.5 text-sm">
                  {createdOrder.items.map((line, index) => (
                    <li
                      key={`${createdOrder.id}-line-${index}`}
                      className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#E7E0D6] pb-1.5 last:border-b-0 last:pb-0"
                    >
                      <span className="flex items-center gap-2 font-medium text-[#0F172A]">
                        {isSafeImageDataUrl(line.customPhotoDataUrl) && (
                          <span
                            role="img"
                            aria-label={line.customPhotoName || "Макет"}
                            className="inline-block h-7 w-7 shrink-0 rounded-md border border-[#E7E0D6] bg-white bg-cover bg-center"
                            style={{
                              backgroundImage: `url("${line.customPhotoDataUrl}")`,
                            }}
                          />
                        )}
                        <span>
                          {line.title} × {line.quantity}
                          {line.customText ? ` («${line.customText}»)` : ""}
                          {isSafeImageDataUrl(line.customPhotoDataUrl)
                            ? ` · фото: ${line.customPhotoName || "макет"}`
                            : ""}
                        </span>
                      </span>
                      <span className="font-mono-num font-bold text-[#E11D48]">
                        {line.lineTotal > 0
                          ? formatRub(line.lineTotal)
                          : "По запросу"}
                      </span>
                    </li>
                  ))}
                </ul>
                {createdOrder.bonusSpent && createdOrder.bonusSpent > 0 ? (
                  <div className="flex items-baseline justify-between text-xs font-bold text-[#0F766E]">
                    <span>Списано бонусов:</span>
                    <span className="font-mono-num">
                      −{formatRub(createdOrder.bonusSpent)}
                    </span>
                  </div>
                ) : null}
                <div className="flex items-baseline justify-between border-t border-[#E7E0D6] pt-2 text-base font-extrabold">
                  <span>Итого:</span>
                  <span className="font-mono-num text-[#E11D48]">
                    {formatRub(createdOrder.estimatedTotal)}
                  </span>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              <a
                href={buildWhatsappHref(createdOrder)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#0F766E] px-5 py-3 text-sm font-bold text-white hover:bg-[#0D9488]"
              >
                <MessageCircle className="h-4 w-4 shrink-0" />
                <span>Передать фото / подтвердить в WhatsApp</span>
              </a>
              <a
                href={settings.telegramManagerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#0284C7] px-5 py-3 text-sm font-bold text-white hover:bg-[#0369A1]"
              >
                <Send className="h-4 w-4 shrink-0" />
                <span>Написать в Telegram {settings.telegramManagerHandle}</span>
              </a>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href={`/orders?id=${encodeURIComponent(createdOrder.id)}`}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#0F172A] px-4 py-2 text-sm font-bold text-white hover:bg-[#E11D48]"
              >
                Отследить статус заказа →
              </Link>
              <Link
                href="/catalog"
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-4 py-2 text-sm font-bold text-[#0F172A] hover:border-[#E11D48]"
              >
                Вернуться в каталог
              </Link>
              <Link
                href="/"
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-white px-4 py-2 text-sm font-bold text-[#0F172A]"
              >
                На главную
              </Link>
            </div>
          </div>
        ) : items.length === 0 ? (
          <div className="mt-4 rounded-3xl border border-dashed border-[#E7E0D6] bg-white p-8 text-center">
            <ShoppingBag className="mx-auto h-10 w-10 text-[#E11D48]" />
            <h1 className="mt-3 font-display text-xl sm:text-2xl font-extrabold text-[#0F172A]">
              Нет товаров для оформления
            </h1>
            <p className="mt-1 text-sm text-[#475569]">
              Добавьте хотя бы один подарок или услугу печати в корзину перед
              оформлением.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link
                href="/catalog"
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#E11D48] px-5 py-2 text-sm font-bold text-white"
              >
                Перейти в каталог
              </Link>
              <Link
                href="/services"
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-5 py-2 text-sm font-bold text-[#0F172A]"
              >
                Услуги печати
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <form
              onSubmit={handleSubmit}
              className="lg:col-span-7 rounded-3xl border border-[#E7E0D6] bg-white p-6 sm:p-8 shadow-sm space-y-5"
            >
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
                Оформление заказа
              </h1>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="checkout-name"
                    className="mb-1.5 block text-sm font-bold text-[#0F172A]"
                  >
                    Ваше имя *
                  </label>
                  <input
                    id="checkout-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Например: Алина"
                    className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm text-[#0F172A] focus:border-[#E11D48] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="checkout-phone"
                    className="mb-1.5 block text-sm font-bold text-[#0F172A]"
                  >
                    Телефон или Telegram/WhatsApp *
                  </label>
                  <input
                    id="checkout-phone"
                    type="tel"
                    required
                    minLength={7}
                    maxLength={40}
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="+7 (928) 000-00-00"
                    className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm text-[#0F172A] focus:border-[#E11D48] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="checkout-delivery"
                  className="mb-1.5 block text-sm font-bold text-[#0F172A]"
                >
                  Способ получения заказа
                </label>
                <select
                  id="checkout-delivery"
                  value={deliveryMethod}
                  onChange={(e) => setDeliveryMethod(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm font-semibold text-[#0F172A] focus:border-[#E11D48] focus:bg-white focus:outline-none"
                >
                  {DELIVERY_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="checkout-comment"
                  className="mb-1.5 block text-sm font-bold text-[#0F172A]"
                >
                  Комментарий к заказу (удобное время, детали доставки)
                </label>
                <textarea
                  id="checkout-comment"
                  rows={3}
                  maxLength={280}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Например: заберём сегодня вечером после 18:00, оплата картой на месте"
                  className="w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] p-3.5 text-sm text-[#0F172A] focus:border-[#E11D48] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="hidden" aria-hidden="true">
                <label htmlFor="checkout-hp">Ваш сайт</label>
                <input
                  id="checkout-hp"
                  type="text"
                  name="website_hp"
                  tabIndex={-1}
                  autoComplete="off"
                  value={websiteHp}
                  onChange={(e) => setWebsiteHp(e.target.value)}
                />
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 text-xs sm:text-sm leading-relaxed text-[#0F172A]">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 h-5 w-5 shrink-0 rounded accent-[#E11D48]"
                />
                <span>
                  Я даю{" "}
                  <Link href="/consent" className="font-bold text-[#E11D48] underline">
                    согласие на обработку персональных данных
                  </Link>{" "}
                  в соответствии с Федеральным законом № 152-ФЗ, ознакомлен(а) с{" "}
                  <Link href="/privacy" className="font-bold text-[#E11D48] underline">
                    Политикой конфиденциальности
                  </Link>{" "}
                  и условиями{" "}
                  <Link href="/offer" className="font-bold text-[#E11D48] underline">
                    Публичной оферты
                  </Link>
                  .
                </span>
              </label>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900"
                >
                  {errorMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !consent}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#E11D48] px-6 py-3 text-base font-bold text-white shadow-sm transition-colors hover:bg-[#BE123C] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none"
              >
                <PackageCheck className="h-5 w-5 shrink-0" />
                <span>
                  {submitting
                    ? "Отправляем заказ..."
                    : `Подтвердить заказ (${formatRub(payableTotal)})`}
                </span>
              </button>
            </form>

            <aside className="lg:col-span-5">
              <div className="sticky top-24 rounded-3xl border border-[#E7E0D6] bg-white p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-extrabold text-[#0F172A]">
                    Ваш заказ ({totals.totalCount} шт.)
                  </h2>
                  <Link
                    href="/cart"
                    className="text-xs font-bold text-[#E11D48] hover:underline"
                  >
                    Изменить
                  </Link>
                </div>

                <ul className="divide-y divide-[#E7E0D6] text-xs sm:text-sm">
                  {items.map((item) => {
                    const { lineFinal } = getLinePricing(
                      item,
                      settings.discountPercent
                    );
                    return (
                      <li
                        key={item.key}
                        className="flex items-start justify-between gap-3 py-3"
                      >
                        <div className="flex min-w-0 items-start gap-2.5">
                          <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-[#E7E0D6] bg-[#FAF7F2]">
                            <SafeImage
                              src={imageByItemId[item.itemId] ?? item.imageUrl}
                              alt={item.shortLabel}
                              labelFallback={item.shortLabel}
                              className="object-cover"
                            />
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            <div className="font-bold text-[#0F172A]">
                              {item.title}
                            </div>
                            <div className="text-xs text-[#475569]">
                              {item.quantity} шт. · {item.variantLabel}
                            </div>
                            {item.customText && (
                              <div className="text-xs text-[#64748B]">
                                «{item.customText}»
                              </div>
                            )}
                            {isSafeImageDataUrl(item.customPhotoDataUrl) && (
                              <div className="mt-1.5 inline-flex items-center gap-2 rounded-lg border border-[#E7E0D6] bg-[#FAF7F2] px-2 py-1">
                                <span
                                  role="img"
                                  aria-label={item.customPhotoName || "Макет"}
                                  className="inline-block h-7 w-7 shrink-0 rounded border border-[#E7E0D6] bg-white bg-cover bg-center"
                                  style={{
                                    backgroundImage: `url("${item.customPhotoDataUrl}")`,
                                  }}
                                />
                                <span className="max-w-[160px] truncate text-[11px] font-semibold text-[#0F766E]">
                                  Фото: {item.customPhotoName || "макет"}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                        <span className="shrink-0 font-mono-num font-extrabold text-[#E11D48]">
                          {item.unitPrice > 0
                            ? formatRub(lineFinal)
                            : "По запросу"}
                        </span>
                      </li>
                    );
                  })}
                </ul>

                <div className="border-t border-dashed border-[#E7E0D6] pt-4 space-y-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="checkout-promo"
                      className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A]"
                    >
                      <TicketPercent className="h-3.5 w-3.5 text-[#0F766E]" />
                      <span>Промокод (если есть)</span>
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="checkout-promo"
                        type="text"
                        maxLength={24}
                        value={promoInput}
                        onChange={(e) =>
                          setPromoInput(e.target.value.toUpperCase())
                        }
                        placeholder="Например, POCHTA5"
                        className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 font-mono-num text-xs sm:text-sm font-bold uppercase text-[#0F172A] focus:border-[#0F766E] focus:bg-white focus:outline-none"
                      />
                      {appliedPromo ? (
                        <button
                          type="button"
                          onClick={() => {
                            setAppliedPromo(null);
                            setPromoFeedback(null);
                            setPromoInput("");
                          }}
                          aria-label="Убрать промокод"
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 text-xs font-bold text-[#475569] hover:text-[#E11D48]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={promoChecking || promoInput.trim().length < 3}
                          onClick={() => void handleApplyPromo()}
                          className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#0F172A] px-4 text-xs font-bold text-white hover:bg-[#0F766E] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                        >
                          {promoChecking ? "Проверка…" : "Применить"}
                        </button>
                      )}
                    </div>
                    {promoFeedback && (
                      <p
                        className={`text-xs font-semibold ${
                          promoFeedback.type === "ok"
                            ? "text-[#0F766E]"
                            : "text-[#E11D48]"
                        }`}
                      >
                        {promoFeedback.text}
                      </p>
                    )}
                  </div>

                  {totals.wholesaleSavings > 0 && (
                    <div className="flex items-baseline justify-between text-xs font-bold text-[#0F766E]">
                      <span>Скидка за опт:</span>
                      <span className="font-mono-num">
                        −{formatRub(totals.wholesaleSavings)}
                      </span>
                    </div>
                  )}
                  {promoCalc.valid && promoCalc.discountAmount > 0 && (
                    <div className="flex items-baseline justify-between text-xs font-bold text-[#0F766E]">
                      <span>Скидка по промокоду {appliedPromo?.code}:</span>
                      <span className="font-mono-num">
                        −{formatRub(promoCalc.discountAmount)}
                      </span>
                    </div>
                  )}

                  {cabinetSession?.loyalty && maxBonusSpend > 0 && (
                    <div className="rounded-xl border border-[#0F766E]/25 bg-emerald-50/70 p-3 space-y-1.5">
                      <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2 text-xs font-bold text-[#0F172A]">
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={useBonus}
                            onChange={(e) => setUseBonus(e.target.checked)}
                            className="h-4 w-4 accent-[#0F766E]"
                          />
                          <span>
                            Списать бонусы (доступно{" "}
                            <span className="font-mono-num text-[#0F766E]">
                              {cabinetSession.loyalty.balance} ₽
                            </span>
                            , до 30%)
                          </span>
                        </span>
                        <span className="font-mono-num text-xs font-extrabold text-[#0F766E]">
                          −{formatRub(maxBonusSpend)}
                        </span>
                      </label>
                      <p className="text-[11px] text-[#475569]">
                        Кабинет {cabinetSession.maskedPhone} · номер телефона должен
                        совпадать с вашим кабинетом.
                      </p>
                    </div>
                  )}

                  {appliedBonus > 0 && (
                    <div className="flex items-baseline justify-between text-xs font-bold text-[#0F766E]">
                      <span>Списано бонусами студии:</span>
                      <span className="font-mono-num">
                        −{formatRub(appliedBonus)}
                      </span>
                    </div>
                  )}

                  {(() => {
                    const totalSavings =
                      totals.wholesaleSavings +
                      (promoCalc.valid ? promoCalc.discountAmount : 0) +
                      appliedBonus;
                    if (totalSavings <= 0 && payableTotal < 3000) return null;
                    return (
                      <div className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-[#0F766E] space-y-0.5">
                        {totalSavings > 0 && (
                          <div className="flex items-center justify-between gap-2">
                            <span>Ваша выгода по заказу:</span>
                            <span className="font-mono-num">
                              −{formatRub(totalSavings)}
                            </span>
                          </div>
                        )}
                        {payableTotal >= 3000 && (
                          <div className="text-[11px] font-semibold">
                            Бесплатная доставка по Нальчику и подарочный пакет включены
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  <div className="flex items-baseline justify-between gap-3 pt-1">
                    <span className="font-bold text-[#0F172A]">
                      К оплате при получении:
                    </span>
                    <span className="shrink-0 whitespace-nowrap font-mono-num text-xl sm:text-2xl font-extrabold text-[#E11D48]">
                      {payableTotal > 0 ? formatRub(payableTotal) : "По запросу"}
                    </span>
                  </div>

                  {estimatedCashback > 0 && (
                    <div className="space-y-1.5 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 py-2.5 text-[11px] font-semibold text-[#475569]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5">
                          <Award className="h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />
                          <span>
                            Кешбэк после получения (
                            {cabinetSession?.loyalty?.cashbackPercent ?? 5}%)
                          </span>
                        </span>
                        <span className="shrink-0 whitespace-nowrap font-mono-num font-bold text-[#0F766E]">
                          +{estimatedCashback}&nbsp;Б
                        </span>
                      </div>
                      {!cabinetSession && (
                        <p className="text-[11px] font-normal text-[#64748B]">
                          Есть накопленные баллы?{" "}
                          <Link
                            href="/orders"
                            className="font-bold text-[#0F766E] underline"
                          >
                            Войдите в кабинет
                          </Link>
                          , чтобы списать до 30% заказа.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </aside>
          </div>
        )}
      </div>
    </section>
  );
}
