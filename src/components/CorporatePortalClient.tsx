"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  GraduationCap,
  MessageCircle,
  PackageCheck,
  Percent,
  Plus,
  Printer,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { generateStaticOrderId, IS_STATIC_EXPORT } from "@/lib/asset-path";
import {
  computeServicePricing,
  DELIVERY_OPTIONS,
  formatRub,
} from "@/lib/catalog";
import {
  downloadCorporateProposalHtml,
  formatProposalDate,
  type CorporateProposalLine,
} from "@/lib/corporate-kp";
import { saveRecentOrder } from "@/lib/recent-orders";
import type { OrderLead, ServiceItem, ShopSettings } from "@/types/cms";

interface CorporatePortalClientProps {
  services: ServiceItem[];
  settings: ShopSettings;
}

const QTY_PRESETS = [10, 20, 30, 50, 100];

/**
 * B2B / school / sports team bulk merch & corporate printing portal (/corporate)
 * with live wholesale pricing, printable quote sheet, and 152-FZ compliant order intake.
 */
export function CorporatePortalClient({
  services,
  settings,
}: CorporatePortalClientProps) {
  const wholesaleServices = useMemo(() => {
    const eligible = services.filter((s) => s.active && s.wholesaleEligible);
    return eligible.length > 0 ? eligible : services.filter((s) => s.active);
  }, [services]);

  const [selectedServiceId, setSelectedServiceId] = useState<string>(
    wholesaleServices[0]?.id ?? ""
  );
  const [variantIdByService, setVariantIdByService] = useState<
    Record<string, string>
  >({});
  const [quantity, setQuantity] = useState<number>(20);
  const [organizationName, setOrganizationName] = useState<string>("");
  const [innOrTaxId, setInnOrTaxId] = useState<string>("");
  const [customerName, setCustomerName] = useState<string>("");
  const [customerPhone, setCustomerPhone] = useState<string>("");
  const [deadlineNote, setDeadlineNote] = useState<string>("");
  const [customText, setCustomText] = useState<string>(
    "Нанесение логотипа / эмблемы команды"
  );
  const [deliveryMethod, setDeliveryMethod] = useState<string>(
    DELIVERY_OPTIONS[0]
  );
  const [consent, setConsent] = useState<boolean>(false);
  const [websiteHp, setWebsiteHp] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<OrderLead | null>(null);
  const [extraLines, setExtraLines] = useState<
    Array<{ id: string; serviceId: string; variantId?: string; quantity: number }>
  >([]);
  const [kpPreviewOpen, setKpPreviewOpen] = useState<boolean>(false);
  const [kpDownloaded, setKpDownloaded] = useState<boolean>(false);
  const [proposalMeta, setProposalMeta] = useState<{
    dateLabel: string;
    codeSuffix: string;
  }>({ dateLabel: "—", codeSuffix: "00000000" });
  const lineCounterRef = useRef<number>(0);
  const idempotencyKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setProposalMeta(formatProposalDate(new Date()));
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    document.body.classList.toggle("printing-corporate-kp", kpPreviewOpen);
    return () => {
      document.body.classList.remove("printing-corporate-kp");
    };
  }, [kpPreviewOpen]);

  useEffect(() => {
    if (!kpPreviewOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setKpPreviewOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [kpPreviewOpen]);

  const selectedService = useMemo(
    () =>
      wholesaleServices.find((item) => item.id === selectedServiceId) ??
      wholesaleServices[0],
    [wholesaleServices, selectedServiceId]
  );

  const activeVariantId = selectedService?.variants
    ? (variantIdByService[selectedService.id] ?? selectedService.variants[0]?.id)
    : undefined;

  useEffect(() => {
    idempotencyKeyRef.current = null;
  }, [selectedServiceId, activeVariantId, quantity, customerPhone, extraLines.length]);

  const pricing = computeServicePricing(
    selectedService ?? {
      priceOrder: 400,
      priceStock: null,
      wholesaleEligible: true,
    },
    "order",
    quantity,
    settings.discountPercent,
    activeVariantId
  );

  const proposalLines = useMemo<CorporateProposalLine[]>(() => {
    const buildLine = (
      id: string,
      srv: ServiceItem | undefined,
      vId: string | undefined,
      qty: number
    ): CorporateProposalLine | null => {
      if (!srv) return null;
      const calc = computeServicePricing(
        srv,
        "order",
        qty,
        settings.discountPercent,
        vId
      );
      const effectiveUnit =
        qty > 0 ? Math.round(calc.finalTotal / qty) : calc.unitPrice;
      return {
        id,
        serviceId: srv.id,
        serviceTitle: srv.title,
        shortLabel: srv.shortLabel,
        variantId: calc.variantId,
        variantMode: calc.effectiveVariantMode,
        variantLabel: calc.variantLabel,
        quantity: qty,
        unitPrice: calc.unitPrice,
        effectiveUnitPrice: effectiveUnit,
        baseTotal: calc.baseTotal,
        finalTotal: calc.finalTotal,
        savings: Math.max(0, calc.baseTotal - calc.finalTotal),
        wholesaleApplied: calc.wholesaleApplied,
      };
    };

    const primary = buildLine("primary", selectedService, activeVariantId, quantity);
    const list: CorporateProposalLine[] = primary ? [primary] : [];
    for (const extra of extraLines) {
      const srv =
        wholesaleServices.find((s) => s.id === extra.serviceId) ??
        services.find((s) => s.id === extra.serviceId);
      const line = buildLine(extra.id, srv, extra.variantId, extra.quantity);
      if (line) list.push(line);
    }
    return list;
  }, [selectedService, activeVariantId, quantity, extraLines, wholesaleServices, services, settings.discountPercent]);

  const grandQuantity = proposalLines.reduce((sum, l) => sum + l.quantity, 0);
  const grandBaseTotal = proposalLines.reduce((sum, l) => sum + l.baseTotal, 0);
  const grandFinalTotal = proposalLines.reduce((sum, l) => sum + l.finalTotal, 0);
  const grandSavings = Math.max(0, grandBaseTotal - grandFinalTotal);
  const proposalNumber = `PR-${proposalMeta.codeSuffix}-${grandQuantity}`;

  function handleAddCurrentLineToProposal() {
    if (!selectedService) return;
    lineCounterRef.current += 1;
    setExtraLines((prev) => [
      ...prev,
      {
        id: `kp-line-${lineCounterRef.current}`,
        serviceId: selectedService.id,
        variantId: activeVariantId,
        quantity,
      },
    ]);
  }

  function handleRemoveExtraLine(id: string) {
    setExtraLines((prev) => prev.filter((item) => item.id !== id));
  }

  function handleDownloadKpHtml() {
    const effectiveMeta =
      proposalMeta.dateLabel === "—"
        ? formatProposalDate(new Date())
        : proposalMeta;
    const effectiveNumber = `PR-${effectiveMeta.codeSuffix}-${grandQuantity}`;
    downloadCorporateProposalHtml({
      settings,
      lines: proposalLines,
      organizationName,
      innOrTaxId,
      customerName,
      customerPhone,
      deadlineNote,
      customText,
      deliveryMethod,
      discountPercent: settings.discountPercent,
      dateLabel: effectiveMeta.dateLabel,
      proposalNumber: effectiveNumber,
    });
    setKpDownloaded(true);
    window.setTimeout(() => setKpDownloaded(false), 2500);
  }

  const whatsappHref = `${settings.whatsappUrl}?text=${encodeURIComponent(
    [
      `Здравствуйте, Почта Радости! Запрос на корпоративный/групповой тираж (КП № ${proposalNumber}):`,
      organizationName ? `• Организация/школа: ${organizationName}` : "",
      innOrTaxId ? `• ИНН/реквизиты: ${innOrTaxId}` : "",
      ...proposalLines.map(
        (l, idx) =>
          `• ${idx + 1}) ${l.shortLabel} (${l.variantLabel}) × ${l.quantity} шт. = ${formatRub(l.finalTotal)}`
      ),
      `• Итого (${grandQuantity} шт.): ${formatRub(grandFinalTotal)}`,
      deadlineNote ? `• Желаемый срок: ${deadlineNote}` : "",
      customText ? `• ТЗ/логотип: ${customText}` : "",
    ]
      .filter(Boolean)
      .join("\n")
  )}`;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedService) return;

    setErrorMessage(null);
    setSubmitting(true);

    const orgPrefix = [
      organizationName.trim() ? `Орг.: ${organizationName.trim()}` : "",
      innOrTaxId.trim() ? `ИНН: ${innOrTaxId.trim()}` : "",
      deadlineNote.trim() ? `Срок: ${deadlineNote.trim()}` : "",
    ]
      .filter(Boolean)
      .join(" · ");

    if (IS_STATIC_EXPORT) {
      const demoId = generateStaticOrderId();
      const orderPreview: OrderLead = {
        id: demoId,
        createdAt: new Date().toISOString(),
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        serviceId: selectedService.id,
        serviceTitle:
          proposalLines.length > 1
            ? `КП ${proposalNumber} (${proposalLines.length} поз.)`
            : selectedService.title,
        variantId: pricing.variantId,
        variantLabel: pricing.variantLabel,
        quantity: grandQuantity,
        customText:
          [customText.trim(), orgPrefix].filter(Boolean).join(" | ") ||
          "Корпоративный тираж",
        deliveryMethod,
        estimatedTotal: grandFinalTotal,
        status: "new",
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
      if (!idempotencyKeyRef.current) {
        idempotencyKeyRef.current = `corp-${crypto.randomUUID()}`;
      }
      const combinedNote =
        [customText.trim(), orgPrefix].filter(Boolean).join(" | ") ||
        "Корпоративный тираж";
      const orderPayload =
        proposalLines.length > 1
          ? {
              customerName,
              customerPhone,
              items: proposalLines.map((line) => ({
                kind: "service" as const,
                itemId: line.serviceId,
                variantMode: line.variantMode,
                variantId: line.variantId,
                variantLabel: line.variantLabel,
                quantity: line.quantity,
                customText: combinedNote,
              })),
              comment: `Опт/B2B запрос КП ${proposalNumber}${orgPrefix ? ` (${orgPrefix})` : ""}`,
              deliveryMethod,
              consent,
              website_hp: websiteHp,
            }
          : {
              customerName,
              customerPhone,
              serviceId: selectedService.id,
              variantMode: pricing.effectiveVariantMode,
              variantId: pricing.variantId,
              variantLabel: pricing.variantLabel,
              quantity,
              customText: combinedNote,
              comment: `Опт/B2B запрос КП ${proposalNumber}${orgPrefix ? ` (${orgPrefix})` : ""}`,
              deliveryMethod,
              consent,
              website_hp: websiteHp,
            };

      const response = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKeyRef.current,
        },
        body: JSON.stringify(orderPayload),
      });

      const payload = (await response.json()) as {
        ok?: boolean;
        order?: OrderLead;
        error?: string;
      };

      if (!response.ok || !payload.order) {
        setErrorMessage(
          payload.error || "Проверьте обязательные поля и согласие 152-ФЗ."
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
    } catch {
      setErrorMessage(
        "Сетевая ошибка при отправке. Отправьте запрос в WhatsApp или Telegram."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="py-8 sm:py-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="no-print">
          <Breadcrumbs items={[{ label: "Корпоративным клиентам и школам" }]} />
        </div>

        <div className="no-print rounded-3xl border border-[#E7E0D6] bg-white p-6 sm:p-8 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-end gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-[#E11D48]">
              <Percent className="h-3.5 w-3.5" />
              <span>Оптовая скидка −{settings.discountPercent}% от 10 штук</span>
            </span>
          </div>

          <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-[#0F172A]">
            Брендированный мерч, кружки и дипломы для компаний, классов и команд
          </h1>

          <p className="max-w-3xl text-sm sm:text-base leading-relaxed text-[#475569]">
            Изготавливаем кружки с логотипом, именные футболки и шопперы,
            металлические дипломы и наборы подарков на выпускные, турниры и
            корпоративы в Нальчике и по КБР. Работаем по карте, QR/СБП или с
            оплатой по расчётному счёту.
          </p>

          <div className="grid grid-cols-1 gap-4 pt-2 md:grid-cols-3">
            <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 space-y-1">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#E11D48]">
                <GraduationCap className="h-4 w-4" />
                <span>Школам и вузам</span>
              </div>
              <p className="text-sm font-bold text-[#0F172A]">
                10–29 шт.: автоматическая скидка −{settings.discountPercent}%
              </p>
              <p className="text-xs text-[#475569]">
                Наборы на выпускной, 1 сентября, день учителя и олимпиады.
              </p>
            </div>

            <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 space-y-1">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                <Sparkles className="h-4 w-4" />
                <span>Спортивным клубам и компаниям</span>
              </div>
              <p className="text-sm font-bold text-[#0F172A]">
                30–49 шт.: приоритетный слот печати и проверка макета
              </p>
              <p className="text-xs text-[#475569]">
                Поможем бесплатно адаптировать логотип, номера игроков и ФИО.
              </p>
            </div>

            <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 space-y-1">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0284C7]">
                <FileSpreadsheet className="h-4 w-4" />
                <span>Крупным заказчикам 50+ шт.</span>
              </div>
              <p className="text-sm font-bold text-[#0F172A]">
                Счёт для юрлиц, закрывающие документы и персональное КП
              </p>
              <p className="text-xs text-[#475569]">
                Отправка партий по Нальчику, КБР и через СДЭК/ПВЗ Ozon.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="no-print lg:col-span-7">
            {createdOrder ? (
              <div className="rounded-3xl border-2 border-[#0F766E] bg-white p-6 sm:p-8 shadow-md space-y-5">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="h-8 w-8 shrink-0 text-[#0F766E]" />
                  <div>
                    <span className="font-mono-num text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                      Корпоративная заявка принята · {createdOrder.id}
                    </span>
                    <h2 className="mt-1 font-display text-2xl font-extrabold text-[#0F172A]">
                      Спасибо, {createdOrder.customerName}!
                    </h2>
                    <p className="mt-1 text-sm text-[#475569]">
                      Запрос передан мастеру студии. Вы можете сразу отправить
                      логотип или список участников в WhatsApp / Telegram или
                      распечатать КП справа.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3">
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#0F766E] px-5 py-3 text-sm font-bold text-white hover:bg-[#0D9488]"
                  >
                    <MessageCircle className="h-4 w-4 shrink-0" />
                    <span>Отправить логотип в WhatsApp</span>
                  </a>
                  <a
                    href={settings.telegramManagerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#0284C7] px-5 py-3 text-sm font-bold text-white hover:bg-[#0369A1]"
                  >
                    <Send className="h-4 w-4 shrink-0" />
                    <span>Написать в {settings.telegramManagerHandle}</span>
                  </a>
                </div>

                <div className="flex flex-wrap gap-3">
                  <Link
                    href={`/orders?id=${encodeURIComponent(createdOrder.id)}`}
                    className="inline-flex min-h-[44px] items-center rounded-xl bg-[#0F172A] px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#E11D48]"
                  >
                    Отследить заявку →
                  </Link>
                  <button
                    type="button"
                    onClick={() => setCreatedOrder(null)}
                    className="inline-flex min-h-[44px] items-center rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-4 py-2 text-xs sm:text-sm font-bold text-[#0F172A]"
                  >
                    Рассчитать ещё один тираж
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="rounded-3xl border border-[#E7E0D6] bg-white p-5 sm:p-8 shadow-sm space-y-5"
              >
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F172A]">
                  1. Параметры оптового тиража
                </h2>

                <div>
                  <label
                    htmlFor="corp-service"
                    className="mb-1.5 block text-sm font-bold text-[#0F172A]"
                  >
                    Изделие для брендирования
                  </label>
                  <select
                    id="corp-service"
                    value={selectedService?.id ?? ""}
                    onChange={(e) => setSelectedServiceId(e.target.value)}
                    className="min-h-[46px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm font-semibold text-[#0F172A] focus:border-[#E11D48] focus:bg-white focus:outline-none"
                  >
                    {wholesaleServices.map((srv) => (
                      <option key={srv.id} value={srv.id}>
                        {srv.title} ({srv.priceDisplay})
                      </option>
                    ))}
                  </select>
                </div>

                {selectedService?.variants &&
                  selectedService.variants.length > 0 && (
                    <div>
                      <span className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                        Вариант исполнения
                      </span>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {selectedService.variants.map((variant) => {
                          const selected = pricing.variantId === variant.id;
                          return (
                            <button
                              key={variant.id}
                              type="button"
                              onClick={() =>
                                setVariantIdByService((prev) => ({
                                  ...prev,
                                  [selectedService.id]: variant.id,
                                }))
                              }
                              aria-pressed={selected}
                              className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-left text-xs sm:text-sm font-bold transition-colors ${
                                selected
                                  ? "border-[#E11D48] bg-rose-50 text-[#E11D48]"
                                  : "border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A]"
                              }`}
                            >
                              <span>{variant.label}</span>
                              <span className="shrink-0 font-mono-num">
                                {formatRub(variant.price)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                <div className="space-y-2">
                  <label
                    htmlFor="corp-qty"
                    className="block text-sm font-bold text-[#0F172A]"
                  >
                    Тираж (штук): от 10 шт. скидка −{settings.discountPercent}%
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    {QTY_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setQuantity(preset)}
                        className={`min-h-[44px] rounded-xl border px-3.5 text-xs sm:text-sm font-bold transition-colors ${
                          quantity === preset
                            ? "border-[#0F172A] bg-[#0F172A] text-white"
                            : "border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#0F172A]"
                        }`}
                      >
                        {preset} шт.
                      </button>
                    ))}
                    <input
                      id="corp-qty"
                      type="number"
                      min={1}
                      max={500}
                      value={quantity}
                      onChange={(e) => {
                        const val = Number.parseInt(e.target.value, 10);
                        setQuantity(
                          Number.isFinite(val)
                            ? Math.max(1, Math.min(500, val))
                            : 10
                        );
                      }}
                      aria-label="Своё количество"
                      className="min-h-[44px] w-24 rounded-xl border border-[#E7E0D6] bg-white px-3 text-center font-mono-num text-sm font-extrabold text-[#0F172A]"
                    />
                    <button
                      type="button"
                      onClick={handleAddCurrentLineToProposal}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E11D48] bg-rose-50 px-3.5 text-xs sm:text-sm font-bold text-[#E11D48] hover:bg-[#E11D48] hover:text-white"
                    >
                      <Plus className="h-4 w-4 shrink-0" />
                      <span>Добавить позицию в КП</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="corp-org"
                      className="mb-1.5 block text-sm font-bold text-[#0F172A]"
                    >
                      Компания / школа / команда
                    </label>
                    <input
                      id="corp-org"
                      type="text"
                      maxLength={100}
                      value={organizationName}
                      onChange={(e) => setOrganizationName(e.target.value)}
                      placeholder="Например: Гимназия №14 или ООО «Эльбрус»"
                      className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="corp-inn"
                      className="mb-1.5 block text-sm font-bold text-[#0F172A]"
                    >
                      ИНН или дата мероприятия
                    </label>
                    <input
                      id="corp-inn"
                      type="text"
                      maxLength={80}
                      value={innOrTaxId}
                      onChange={(e) => setInnOrTaxId(e.target.value)}
                      placeholder="Если нужен счёт, или дата турнира"
                      className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm text-[#0F172A]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="corp-task"
                      className="mb-1.5 block text-sm font-bold text-[#0F172A]"
                    >
                      Что напечатать (логотип, ФИО, цвет)
                    </label>
                    <input
                      id="corp-task"
                      type="text"
                      maxLength={140}
                      value={customText}
                      onChange={(e) => setCustomText(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="corp-deadline"
                      className="mb-1.5 block text-sm font-bold text-[#0F172A]"
                    >
                      Желаемая дата готовности
                    </label>
                    <input
                      id="corp-deadline"
                      type="text"
                      maxLength={60}
                      value={deadlineNote}
                      onChange={(e) => setDeadlineNote(e.target.value)}
                      placeholder="Например: к пятнице, 18:00"
                      className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm text-[#0F172A]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="corp-name"
                      className="mb-1.5 block text-sm font-bold text-[#0F172A]"
                    >
                      Контактное лицо *
                    </label>
                    <input
                      id="corp-name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Ваше имя"
                      className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3.5 text-sm text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="corp-phone"
                      className="mb-1.5 block text-sm font-bold text-[#0F172A]"
                    >
                      Телефон или WhatsApp *
                    </label>
                    <input
                      id="corp-phone"
                      type="tel"
                      required
                      maxLength={40}
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="+7 (928) 000-00-00"
                      className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3.5 text-sm text-[#0F172A]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="corp-delivery"
                    className="mb-1.5 block text-sm font-bold text-[#0F172A]"
                  >
                    Получение партии
                  </label>
                  <select
                    id="corp-delivery"
                    value={deliveryMethod}
                    onChange={(e) => setDeliveryMethod(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm font-semibold text-[#0F172A]"
                  >
                    {DELIVERY_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sr-only" aria-hidden="true">
                  <label htmlFor="corp_website_hp">Не заполнять</label>
                  <input
                    id="corp_website_hp"
                    name="website_hp"
                    type="text"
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
                    className="mt-0.5 h-5 w-5 shrink-0 accent-[#E11D48]"
                  />
                  <span>
                    Я даю{" "}
                    <Link
                      href="/consent"
                      className="font-bold text-[#E11D48] underline"
                    >
                      согласие на обработку персональных данных
                    </Link>{" "}
                    (152-ФЗ) и подтверждаю ознакомление с{" "}
                    <Link
                      href="/privacy"
                      className="font-bold text-[#E11D48] underline"
                    >
                      Политикой конфиденциальности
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
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#E11D48] px-6 py-3 text-base font-bold text-white shadow-sm hover:bg-[#BE123C] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none"
                >
                  <PackageCheck className="h-5 w-5 shrink-0" />
                  <span>
                    {submitting
                      ? "Отправляем расчёт..."
                      : `Отправить заявку на тираж (${formatRub(grandFinalTotal)})`}
                  </span>
                </button>
              </form>
            )}
          </div>

          <aside className="lg:col-span-5">
            <div className="sticky top-24 rounded-3xl border border-[#E7E0D6] bg-white p-6 shadow-sm space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-dashed border-[#E7E0D6] pb-4">
                <div>
                  <span className="font-mono-num text-xs font-bold text-[#E11D48]">
                    КП № {proposalNumber} от {proposalMeta.dateLabel}
                  </span>
                  <h2 className="mt-1 font-display text-lg font-extrabold text-[#0F172A]">
                    Студия «{settings.shopName}»
                  </h2>
                  <p className="text-xs text-[#475569]">
                    {settings.legalForm} {settings.legalName} ·{" "}
                    {settings.phoneDisplay}
                  </p>
                </div>
              </div>

              {(organizationName.trim() || innOrTaxId.trim()) && (
                <dl className="space-y-1.5 text-xs">
                  {organizationName.trim() && (
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#475569]">Заказчик:</dt>
                      <dd className="text-right font-bold text-[#0F172A] break-words">
                        {organizationName.trim()}
                      </dd>
                    </div>
                  )}
                  {innOrTaxId.trim() && (
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#475569]">ИНН / повод:</dt>
                      <dd className="text-right font-semibold text-[#0F172A]">
                        {innOrTaxId.trim()}
                      </dd>
                    </div>
                  )}
                </dl>
              )}

              <div className="space-y-2">
                <div className="text-xs font-bold text-[#475569]">
                  Спецификация ({proposalLines.length} поз., {grandQuantity} шт.)
                </div>
                <ul className="space-y-2">
                  {proposalLines.map((line, idx) => (
                    <li
                      key={line.id}
                      data-kp-line="true"
                      className="flex items-start justify-between gap-2 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] p-3 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-bold text-[#0F172A] break-words">
                          {idx + 1}. {line.shortLabel}
                        </div>
                        <div className="text-[#475569]">
                          {line.variantLabel} · {line.quantity} шт. ×{" "}
                          {formatRub(line.effectiveUnitPrice)}
                          {line.wholesaleApplied ? ` (−${settings.discountPercent}%)` : ""}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="whitespace-nowrap font-mono-num font-extrabold text-[#0F172A]">
                          {formatRub(line.finalTotal)}
                        </span>
                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveExtraLine(line.id)}
                            aria-label={`Удалить позицию ${line.shortLabel}`}
                            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-white text-[#475569] hover:border-[#E11D48] hover:text-[#E11D48]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 space-y-1.5">
                {grandSavings > 0 && (
                  <div className="flex items-baseline justify-between text-xs font-bold text-[#0F766E]">
                    <span>Оптовая экономия (−{settings.discountPercent}%):</span>
                    <span className="whitespace-nowrap font-mono-num">
                      −{formatRub(grandSavings)}
                    </span>
                  </div>
                )}
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-bold text-[#0F172A]">
                    Итого к оплате:
                  </span>
                  <span className="whitespace-nowrap font-mono-num text-2xl font-extrabold text-[#E11D48]">
                    {formatRub(grandFinalTotal)}
                  </span>
                </div>
                <p className="text-[11px] text-[#475569]">
                  {settings.address} · {settings.hours} · НДС не облагается
                </p>
              </div>

              <div className="no-print grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setKpPreviewOpen(true)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 text-xs font-bold text-white hover:bg-[#E11D48]"
                >
                  <Printer className="h-4 w-4 shrink-0" />
                  <span>Печать / PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadKpHtml}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition-colors ${
                    kpDownloaded
                      ? "toast-spring-enter border-[#0F766E] bg-emerald-50 text-[#0F766E]"
                      : "border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#0F172A]"
                  }`}
                >
                  {kpDownloaded ? (
                    <>
                      <Check className="h-4 w-4 shrink-0" />
                      <span>Скачано!</span>
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4 shrink-0" />
                      <span>Скачать КП (.html)</span>
                    </>
                  )}
                </button>
              </div>

              <div className="no-print space-y-2 border-t border-dashed border-[#E7E0D6] pt-4 text-xs text-[#475569]">
                <p>
                  Нужна персональная подборка подарочных боксов или макет с
                  логотипом до оплаты? Напишите нашему мастеру напрямую:
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-3 font-bold text-white hover:bg-[#0D9488]"
                  >
                    <MessageCircle className="h-4 w-4 shrink-0" />
                    <span>WhatsApp</span>
                  </a>
                  <a
                    href={settings.telegramManagerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#0284C7] px-3 font-bold text-white hover:bg-[#0369A1]"
                  >
                    <Send className="h-4 w-4 shrink-0" />
                    <span>Telegram</span>
                  </a>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>

      {kpPreviewOpen && (
        <div
          id="corporate-kp-portal"
          role="dialog"
          aria-modal="true"
          aria-label={`Коммерческое предложение ${proposalNumber}`}
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            className="no-print fixed inset-0 bg-[#0F172A]/65 backdrop-blur-xs"
            onClick={() => setKpPreviewOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 max-h-[92dvh] w-full max-w-3xl overflow-y-auto rounded-3xl border-2 border-[#0F172A] bg-white shadow-2xl">
            <div className="postal-airmail-border h-2.5 w-full" aria-hidden="true" />
            <div className="p-6 sm:p-8 space-y-5">
              <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E0D6] pb-3">
                <span className="font-mono-num text-xs font-bold text-[#E11D48]">
                  Предпросмотр A4 · КП № {proposalNumber}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadKpHtml}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-xs font-bold text-[#0F172A] hover:border-[#0F172A]"
                  >
                    <Download className="h-4 w-4 shrink-0" />
                    <span>Скачать .html</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 text-xs font-bold text-white hover:bg-[#E11D48]"
                  >
                    <Printer className="h-4 w-4 shrink-0" />
                    <span>Распечатать / Сохранить PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setKpPreviewOpen(false)}
                    aria-label="Закрыть предпросмотр КП"
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#E11D48]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-dashed border-[#E7E0D6] pb-4">
                <div className="space-y-0.5 text-xs text-[#475569]">
                  <p className="font-display text-xl font-extrabold text-[#0F172A]">
                    ПОЧТА <span className="text-[#E11D48]">Радости</span>
                  </p>
                  <p>{settings.legalForm} {settings.legalName}</p>
                  <p>ИНН: {settings.inn} · ОГРНИП/ОГРН: {settings.ogrn}</p>
                  <p>{settings.address} · {settings.hours}</p>
                  <p>Тел.: {settings.phoneDisplay} · {settings.email}</p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="font-display text-base font-extrabold text-[#E11D48]">
                    КП № {proposalNumber}
                  </p>
                  <p className="text-xs text-[#475569]">от {proposalMeta.dateLabel}</p>
                  <p className="text-xs text-[#475569]">Действует 14 дней</p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-1.5 rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 text-xs text-[#0F172A]">
                {organizationName.trim() && (
                  <p>
                    <span className="text-[#475569]">Заказчик: </span>
                    <strong>{organizationName.trim()}</strong>
                  </p>
                )}
                {innOrTaxId.trim() && (
                  <p>
                    <span className="text-[#475569]">ИНН / событие: </span>
                    {innOrTaxId.trim()}
                  </p>
                )}
                {(customerName.trim() || customerPhone.trim()) && (
                  <p>
                    <span className="text-[#475569]">Контакт: </span>
                    {[customerName.trim(), customerPhone.trim()].filter(Boolean).join(", ")}
                  </p>
                )}
                {deadlineNote.trim() && (
                  <p>
                    <span className="text-[#475569]">Желаемый срок: </span>
                    {deadlineNote.trim()}
                  </p>
                )}
                <p>
                  <span className="text-[#475569]">Получение: </span>
                  {deliveryMethod}
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E7E0D6] bg-[#FAF7F2] text-[#475569]">
                      <th className="p-2">#</th>
                      <th className="p-2">Позиция и формат</th>
                      <th className="p-2 text-right">Тираж</th>
                      <th className="p-2 text-right">Цена / шт.</th>
                      <th className="p-2 text-right">Сумма</th>
                    </tr>
                  </thead>
                  <tbody>
                    {proposalLines.map((line, idx) => (
                      <tr key={`modal-${line.id}`} className="border-b border-[#E7E0D6]">
                        <td className="p-2 font-mono-num">{idx + 1}</td>
                        <td className="p-2">
                          <div className="font-bold text-[#0F172A]">{line.serviceTitle}</div>
                          <div className="text-[#475569]">{line.variantLabel}</div>
                        </td>
                        <td className="p-2 text-right whitespace-nowrap font-mono-num">
                          {line.quantity} шт.
                        </td>
                        <td className="p-2 text-right whitespace-nowrap font-mono-num">
                          {formatRub(line.effectiveUnitPrice)}
                        </td>
                        <td className="p-2 text-right whitespace-nowrap font-mono-num font-bold text-[#0F172A]">
                          {formatRub(line.finalTotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="ml-auto max-w-xs space-y-1.5 rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#475569]">Всего изделий:</span>
                  <strong>{grandQuantity} шт.</strong>
                </div>
                {grandSavings > 0 && (
                  <div className="flex justify-between font-bold text-[#0F766E]">
                    <span>Экономия (−{settings.discountPercent}%):</span>
                    <span className="font-mono-num">−{formatRub(grandSavings)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-dashed border-[#CBD5E1] pt-2 text-base font-extrabold text-[#E11D48]">
                  <span>Итого:</span>
                  <span className="whitespace-nowrap font-mono-num">
                    {formatRub(grandFinalTotal)}
                  </span>
                </div>
                <p className="text-[11px] text-[#475569]">
                  НДС не облагается. Оплата картой, СБП или по счёту.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
