"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Check,
  CheckCircle2,
  Copy,
  Eye,
  MessageCircle,
  Minus,
  PackageCheck,
  Plus,
  Send,
  ShoppingBag,
  Sparkles,
  Tag,
  TicketPercent,
  X,
} from "lucide-react";
import { useCart } from "@/components/CartProvider";
import { INITIAL_STORE_DB } from "@/data/initial-data";
import { generateStaticOrderId, IS_STATIC_EXPORT } from "@/lib/asset-path";
import { MockupCustomizerPanel } from "@/components/MockupCustomizerPanel";
import { ServiceMockupViewer } from "@/components/ServiceMockupViewer";
import {
  computePromoDiscount,
  computeServicePricing,
  DELIVERY_OPTIONS,
  formatRub,
} from "@/lib/catalog";
import {
  computeDesignerAssistFee,
  DESIGNER_ASSIST_OPTIONS,
  formatMockupOrderNote,
  DEFAULT_MOCKUP_CUSTOMIZATION,
  isSafeImageDataUrl,
  type MockupCustomization,
} from "@/lib/mockup";
import { saveRecentOrder } from "@/lib/recent-orders";
import type {
  HomepageSectionConfig,
  OrderLead,
  PromoCode,
  ServiceItem,
  ShopSettings,
} from "@/types/cms";

interface OrderCalculatorProps {
  services: ServiceItem[];
  settings: ShopSettings;
  selectedServiceId: string;
  selectedVariantMode: "order" | "stock";
  onSelectServiceId: (serviceId: string) => void;
  onChangeVariantMode: (mode: "order" | "stock") => void;
  onOrderCreated?: (order: OrderLead) => void;
  sectionConfig?: HomepageSectionConfig;
}

/**
 * Interactive gift printing calculator with live SVG mockup preview,
 * wholesale -20% pricing for 10+ eligible units, 152-FZ compliance,
 * honeypot spam protection, and /api/orders persistence.
 */
export function OrderCalculator({
  services,
  settings,
  selectedServiceId,
  selectedVariantMode,
  onSelectServiceId,
  onChangeVariantMode,
  onOrderCreated,
  sectionConfig,
}: OrderCalculatorProps) {
  const activeServices = useMemo(
    () => services.filter((item) => item.active),
    [services]
  );

  const selectedService = useMemo(() => {
    return (
      activeServices.find((item) => item.id === selectedServiceId) ??
      activeServices[0] ??
      services[0]
    );
  }, [activeServices, services, selectedServiceId]);

  const { addItem } = useCart();
  const [variantIdByService, setVariantIdByService] = useState<
    Record<string, string>
  >({});
  const [quantity, setQuantity] = useState<number>(1);
  const [customText, setCustomText] = useState<string>("С любовью из Нальчика!");
  const [customization, setCustomization] = useState<MockupCustomization>(
    DEFAULT_MOCKUP_CUSTOMIZATION
  );
  const [deliveryMethod, setDeliveryMethod] = useState<string>(DELIVERY_OPTIONS[0]);
  const [customerName, setCustomerName] = useState<string>("");
  const [customerPhone, setCustomerPhone] = useState<string>("");
  const [promoInput, setPromoInput] = useState<string>("");
  const [appliedPromo, setAppliedPromo] = useState<Omit<PromoCode, "id" | "active"> | null>(null);
  const [promoChecking, setPromoChecking] = useState<boolean>(false);
  const [promoFeedback, setPromoFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [consent, setConsent] = useState<boolean>(false);
  const [websiteHp, setWebsiteHp] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<OrderLead | null>(null);
  const [addedToCartNotice, setAddedToCartNotice] = useState<boolean>(false);
  const [quoteCopied, setQuoteCopied] = useState<boolean>(false);
  const idempotencyKeyRef = useRef<string | null>(null);

  const selectedVariants = selectedService?.variants ?? [];
  const activeVariantId =
    selectedVariants.length > 0
      ? (variantIdByService[selectedService.id] ??
        (selectedVariantMode === "stock"
          ? selectedVariants.find((v) => v.mode === "stock")?.id
          : undefined) ??
        selectedVariants[0]?.id)
      : undefined;

  const pricing = computeServicePricing(
    selectedService ?? {
      priceOrder: 400,
      priceStock: null,
      wholesaleEligible: false,
    },
    selectedVariantMode,
    quantity,
    settings.discountPercent,
    activeVariantId
  );
  const {
    effectiveVariantMode,
    variantId: resolvedVariantId,
    unitPrice,
    wholesaleApplied,
    baseTotal,
    finalTotal,
  } = pricing;

  useEffect(() => {
    idempotencyKeyRef.current = null;
  }, [
    selectedService?.id,
    resolvedVariantId,
    quantity,
    customerPhone,
    appliedPromo?.code,
  ]);
  const designerAssistMode = customization.designerAssist ?? "none";
  const designerAssistFee = computeDesignerAssistFee(
    designerAssistMode,
    finalTotal
  );
  const subtotalWithAssist = finalTotal + designerAssistFee;
  const promoCalc = appliedPromo
    ? computePromoDiscount(subtotalWithAssist, {
        id: "applied",
        active: true,
        ...appliedPromo,
      })
    : { valid: false, discountAmount: 0, finalTotal: subtotalWithAssist };
  const payableTotal = promoCalc.valid
    ? promoCalc.finalTotal
    : subtotalWithAssist;
  const showTextileZone = Boolean(
    selectedService &&
      ["tshirt", "tshirt-text", "shopper", "pillow"].includes(
        selectedService.mockupType
      )
  );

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
      const check = computePromoDiscount(subtotalWithAssist, found);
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
        body: JSON.stringify({ code, subtotal: subtotalWithAssist }),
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

  const handleAddConfiguredToCart = () => {
    if (!selectedService) return;
    addItem({
      kind: "service",
      itemId: selectedService.id,
      title: selectedService.title,
      shortLabel: selectedService.shortLabel,
      imageUrl: selectedService.imageUrl,
      priceDisplay: `${unitPrice} ₽ (${pricing.variantLabel.toLowerCase()})`,
      unitPrice,
      priceIsEstimate: false,
      variantMode: effectiveVariantMode,
      variantId: resolvedVariantId,
      variantLabel: pricing.variantLabel,
      quantity,
      wholesaleEligible: selectedService.wholesaleEligible,
      designerAssist: designerAssistMode,
      customText: formatMockupOrderNote(customText, customization),
      customPhotoName: customization.photoName,
      customPhotoDataUrl: customization.photoDataUrl,
      originalPhotoId: customization.originalPhotoId,
      href: `/services/${selectedService.id}`,
    });
    setAddedToCartNotice(true);
    window.setTimeout(() => setAddedToCartNotice(false), 3000);
  };

  const buildWhatsappHref = (orderId?: string) => {
    const lines = [
      `Здравствуйте, Почта Радости! Хочу оформить заказ${orderId ? ` (${orderId})` : ""}:`,
      `• Услуга: ${selectedService?.title ?? "Сувенир с печатью"}`,
      `• Формат: ${pricing.variantLabel}`,
      `• Количество: ${quantity} шт.`,
      `• Надпись / комментарий: ${customText || "Без надписи"}`,
      designerAssistFee > 0 ? `• Помощь дизайнера: +${designerAssistFee} ₽` : "",
      `• Получение: ${deliveryMethod}`,
      promoCalc.valid && appliedPromo
        ? `• Промокод ${appliedPromo.code}: −${promoCalc.discountAmount} ₽`
        : "",
      `• Расчёт на сайте: ${payableTotal} ₽`,
      customerName ? `• Имя: ${customerName}` : "",
      customerPhone ? `• Телефон: ${customerPhone}` : "",
    ].filter(Boolean);

    return `${settings.whatsappUrl}?text=${encodeURIComponent(lines.join("\n"))}`;
  };

  const effectiveUnitPrice = wholesaleApplied
    ? Math.round(unitPrice * (1 - settings.discountPercent / 100))
    : unitPrice;

  const handleCopyQuote = async () => {
    if (!selectedService) return;
    const shareUrl = `${window.location.origin}/services/${selectedService.id}`;
    const lines = [
      `Расчёт заказа в «Почта Радости» (Нальчик, ${settings.address})`,
      `• Услуга: ${selectedService.title}`,
      `• Формат: ${pricing.variantLabel}`,
      `• Тираж: ${quantity} шт. (${formatRub(effectiveUnitPrice)}/шт.)`,
      wholesaleApplied
        ? `• Оптовая скидка: −${settings.discountPercent}%`
        : "",
      designerAssistFee > 0
        ? `• Помощь дизайнера: +${formatRub(designerAssistFee)}`
        : "",
      promoCalc.valid && appliedPromo
        ? `• Промокод ${appliedPromo.code}: −${formatRub(promoCalc.discountAmount)}`
        : "",
      `• Итого: ${formatRub(payableTotal)}`,
      `• Режим работы: ${settings.hours}`,
      `• Ссылка: ${shareUrl}`,
    ].filter(Boolean);
    const summaryText = lines.join("\n");
    try {
      await navigator.clipboard.writeText(summaryText);
      setQuoteCopied(true);
      window.setTimeout(() => setQuoteCopied(false), 2500);
    } catch {
      window.prompt("Скопируйте расчёт для отправки в чат:", summaryText);
    }
  };

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedService) return;

    setErrorMessage(null);
    setSubmitting(true);

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = `calc-${crypto.randomUUID()}`;
    }

    if (IS_STATIC_EXPORT) {
      const demoId = generateStaticOrderId();
      const orderPreview: OrderLead = {
        id: demoId,
        createdAt: new Date().toISOString(),
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        serviceId: selectedService.id,
        serviceTitle: selectedService.title,
        variantId: resolvedVariantId,
        variantLabel: pricing.variantLabel,
        quantity,
        customText:
          formatMockupOrderNote(customText, customization) ??
          "Без дополнительной надписи",
        deliveryMethod,
        estimatedTotal: payableTotal,
        promoCode: promoCalc.valid ? appliedPromo?.code : undefined,
        promoDiscount: promoCalc.valid ? promoCalc.discountAmount : undefined,
        status: "new",
        customPhotoName: customization.photoName,
        customPhotoDataUrl: customization.photoDataUrl,
      };
      saveRecentOrder({
        id: orderPreview.id,
        createdAt: orderPreview.createdAt,
        estimatedTotal: orderPreview.estimatedTotal,
        serviceTitle: orderPreview.serviceTitle,
        phoneLast4: customerPhone,
      });
      idempotencyKeyRef.current = null;
      setCreatedOrder(orderPreview);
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
          serviceId: selectedService.id,
          variantMode: effectiveVariantMode,
          variantId: resolvedVariantId,
          variantLabel: pricing.variantLabel,
          quantity,
          designerAssist: designerAssistMode,
          customText:
            formatMockupOrderNote(customText, customization) ??
            "Без дополнительной надписи",
          customPhotoName: customization.photoName,
          customPhotoDataUrl: customization.photoDataUrl,
          originalPhotoId: customization.originalPhotoId,
          promoCode: promoCalc.valid ? appliedPromo?.code : undefined,
          deliveryMethod,
          consent,
          website_hp: websiteHp,
        }),
      });

      const payload = (await response.json()) as {
        ok?: boolean;
        order?: OrderLead;
        error?: string;
      };

      if (!response.ok || !payload.order) {
        setErrorMessage(
          payload.error || "Проверьте заполнение полей и попробуйте снова."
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
      setCreatedOrder(payload.order);
      onOrderCreated?.(payload.order);
    } catch {
      setErrorMessage(
        "Сетевая ошибка при отправке. Напишите нам напрямую в WhatsApp или Telegram."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (!selectedService) return null;

  return (
    <section
      id="calculator"
      className="border-b border-[#E7E0D6] bg-[#FAF7F2] py-12 sm:py-16"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-8 max-w-2xl space-y-2">
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
            {sectionConfig?.title || "Рассчитайте стоимость и примерьте надпись"}
          </h2>
          <p className="text-sm sm:text-base text-[#475569]">
            {sectionConfig?.subtitle ||
              "Выберите основу, введите текст пожелания и отправьте заявку в студию. Заказ сразу появится в нашей системе."}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-3xl border border-[#E7E0D6] bg-white p-5 shadow-sm">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#E11D48]">
                  <Eye className="h-4 w-4" />
                  <span>Предпросмотр макета</span>
                </span>
                <span className="rounded-full bg-[#FAF7F2] px-3 py-1 text-xs font-bold text-[#0F172A] border border-[#E7E0D6]">
                  {selectedService.turnaround}
                </span>
              </div>

              <ServiceMockupViewer
                mockupType={selectedService.mockupType}
                customText={customText}
                serviceLabel={selectedService.shortLabel}
                customization={customization}
                onChangeCustomization={setCustomization}
                surfaceClassName="flex min-h-[260px] flex-col items-center justify-center rounded-2xl bg-[#FAF7F2] p-3"
              />

              <div className="mt-3">
                <MockupCustomizerPanel
                  value={customization}
                  onChange={setCustomization}
                  disabled={submitting}
                  customText={customText}
                  serviceLabel={selectedService.shortLabel}
                  showTextileZone={showTextileZone}
                  showApparelSize={Boolean(
                    selectedService &&
                      ["tshirt", "tshirt-text"].includes(
                        selectedService.mockupType
                      )
                  )}
                  onApplyCaption={setCustomText}
                />
              </div>

              <div className="mt-4 space-y-2 rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold text-[#475569]">
                    Цена за 1 шт.:
                  </span>
                  <div className="flex items-baseline gap-2 whitespace-nowrap">
                    {wholesaleApplied && (
                      <span className="font-mono-num text-xs font-semibold text-[#64748B] line-through">
                        {formatRub(unitPrice)}
                      </span>
                    )}
                    <span className="font-mono-num text-base font-extrabold text-[#0F172A]">
                      {formatRub(effectiveUnitPrice)}
                    </span>
                  </div>
                </div>
                {designerAssistMode !== "none" && (
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-xs font-semibold text-[#475569]">
                      Помощь дизайнера:
                    </span>
                    <span className="whitespace-nowrap font-mono-num text-xs font-bold text-[#0F766E]">
                      {designerAssistFee > 0
                        ? `+${formatRub(designerAssistFee)}`
                        : "0 ₽ (бесплатно)"}
                    </span>
                  </div>
                )}
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold text-[#475569]">
                    Итого за {quantity} шт.:
                  </span>
                  <div className="flex items-baseline gap-2">
                    {(wholesaleApplied || promoCalc.valid) && (
                      <span className="whitespace-nowrap font-mono-num text-sm font-semibold text-[#64748B] line-through">
                        {formatRub(
                          wholesaleApplied
                            ? baseTotal + designerAssistFee
                            : subtotalWithAssist
                        )}
                      </span>
                    )}
                    <span className="whitespace-nowrap font-mono-num text-2xl font-extrabold text-[#E11D48]">
                      {formatRub(payableTotal)}
                    </span>
                  </div>
                </div>
                {promoCalc.valid && appliedPromo && (
                  <p className="text-xs font-bold text-[#0F766E]">
                    Промокод {appliedPromo.code}: −{formatRub(promoCalc.discountAmount)}
                  </p>
                )}
                {selectedService.wholesaleEligible && (
                  <p className="pt-1 text-xs font-medium text-[#0F766E]">
                    {wholesaleApplied
                      ? `Применена оптовая скидка −${settings.discountPercent}% для тиража от 10 штук!`
                      : `При заказе от 10 штук действует скидка −${settings.discountPercent}%.`}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => void handleCopyQuote()}
                  className={`mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors ${
                    quoteCopied
                      ? "toast-spring-enter border-[#0F766E] bg-emerald-50 text-[#0F766E]"
                      : "border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#0F172A]"
                  }`}
                >
                  {quoteCopied ? (
                    <>
                      <Check className="h-4 w-4 shrink-0" />
                      <span>Расчёт скопирован, можно вставить в чат</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 shrink-0" />
                      <span>Скопировать расчёт для чата</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            {createdOrder ? (
              <div className="rounded-3xl border-2 border-[#0F766E] bg-white p-6 sm:p-8 shadow-lg">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="h-8 w-8 shrink-0 text-[#0F766E]" />
                  <div>
                    <span className="font-mono-num text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                      Заявка принята · {createdOrder.id}
                    </span>
                    <h3 className="mt-1 font-display text-xl sm:text-2xl font-extrabold text-[#0F172A]">
                      Спасибо, {createdOrder.customerName}!
                    </h3>
                    <p className="mt-1 text-sm text-[#475569]">
                      Заказ сохранён в базе студии. Чтобы прикрепить фотографию
                      для печати и согласовать макет за 5 минут, отправьте детали
                      в WhatsApp или Telegram.
                    </p>
                  </div>
                </div>

                <dl className="mt-5 grid grid-cols-1 gap-2 rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-[#475569]">Услуга</dt>
                    <dd className="font-bold text-[#0F172A]">
                      {createdOrder.serviceTitle}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#475569]">Сумма расчёта</dt>
                    <dd className="font-mono-num font-extrabold text-[#E11D48]">
                      {createdOrder.estimatedTotal} ₽ ({createdOrder.quantity} шт.)
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#475569]">Надпись</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {createdOrder.customText}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#475569]">Получение</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {createdOrder.deliveryMethod}
                    </dd>
                  </div>
                </dl>

                {isSafeImageDataUrl(createdOrder.customPhotoDataUrl) && (
                  <div className="mt-3 flex items-center gap-3 rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-3">
                    <div
                      role="img"
                      aria-label={createdOrder.customPhotoName || "Прикреплённый макет"}
                      className="h-12 w-12 shrink-0 rounded-xl border border-[#E7E0D6] bg-white bg-cover bg-center"
                      style={{
                        backgroundImage: `url("${createdOrder.customPhotoDataUrl}")`,
                      }}
                    />
                    <div className="min-w-0 text-xs">
                      <div className="font-bold text-[#0F766E]">
                        Фото-макет прикреплён к заявке
                      </div>
                      <div className="truncate text-[#475569]">
                        {createdOrder.customPhotoName || "photo.jpg"}
                      </div>
                    </div>
                  </div>
                )}

                <div className="mt-6 flex flex-wrap gap-3">
                  <a
                    href={buildWhatsappHref(createdOrder.id)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 py-3 text-sm font-bold text-white hover:bg-[#0D9488]"
                  >
                    <MessageCircle className="h-4 w-4 shrink-0" />
                    <span>Отправить фото в WhatsApp</span>
                  </a>
                  <a
                    href={settings.telegramManagerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#0284C7] px-5 py-3 text-sm font-bold text-white hover:bg-[#0369A1]"
                  >
                    <Send className="h-4 w-4 shrink-0" />
                    <span>Написать в Telegram {settings.telegramManagerHandle}</span>
                  </a>
                </div>

                <div className="mt-4 flex flex-wrap gap-3">
                  <Link
                    href={`/orders?id=${encodeURIComponent(createdOrder.id)}`}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#0F172A] px-4 py-2 text-sm font-bold text-white hover:bg-[#E11D48]"
                  >
                    Отследить статус заказа →
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setCreatedOrder(null);
                      setConsent(false);
                      setCustomization(DEFAULT_MOCKUP_CUSTOMIZATION);
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] px-4 py-2 text-sm font-semibold text-[#0F172A] hover:bg-[#FAF7F2]"
                  >
                    Оформить ещё один подарок
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="rounded-3xl border border-[#E7E0D6] bg-white p-5 sm:p-7 shadow-sm space-y-5"
              >
                <div>
                  <label
                    htmlFor="calc-service"
                    className="mb-1.5 block text-sm font-bold text-[#0F172A]"
                  >
                    1. Выберите услугу или основу
                  </label>
                  <select
                    id="calc-service"
                    value={selectedService.id}
                    onChange={(event) => onSelectServiceId(event.target.value)}
                    className="min-h-[46px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 py-2.5 text-sm font-semibold text-[#0F172A] focus:border-[#E11D48] focus:bg-white focus:outline-none"
                  >
                    {activeServices.map((srv) => (
                      <option key={srv.id} value={srv.id}>
                        {srv.title} ({srv.priceDisplay})
                      </option>
                    ))}
                  </select>
                </div>

                {selectedVariants.length > 0 ? (
                  <div>
                    <span className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                      2. Выберите формат и точную цену
                    </span>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {selectedVariants.map((variant) => {
                        const selected = resolvedVariantId === variant.id;
                        return (
                          <button
                            key={variant.id}
                            type="button"
                            onClick={() => {
                              setVariantIdByService((prev) => ({
                                ...prev,
                                [selectedService.id]: variant.id,
                              }));
                              if (variant.mode) {
                                onChangeVariantMode(variant.mode);
                              }
                            }}
                            aria-pressed={selected}
                            className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-left text-xs sm:text-sm font-bold transition-[border-color,background-color,color] ${
                              selected
                                ? variant.mode === "stock"
                                  ? "border-[#0F172A] bg-[#0F172A] text-white"
                                  : "border-[#E11D48] bg-rose-50/80 text-[#E11D48]"
                                : "border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#E11D48]/50"
                            }`}
                          >
                            <span>{variant.label}</span>
                            <span className="shrink-0 font-mono-num">
                              {variant.price} ₽
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  selectedService.priceStock !== null && (
                    <div>
                      <span className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                        2. Формат заказа
                      </span>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => onChangeVariantMode("order")}
                          className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-left text-sm font-bold transition-[border-color,background-color,color] ${
                            effectiveVariantMode === "order"
                              ? "border-[#E11D48] bg-rose-50/80 text-[#E11D48]"
                              : "border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A]"
                          }`}
                        >
                          На заказ со своим фото ({selectedService.priceOrder} ₽)
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeVariantMode("stock")}
                          className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-left text-sm font-bold transition-[border-color,background-color,color] ${
                            effectiveVariantMode === "stock"
                              ? "border-[#0F172A] bg-[#0F172A] text-white"
                              : "border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A]"
                          }`}
                        >
                          Готовая из наличия ({selectedService.priceStock} ₽)
                        </button>
                      </div>
                    </div>
                  )
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <span className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                      Количество (шт.)
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        aria-label="Уменьшить количество"
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#E11D48]"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={500}
                        value={quantity}
                        onChange={(event) => {
                          const parsed = Number.parseInt(event.target.value, 10);
                          setQuantity(
                            Number.isFinite(parsed)
                              ? Math.max(1, Math.min(500, parsed))
                              : 1
                          );
                        }}
                        aria-label="Количество экземпляров"
                        className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3 text-center font-mono-num text-base font-bold text-[#0F172A]"
                      />
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.min(500, q + 1))}
                        aria-label="Увеличить количество"
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#E11D48]"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-1.5">
                      {(selectedService.wholesaleEligible
                        ? [1, 5, 10, 25]
                        : [1, 2, 5, 10]
                      ).map((tier) => {
                        const isDiscountTier =
                          selectedService.wholesaleEligible && tier >= 10;
                        const active = quantity === tier;
                        return (
                          <button
                            key={tier}
                            type="button"
                            onClick={() => setQuantity(tier)}
                            aria-pressed={active}
                            className={`inline-flex min-h-[44px] items-center justify-center gap-1 whitespace-nowrap rounded-xl border px-2 font-mono-num text-xs font-bold transition-colors ${
                              active
                                ? "border-[#E11D48] bg-rose-50 text-[#E11D48]"
                                : "border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#0F172A]"
                            }`}
                          >
                            {isDiscountTier && <Tag className="h-3 w-3 shrink-0" />}
                            <span>
                              {isDiscountTier
                                ? `${tier} шт. −${settings.discountPercent}%`
                                : `${tier} шт.`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="sm:col-span-7">
                    <label
                      htmlFor="calc-custom-text"
                      className="mb-1.5 block text-sm font-bold text-[#0F172A]"
                    >
                      Надпись или пожелание к принту
                    </label>
                    <input
                      id="calc-custom-text"
                      type="text"
                      maxLength={180}
                      value={customText}
                      onChange={(event) => setCustomText(event.target.value)}
                      placeholder="Например: Любимой маме · 2026"
                      className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm text-[#0F172A] focus:border-[#E11D48] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="calc-delivery"
                    className="mb-1.5 block text-sm font-bold text-[#0F172A]"
                  >
                    Способ получения
                  </label>
                  <select
                    id="calc-delivery"
                    value={deliveryMethod}
                    onChange={(event) => setDeliveryMethod(event.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm font-medium text-[#0F172A] focus:border-[#E11D48] focus:bg-white focus:outline-none"
                  >
                    {DELIVERY_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="calc-name"
                      className="mb-1.5 block text-sm font-bold text-[#0F172A]"
                    >
                      Ваше имя
                    </label>
                    <input
                      id="calc-name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={customerName}
                      onChange={(event) => setCustomerName(event.target.value)}
                      placeholder="Как к вам обращаться"
                      className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3.5 text-sm text-[#0F172A] focus:border-[#E11D48] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="calc-phone"
                      className="mb-1.5 block text-sm font-bold text-[#0F172A]"
                    >
                      Телефон или WhatsApp
                    </label>
                    <input
                      id="calc-phone"
                      type="tel"
                      required
                      maxLength={40}
                      value={customerPhone}
                      onChange={(event) => setCustomerPhone(event.target.value)}
                      placeholder="+7 (928) 000-00-00"
                      className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3.5 text-sm text-[#0F172A] focus:border-[#E11D48] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                      <Sparkles className="h-3.5 w-3.5 text-[#FF6A00]" />
                      <span>Помощь дизайнера студии (от 0 ₽)</span>
                    </span>
                    <span className="text-[11px] font-semibold text-[#64748B]">
                      Согласование макета до печати
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {DESIGNER_ASSIST_OPTIONS.map((opt) => {
                      const activeMode = customization.designerAssist ?? "none";
                      const selected = activeMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setCustomization((prev) => ({
                              ...prev,
                              designerAssist: opt.id,
                            }))
                          }
                          aria-pressed={selected}
                          className={`flex min-h-[48px] flex-col items-start justify-start rounded-xl border p-3 text-left transition-[border-color,background-color] ${
                            selected
                              ? "border-[#E11D48] bg-rose-50/70 text-[#0F172A]"
                              : "border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#0F172A]/40"
                          }`}
                        >
                          <span className="w-full text-xs font-bold leading-snug">
                            {opt.label}
                          </span>
                          <span className="mt-1.5 inline-flex max-w-full rounded-md bg-emerald-50 px-2 py-0.5 font-mono-num text-[11px] font-bold leading-tight text-[#0F766E] whitespace-normal">
                            {opt.tag}
                          </span>
                          <span className="mt-1.5 text-[11px] leading-snug text-[#64748B]">
                            {opt.hint}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-3.5 space-y-2">
                  <label
                    htmlFor="calc-promo"
                    className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A]"
                  >
                    <TicketPercent className="h-3.5 w-3.5 text-[#0F766E]" />
                    <span>Промокод на скидку (если есть)</span>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <input
                      id="calc-promo"
                      type="text"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                      placeholder="Например: POCHTA5"
                      className="min-h-[44px] flex-1 min-w-[160px] rounded-xl border border-[#E7E0D6] bg-white px-3.5 font-mono-num text-sm font-bold uppercase text-[#0F172A] focus:border-[#E11D48] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={promoChecking}
                      onClick={() => void handleApplyPromo()}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#0F172A] px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#0F766E] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                    >
                      {promoChecking ? "..." : "Применить"}
                    </button>
                    {appliedPromo && (
                      <button
                        type="button"
                        onClick={() => {
                          setAppliedPromo(null);
                          setPromoInput("");
                          setPromoFeedback(null);
                        }}
                        aria-label="Сбросить промокод"
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-white text-[#475569] hover:text-[#E11D48]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  {promoFeedback && (
                    <p
                      role="status"
                      className={`text-xs font-bold ${
                        promoFeedback.type === "ok"
                          ? "text-[#0F766E]"
                          : "text-[#E11D48]"
                      }`}
                    >
                      {promoFeedback.text}
                    </p>
                  )}
                </div>

                {/* Honeypot field for automated spam filtering */}
                <div className="sr-only" aria-hidden="true">
                  <label htmlFor="website_hp">Не заполняйте это поле</label>
                  <input
                    id="website_hp"
                    name="website_hp"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={websiteHp}
                    onChange={(event) => setWebsiteHp(event.target.value)}
                  />
                </div>

                <label className="flex min-h-[44px] cursor-pointer items-start gap-2.5 text-xs sm:text-sm text-[#475569]">
                  <input
                    id="calc-consent"
                    type="checkbox"
                    checked={consent}
                    onChange={(event) => setConsent(event.target.checked)}
                    className="mt-0.5 h-5 w-5 shrink-0 rounded border-[#E7E0D6] accent-[#E11D48]"
                  />
                  <span>
                    Я даю{" "}
                    <Link
                      href="/consent"
                      className="font-bold text-[#0F172A] underline underline-offset-2 hover:text-[#E11D48]"
                    >
                      согласие на обработку персональных данных
                    </Link>{" "}
                    в соответствии с 152-ФЗ, ознакомлен(а) с{" "}
                    <Link
                      href="/privacy"
                      className="font-bold text-[#0F172A] underline underline-offset-2 hover:text-[#E11D48]"
                    >
                      Политикой конфиденциальности
                    </Link>{" "}
                    и условиями{" "}
                    <Link
                      href="/offer"
                      className="font-bold text-[#0F172A] underline underline-offset-2 hover:text-[#E11D48]"
                    >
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

                <div className="flex flex-col gap-3 sm:flex-row">
                  <button
                    type="button"
                    onClick={handleAddConfiguredToCart}
                    className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border-2 px-5 py-3 text-sm font-bold transition-colors ${
                      addedToCartNotice
                        ? "border-[#0F766E] bg-[#0F766E] text-white"
                        : "border-[#0F172A] bg-[#FAF7F2] text-[#0F172A] hover:bg-[#0F172A] hover:text-white"
                    }`}
                  >
                    <ShoppingBag className="h-4 w-4 shrink-0" />
                    <span>
                      {addedToCartNotice ? "В корзине!" : "В корзину"}
                    </span>
                  </button>

                  <button
                    type="submit"
                    disabled={submitting || !consent}
                    className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#E11D48] px-5 py-3 text-sm sm:text-base font-bold text-white shadow-sm transition-colors hover:bg-[#BE123C] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none"
                  >
                    <PackageCheck className="h-5 w-5 shrink-0" />
                    <span>
                      {submitting
                        ? "Сохраняем заявку..."
                        : `Оформить заявку (${formatRub(payableTotal)})`}
                    </span>
                  </button>

                  <a
                    href={buildWhatsappHref()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border-2 border-[#0F766E] bg-white px-4 py-3 text-sm font-bold text-[#0F766E] transition-colors hover:bg-[#0F766E] hover:text-white"
                  >
                    <MessageCircle className="h-4 w-4 shrink-0" />
                    <span>WhatsApp</span>
                  </a>
                </div>

                {addedToCartNotice && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs sm:text-sm font-semibold text-emerald-950">
                    <span>Позиция «{selectedService.shortLabel}» добавлена в корзину.</span>
                    <Link
                      href="/cart"
                      className="font-bold text-[#0F766E] underline"
                    >
                      Перейти в корзину →
                    </Link>
                  </div>
                )}

                {!consent && (
                  <p className="text-xs font-medium text-[#475569]">
                    Для отправки заявки отметьте согласие на обработку
                    персональных данных (152-ФЗ).
                  </p>
                )}
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
