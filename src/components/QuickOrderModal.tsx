"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, PackageCheck, ShoppingBag, X, Zap } from "lucide-react";
import { generateStaticOrderId, IS_STATIC_EXPORT } from "@/lib/asset-path";
import { DELIVERY_OPTIONS, formatRub } from "@/lib/catalog";
import { saveRecentOrder } from "@/lib/recent-orders";
import type { OrderLead } from "@/types/cms";

interface QuickOrderModalProps {
  open: boolean;
  onClose: () => void;
  item: {
    kind: "product" | "service";
    itemId: string;
    title: string;
    shortLabel: string;
    variantId?: string;
    variantLabel: string;
    quantity: number;
    unitPrice: number;
    priceIsEstimate?: boolean;
    customText?: string;
  };
}

function generateIdemKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `quick-${crypto.randomUUID()}`;
  }
  return `quick-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Accessible 1-click express checkout modal backed by atomic POST /api/orders,
 * Idempotency-Key deduplication, 152-FZ consent, and Escape/backdrop dismiss.
 */
export function QuickOrderModal(props: QuickOrderModalProps) {
  if (!props.open) return null;
  return (
    <QuickOrderModalInner
      key={`${props.item.itemId}:${props.item.variantId ?? ""}:${props.item.quantity}`}
      {...props}
    />
  );
}

function QuickOrderModalInner({ open, onClose, item }: QuickOrderModalProps) {
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deliveryMethod, setDeliveryMethod] = useState(DELIVERY_OPTIONS[0]);
  const [consent, setConsent] = useState(false);
  const [websiteHp, setWebsiteHp] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<OrderLead | null>(null);
  const [idemKey] = useState<string>(generateIdemKey);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const estimatedTotal = Math.max(0, Math.round(item.unitPrice * item.quantity));

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    if (IS_STATIC_EXPORT) {
      const demoId = generateStaticOrderId();
      const orderPreview: OrderLead = {
        id: demoId,
        createdAt: new Date().toISOString(),
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        serviceId: item.itemId,
        serviceTitle: item.title,
        variantId: item.variantId,
        variantLabel: item.variantLabel,
        quantity: item.quantity,
        customText: item.customText || "Быстрый заказ в 1 клик",
        deliveryMethod,
        estimatedTotal,
        status: "new",
      };
      saveRecentOrder({
        id: orderPreview.id,
        createdAt: orderPreview.createdAt,
        estimatedTotal: orderPreview.estimatedTotal,
        serviceTitle: orderPreview.serviceTitle,
        phoneLast4: customerPhone,
      });
      setCreatedOrder(orderPreview);
      setSubmitting(false);
      return;
    }

    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idemKey,
        },
        body: JSON.stringify({
          customerName,
          customerPhone,
          deliveryMethod,
          consent,
          website_hp: websiteHp,
          items: [
            {
              kind: item.kind,
              itemId: item.itemId,
              variantId: item.variantId,
              variantLabel: item.variantLabel,
              quantity: item.quantity,
              customText: item.customText,
            },
          ],
        }),
      });

      const payload = (await response.json()) as {
        ok?: boolean;
        order?: OrderLead;
        error?: string;
      };

      if (!response.ok || !payload.order) {
        setErrorMessage(
          payload.error || "Не удалось оформить быстрый заказ. Проверьте поля."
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
      setCreatedOrder(payload.order);
    } catch {
      setErrorMessage("Сетевая ошибка при отправке быстрого заказа.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Быстрый заказ в 1 клик"
    >
      <div
        className="fixed inset-0 bg-[#111318]/65 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="modal-enter relative z-10 max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-[#E4E7EC] bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-7 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#E4E7EC] pb-3.5">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-900">
              <Zap className="h-3.5 w-3.5 text-[#FF6A00]" />
              <span>Быстрый заказ без корзины</span>
            </span>
            <h2 className="mt-1.5 font-display text-lg sm:text-xl font-extrabold text-[#111318]">
              {createdOrder ? `Заявка ${createdOrder.id} создана!` : item.shortLabel}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно быстрого заказа"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-[#E4E7EC] bg-[#F4F5F7] text-[#111318] hover:border-[#E11D48]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {createdOrder ? (
          <div className="mt-5 space-y-4">
            <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950">
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#0F766E]" />
              <div className="space-y-1 text-sm">
                <p className="font-bold">
                  Заказ {createdOrder.id} принят и зарезервирован!
                </p>
                <p className="text-xs sm:text-sm text-emerald-900">
                  {createdOrder.quantity} шт. · {createdOrder.variantLabel} ·{" "}
                  <strong className="font-mono-num">
                    {createdOrder.estimatedTotal > 0
                      ? formatRub(createdOrder.estimatedTotal)
                      : "Уточнит менеджер"}
                  </strong>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <Link
                href={`/orders?id=${encodeURIComponent(createdOrder.id)}`}
                onClick={onClose}
                className="inline-flex min-h-[46px] flex-1 items-center justify-center rounded-xl bg-[#111318] px-4 py-2 text-sm font-bold text-white hover:bg-[#E11D48]"
              >
                Отследить статус →
              </Link>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[46px] items-center justify-center rounded-xl border border-[#E4E7EC] bg-[#F4F5F7] px-4 py-2 text-sm font-bold text-[#111318]"
              >
                Закрыть
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#E4E7EC] bg-[#F4F5F7] px-4 py-3 text-xs sm:text-sm">
              <div className="min-w-0">
                <div className="font-bold text-[#111318]">{item.title}</div>
                <div className="text-[#525866]">
                  {item.variantLabel} · {item.quantity} шт.
                </div>
              </div>
              <div className="shrink-0 font-mono-num text-base font-extrabold text-[#E11D48]">
                {estimatedTotal > 0
                  ? `${item.priceIsEstimate ? "от " : ""}${formatRub(estimatedTotal)}`
                  : "По запросу"}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="quick-order-name"
                  className="mb-1 block text-xs font-bold text-[#111318]"
                >
                  Ваше имя *
                </label>
                <input
                  id="quick-order-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Алина"
                  className="min-h-[44px] w-full rounded-xl border border-[#E4E7EC] bg-[#F4F5F7] px-3.5 text-sm text-[#111318] focus:border-[#E11D48] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="quick-order-phone"
                  className="mb-1 block text-xs font-bold text-[#111318]"
                >
                  Телефон / WhatsApp *
                </label>
                <input
                  id="quick-order-phone"
                  type="tel"
                  required
                  minLength={7}
                  maxLength={40}
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+7 (928) 000-00-00"
                  className="min-h-[44px] w-full rounded-xl border border-[#E4E7EC] bg-[#F4F5F7] px-3.5 text-sm text-[#111318] focus:border-[#E11D48] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="quick-order-delivery"
                className="mb-1 block text-xs font-bold text-[#111318]"
              >
                Получение
              </label>
              <select
                id="quick-order-delivery"
                value={deliveryMethod}
                onChange={(e) => setDeliveryMethod(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#E4E7EC] bg-[#F4F5F7] px-3 text-xs sm:text-sm font-semibold text-[#111318] focus:border-[#E11D48] focus:bg-white focus:outline-none"
              >
                {DELIVERY_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="hidden" aria-hidden="true">
              <input
                type="text"
                name="website_hp"
                tabIndex={-1}
                autoComplete="off"
                value={websiteHp}
                onChange={(e) => setWebsiteHp(e.target.value)}
              />
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#E4E7EC] bg-[#F4F5F7] p-3 text-xs leading-relaxed text-[#111318]">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[#E11D48]"
              />
              <span>
                Даю отдельное{" "}
                <Link href="/consent" className="font-bold text-[#E11D48] underline">
                  согласие на обработку персональных данных
                </Link>{" "}
                и принимаю{" "}
                <Link href="/privacy" className="font-bold text-[#0F766E] underline">
                  политику конфиденциальности (152-ФЗ)
                </Link>
                .
              </span>
            </label>

            {errorMessage && (
              <div
                role="alert"
                className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-rose-900"
              >
                {errorMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !consent}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#FF6A00] px-5 py-3 text-sm sm:text-base font-bold text-white shadow-sm transition-colors hover:bg-[#EA580C] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <span>Оформляем...</span>
              ) : (
                <>
                  <PackageCheck className="h-5 w-5 shrink-0" />
                  <span>Подтвердить быстрый заказ</span>
                </>
              )}
            </button>
            <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#64748B]">
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>Оплата при получении после проверки в студии</span>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
