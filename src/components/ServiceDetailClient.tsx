"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Clock,
  Copy,
  Heart,
  Info,
  MessageCircle,
  Minus,
  Percent,
  Plus,
  Share2,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
  Truck,
} from "lucide-react";
import { SafeImage } from "@/components/BrandLogo";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { useCart } from "@/components/CartProvider";
import { ItemEngagementSection } from "@/components/ItemEngagementSection";
import { MockupCustomizerPanel } from "@/components/MockupCustomizerPanel";
import { PhotoBatchUploader } from "@/components/PhotoBatchUploader";
import { ProductCard } from "@/components/ProductCard";
import { RecentlyViewedStrip } from "@/components/RecentlyViewedStrip";
import { ServiceMockupViewer } from "@/components/ServiceMockupViewer";
import { ServiceCard } from "@/components/ServiceCard";
import { SlidingTabs } from "@/components/SlidingTabs";
import { trackStoreEvent } from "@/lib/analytics";
import {
  computeServicePricing,
  formatRub,
  getServiceCategoryLabel,
} from "@/lib/catalog";
import { computeNalchikDeliveryEta } from "@/lib/delivery-eta";
import {
  computeDesignerAssistFee,
  DEFAULT_MOCKUP_CUSTOMIZATION,
  DESIGNER_ASSIST_OPTIONS,
  formatMockupOrderNote,
  type MockupCustomization,
} from "@/lib/mockup";
import { recordRecentlyViewed } from "@/lib/recently-viewed";
import type {
  ItemQuestion,
  ItemRatingStats,
  ItemReview,
  ProductItem,
  ServiceItem,
  ShopSettings,
} from "@/types/cms";

interface ServiceDetailClientProps {
  service: ServiceItem;
  relatedServices: ServiceItem[];
  complementaryProducts?: ProductItem[];
  initialEngagement?: {
    ratingStats: ItemRatingStats;
    reviews: ItemReview[];
    questions: ItemQuestion[];
  };
  settings: ShopSettings;
}

const EMPTY_SERVICE_STATS: ItemRatingStats = {
  average: 0,
  count: 0,
  distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
};

const SERVICE_GUIDES: Record<
  ServiceItem["category"],
  { title: string; points: string[] }
> = {
  mugs: {
    title: "Памятка по макету и уходу за кружкой",
    points: [
      "Оптимальное фото — чёткое, без обрезанных макушек по краям (~20×8.5 см в развёртке).",
      "Сублимация вплавляется в глазурь: не трескается, не тускнеет, подходит для микроволновки и ручной/деликатной мойки.",
      "Срок печати на точке в ТРК «Галерея» — от 30 минут, или отправка через ПВЗ Ozon.",
    ],
  },
  textile: {
    title: "Памятка по печати и стирке текстиля",
    points: [
      "Для логотипа или фото присылайте PNG/JPG — мастер бесплатно поправит границы и кадрирование перед переносом.",
      "Первая стирка через 24 часа: выверните изделие наизнанку, режим 30 °C без отбеливателя, глажка с изнанки.",
      "Для команд и школ: от 10 штук действует оптовая скидка −20% автоматически в расчёте.",
    ],
  },
  frames_diplomas: {
    title: "Рекомендации по фото для рамок и дипломов",
    points: [
      "Металлический диплом А5 печатается на прочной алюминиевой пластине с деревянной подложкой — не выцветает годами.",
      "Для тренд-рамки «Твои глаза» лучше всего подходят крупные портретные фото глаз или пары при дневном свете.",
      "При желании подготовим подарочную коробку с наполнителем на месте.",
    ],
  },
  souvenirs_puzzles: {
    title: "Советы для пазлов, брелоков и обложек",
    points: [
      "Магнитные и картонные пазлы собираются особенно эффектно с ярким контрастным фото без мелкого текста по краям.",
      "На обложках и акриловых брелоках учитывайте отступ ~4 мм от края для ровного реза.",
      "Срочная готовность сувениров — в день обращения или на следующий день.",
    ],
  },
  photo_print: {
    title: "Подготовка фото для печати 10×15 и открыток",
    points: [
      "Прикрепляйте оригинальные фото без сжатия из соцсетей или пересылайте документом в Telegram/WhatsApp.",
      "Подберём глянцевую или сатиновую бумагу, закруглим углы для мини-карточек (K-pop/Polaroid формат).",
      "Маски и крупные тиражи карточек выгоднее брать комплектом от 10 шт. (−20%).",
    ],
  },
};

/**
 * Full service page with live SVG mockup preview, wholesale -20% calculator,
 * specifications table, studio care guide, and add-to-cart action.
 */
export function ServiceDetailClient({
  service,
  relatedServices,
  complementaryProducts = [],
  initialEngagement,
  settings,
}: ServiceDetailClientProps) {
  const { addItem, isFavorite, toggleFavorite, drawerOpen } = useCart();
  const variants = service.variants ?? [];
  const [quoteCopied, setQuoteCopied] = useState(false);
  const [photoMode, setPhotoMode] = useState<"batch" | "single">("batch");
  const [selectedVariantId, setSelectedVariantId] = useState<string | undefined>(
    variants[0]?.id
  );
  const [variantMode, setVariantMode] = useState<"order" | "stock">("order");
  const [quantity, setQuantity] = useState(1);
  const [customText, setCustomText] = useState("С любовью из Нальчика!");
  const [customization, setCustomization] = useState<MockupCustomization>(
    DEFAULT_MOCKUP_CUSTOMIZATION
  );
  const [addedFeedback, setAddedFeedback] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

  async function handleShareItem() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: service.title, url });
        return;
      }
    } catch {
      // Fallback to clipboard copy
    }
    try {
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 2200);
    } catch {
      window.prompt("Скопируйте ссылку на услугу:", url);
    }
  }

  const engagement = initialEngagement ?? {
    ratingStats: EMPTY_SERVICE_STATS,
    reviews: [],
    questions: [],
  };
  const etaInfo = computeNalchikDeliveryEta({
    kind: "service",
    turnaround: service.turnaround,
  });

  useEffect(() => {
    recordRecentlyViewed({
      kind: "service",
      id: service.id,
      title: service.title,
      shortLabel: service.shortLabel,
      priceDisplay: service.priceDisplay,
      imageUrl: service.imageUrl,
      href: `/services/${service.id}`,
    });
    trackStoreEvent({
      eventType: "view_item",
      itemKind: "service",
      itemId: service.id,
      itemTitle: service.shortLabel,
      valueRub: service.priceOrder,
    });
  }, [service.id, service.title, service.shortLabel, service.priceDisplay, service.imageUrl, service.priceOrder]);

  const pricing = computeServicePricing(
    service,
    variantMode,
    quantity,
    settings.discountPercent,
    selectedVariantId
  );
  const categoryLabel = getServiceCategoryLabel(service.category);
  const favorited = isFavorite("service", service.id);
  const careGuide = SERVICE_GUIDES[service.category];
  const showTextileZone = [
    "tshirt",
    "tshirt-text",
    "shopper",
    "pillow",
  ].includes(service.mockupType);
  const showApparelSize = ["tshirt", "tshirt-text"].includes(
    service.mockupType
  );
  const designerAssistMode = customization.designerAssist ?? "none";
  const designerAssistFee = computeDesignerAssistFee(
    designerAssistMode,
    pricing.finalTotal
  );
  const totalWithAssist = pricing.finalTotal + designerAssistFee;
  const effectiveUnitPrice = pricing.wholesaleApplied
    ? Math.round(pricing.unitPrice * (1 - settings.discountPercent / 100))
    : pricing.unitPrice;

  const handleCopyQuote = async () => {
    const shareUrl = `${window.location.origin}/services/${service.id}`;
    const lines = [
      `Расчёт заказа в «Почта Радости» (Нальчик, ${settings.address})`,
      `• Услуга: ${service.title}`,
      `• Формат: ${pricing.variantLabel}`,
      `• Тираж: ${quantity} шт. (${formatRub(effectiveUnitPrice)}/шт.)`,
      pricing.wholesaleApplied
        ? `• Оптовая скидка: −${settings.discountPercent}%`
        : "",
      designerAssistFee > 0
        ? `• Помощь дизайнера: +${formatRub(designerAssistFee)}`
        : "",
      `• Итого: ${formatRub(totalWithAssist)}`,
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

  const handleAddToCart = () => {
    addItem({
      kind: "service",
      itemId: service.id,
      title: service.title,
      shortLabel: service.shortLabel,
      imageUrl: service.imageUrl,
      priceDisplay: `${pricing.unitPrice} ₽ (${pricing.variantLabel.toLowerCase()})`,
      unitPrice: pricing.unitPrice,
      priceIsEstimate: false,
      variantMode: pricing.effectiveVariantMode,
      variantId: pricing.variantId,
      variantLabel: pricing.variantLabel,
      quantity,
      wholesaleEligible: service.wholesaleEligible,
      designerAssist: designerAssistMode,
      customText: formatMockupOrderNote(customText, customization),
      customPhotoName: customization.photoName,
      customPhotoDataUrl: customization.photoDataUrl,
      originalPhotoId: customization.originalPhotoId,
      href: `/services/${service.id}`,
    });
    setAddedFeedback(true);
    window.setTimeout(() => setAddedFeedback(false), 3500);
  };

  const whatsappHref = `${settings.whatsappUrl}?text=${encodeURIComponent(
    [
      `Здравствуйте, Почта Радости! Интересует услуга: ${service.title}`,
      `Формат: ${pricing.variantLabel}`,
      `Количество: ${quantity} шт.`,
      `Надпись/пожелание: ${formatMockupOrderNote(customText, customization) || "Без надписи"}`,
      designerAssistFee > 0 ? `Помощь дизайнера: +${designerAssistFee} ₽` : "",
      `Ориентировочно: ${formatRub(totalWithAssist)}`,
    ]
      .filter(Boolean)
      .join("\n")
  )}`;

  return (
    <section className="py-8 pb-24 sm:py-12 lg:pb-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Breadcrumbs
          items={[
            { label: "Услуги печати", href: "/services" },
            { label: service.shortLabel },
          ]}
        />

        {service.category === "photo_print" && (
          <div className="mb-6 rounded-3xl border border-[#E7E0D6] bg-white p-5 sm:p-8 shadow-sm space-y-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-1">
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F172A]">
                  Пакетная печать фото 10×15, 15×21 и K-pop карточек
                </h2>
                <p className="text-xs sm:text-sm text-[#475569]">
                  Загрузите до 20 снимков сразу, проверьте пропорции и отправьте весь тираж в корзину одним кликом.
                </p>
              </div>
              <SlidingTabs<"batch" | "single">
                ariaLabel="Режим оформления фотопечати"
                value={photoMode}
                onChange={setPhotoMode}
                options={[
                  { id: "batch", label: "Пакет фото (10×15 / K-pop)", activeTone: "rose" },
                  { id: "single", label: "Одиночный макет / маски", activeTone: "dark" },
                ]}
              />
            </div>

            {photoMode === "batch" && <PhotoBatchUploader service={service} />}
          </div>
        )}

        <div className="grid grid-cols-1 gap-8 rounded-3xl border border-[#E7E0D6] bg-white p-5 sm:p-8 shadow-sm lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-5">
            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl bg-[#F3EDE2]">
              <SafeImage
                src={service.imageUrl}
                alt={service.title}
                labelFallback={service.shortLabel}
                className="object-cover"
              />
              <div
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent"
                aria-hidden="true"
              />
              <div className="absolute inset-x-3 top-3 flex flex-wrap items-center justify-between gap-2">
                {service.badge && (
                  <span className="rounded-full bg-[#FF6A00] px-3 py-1 text-xs font-bold text-white shadow-sm">
                    {service.badge}
                  </span>
                )}
                {service.wholesaleEligible && (
                  <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-[#0F172A]/90 px-3 py-1 text-xs font-bold text-white">
                    <Percent className="h-3.5 w-3.5 text-[#FF6A00]" />
                    <span>Опт −{settings.discountPercent}%</span>
                  </span>
                )}
              </div>
              <div className="absolute bottom-3 left-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-black/75 px-3 py-1 text-xs font-semibold text-white">
                  <Clock className="h-3.5 w-3.5 text-[#FF6A00]" />
                  <span>{service.turnaround}</span>
                </span>
              </div>
            </div>

            <div className="rounded-2xl bg-[#FAF7F2] p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider text-[#E11D48]">
                <span>Живое превью фото и надписи</span>
                <span className="text-[#475569]">{service.shortLabel}</span>
              </div>
              <ServiceMockupViewer
                mockupType={service.mockupType}
                customText={customText}
                serviceLabel={service.shortLabel}
                customization={customization}
                onChangeCustomization={setCustomization}
                surfaceClassName="flex min-h-[220px] flex-col items-center justify-center rounded-xl bg-white p-2"
              />
              <div className="mt-3">
                <MockupCustomizerPanel
                  value={customization}
                  onChange={setCustomization}
                  customText={customText}
                  serviceLabel={service.shortLabel}
                  showTextileZone={showTextileZone}
                  showApparelSize={showApparelSize}
                  onApplyCaption={setCustomText}
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col space-y-5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#E11D48]">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{categoryLabel}</span>
                </span>
                {engagement.ratingStats.count > 0 && (
                  <a
                    href="#engagement-section"
                    className="inline-flex items-center gap-1 rounded-full border border-[#E7E0D6] bg-[#FAF7F2] px-3 py-1 text-xs font-bold text-[#0F172A] hover:border-[#FF6A00]"
                  >
                    <Star className="h-3.5 w-3.5 fill-[#FF6A00] text-[#FF6A00]" />
                    <span className="font-mono-num">
                      {engagement.ratingStats.average.toFixed(1)}
                    </span>
                    <span className="text-[#475569]">
                      ({engagement.ratingStats.count})
                    </span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => void handleShareItem()}
                  aria-label="Поделиться ссылкой на услугу"
                  className="ml-auto inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#F5F0E8] px-3 text-xs font-bold text-[#0F172A] transition-colors hover:bg-[#EAE2D6]"
                >
                  {linkCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
                      <span className="text-[#0F766E]">Скопировано</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="h-3.5 w-3.5 shrink-0" />
                      <span>Поделиться</span>
                    </>
                  )}
                </button>
              </div>
              <h1 className="mt-3 font-display text-2xl sm:text-3xl font-extrabold leading-tight text-[#0F172A]">
                {service.title}
              </h1>
              <div className="mt-2 font-mono-num text-base sm:text-lg font-extrabold text-[#E11D48]">
                {service.priceDisplay}
              </div>
            </div>

            <p className="text-sm sm:text-base leading-relaxed text-[#475569]">
              {service.description}
            </p>

            {service.specs.length > 0 && (
              <dl className="grid grid-cols-1 gap-3 border-y border-[#E7E0D6]/80 py-4 text-xs sm:text-sm sm:grid-cols-2">
                {service.specs.map((spec) => (
                  <div key={`${service.id}-${spec.label}`}>
                    <dt className="text-xs font-medium text-[#475569]">
                      {spec.label}
                    </dt>
                    <dd className="font-bold text-[#0F172A]">{spec.value}</dd>
                  </div>
                ))}
              </dl>
            )}

            {variants.length > 0 ? (
              <div>
                <span className="mb-1.5 block text-xs sm:text-sm font-bold text-[#0F172A]">
                  Выберите формат и точную цену
                </span>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {variants.map((variant) => {
                    const selected = pricing.variantId === variant.id;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        onClick={() => {
                          setSelectedVariantId(variant.id);
                          if (variant.mode) setVariantMode(variant.mode);
                        }}
                        aria-pressed={selected}
                        className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-left text-xs sm:text-sm font-bold transition-colors ${
                          selected
                            ? variant.mode === "stock"
                              ? "border-[#0F172A] bg-[#0F172A] text-white"
                              : "border-[#E11D48] bg-rose-50 text-[#E11D48]"
                            : "border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#E11D48]/50"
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
            ) : (
              service.priceStock !== null && (
                <div>
                  <span className="mb-1.5 block text-xs sm:text-sm font-bold text-[#0F172A]">
                    Выберите формат
                  </span>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setVariantMode("order")}
                      className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-left text-xs sm:text-sm font-bold transition-colors ${
                        pricing.effectiveVariantMode === "order"
                          ? "border-[#E11D48] bg-rose-50 text-[#E11D48]"
                          : "border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A]"
                      }`}
                    >
                      На заказ с вашим фото ({service.priceOrder} ₽)
                    </button>
                    <button
                      type="button"
                      onClick={() => setVariantMode("stock")}
                      className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-left text-xs sm:text-sm font-bold transition-colors ${
                        pricing.effectiveVariantMode === "stock"
                          ? "border-[#0F172A] bg-[#0F172A] text-white"
                          : "border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A]"
                      }`}
                    >
                      Готовая из наличия ({service.priceStock} ₽)
                    </button>
                  </div>
                </div>
              )
            )}

            <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <span className="mb-1.5 block text-xs sm:text-sm font-bold text-[#0F172A]">
                  Тираж (шт.)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Уменьшить количество"
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#E11D48]"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={quantity}
                    onChange={(event) => {
                      const val = Number.parseInt(event.target.value, 10);
                      setQuantity(
                        Number.isFinite(val)
                          ? Math.max(1, Math.min(500, val))
                          : 1
                      );
                    }}
                    aria-label="Количество штук"
                    className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-2 text-center font-mono-num text-base font-bold text-[#0F172A]"
                  />
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(500, q + 1))}
                    aria-label="Увеличить количество"
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#E11D48]"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  {(service.wholesaleEligible
                    ? [1, 5, 10, 25]
                    : [1, 2, 5, 10]
                  ).map((tier) => {
                    const isDiscountTier =
                      service.wholesaleEligible && tier >= 10;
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
                  htmlFor="service-detail-text"
                  className="mb-1.5 block text-xs sm:text-sm font-bold text-[#0F172A]"
                >
                  Текст на изделие / комментарий к фото
                </label>
                <input
                  id="service-detail-text"
                  type="text"
                  maxLength={180}
                  value={customText}
                  onChange={(e) => setCustomText(e.target.value)}
                  placeholder="Введите надпись или идею для макета"
                  className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3.5 text-sm text-[#0F172A] focus:border-[#E11D48] focus:outline-none"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                  <Sparkles className="h-3.5 w-3.5 text-[#FF6A00]" />
                  <span>Помощь дизайнера студии (от 0 ₽)</span>
                </span>
                <span className="text-[11px] font-medium text-[#64748B]">
                  Согласование макета до печати
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {DESIGNER_ASSIST_OPTIONS.map((opt) => {
                  const selected = designerAssistMode === opt.id;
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

            <div className="space-y-3 rounded-2xl border border-[#E7E0D6] bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-semibold text-[#475569]">
                    Расчёт стоимости ({quantity} ×{" "}
                    {pricing.wholesaleApplied && (
                      <span className="mr-1 line-through text-[#64748B]">
                        {formatRub(pricing.unitPrice)}
                      </span>
                    )}
                    <span className="font-mono-num font-bold text-[#0F172A]">
                      {formatRub(effectiveUnitPrice)}
                    </span>
                    ):
                  </span>
                  {designerAssistMode !== "none" && (
                    <p className="text-xs font-semibold text-[#0F766E]">
                      Помощь дизайнера:{" "}
                      {designerAssistFee > 0
                        ? `+${formatRub(designerAssistFee)}`
                        : "0 ₽ (бесплатно)"}
                    </p>
                  )}
                  {pricing.wholesaleApplied && (
                    <p className="text-xs font-bold text-[#0F766E]">
                      Сработала оптовая скидка −{settings.discountPercent}%!
                    </p>
                  )}
                </div>
                <div className="flex items-baseline gap-2">
                  {pricing.wholesaleApplied && (
                    <span className="whitespace-nowrap font-mono-num text-sm font-semibold text-[#64748B] line-through">
                      {formatRub(pricing.baseTotal + designerAssistFee)}
                    </span>
                  )}
                  <span className="whitespace-nowrap font-mono-num text-2xl sm:text-3xl font-extrabold text-[#E11D48]">
                    {formatRub(totalWithAssist)}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyQuote()}
                className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors ${
                  quoteCopied
                    ? "toast-spring-enter border-[#0F766E] bg-emerald-50 text-[#0F766E]"
                    : "border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#0F172A]"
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
                    <span>Скопировать расчёт</span>
                  </>
                )}
              </button>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleAddToCart}
                className={`inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-6 py-3.5 text-sm sm:text-base font-extrabold text-white shadow-sm transition-colors ${
                  addedFeedback
                    ? "bg-[#0F766E]"
                    : "bg-[#E11D48] hover:bg-[#BE123C]"
                }`}
              >
                <ShoppingBag className="h-5 w-5 shrink-0" />
                <span>
                  {addedFeedback
                    ? "Добавлено в корзину!"
                    : `Добавить в корзину (${formatRub(totalWithAssist)})`}
                </span>
              </button>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#E7E0D6] bg-white px-4 py-2 text-xs sm:text-sm font-bold text-[#0F172A] transition-colors hover:border-[#0F766E] hover:text-[#0F766E]"
                >
                  <MessageCircle className="h-4 w-4 shrink-0 text-[#0F766E]" />
                  <span>Прислать фото в WhatsApp</span>
                </a>

                <button
                  type="button"
                  onClick={() =>
                    toggleFavorite({
                      kind: "service",
                      itemId: service.id,
                      title: service.title,
                      shortLabel: service.shortLabel,
                      imageUrl: service.imageUrl,
                      priceDisplay: service.priceDisplay,
                      unitPrice: service.priceOrder,
                      priceIsEstimate: false,
                      wholesaleEligible: service.wholesaleEligible,
                      categoryLabel,
                      href: `/services/${service.id}`,
                    })
                  }
                  aria-pressed={favorited}
                  aria-label={
                    favorited
                      ? `Убрать из избранного: ${service.title}`
                      : `Сохранить в избранное: ${service.title}`
                  }
                  className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-4 py-2 text-xs sm:text-sm font-bold transition-colors ${
                    favorited
                      ? "border-[#E11D48] bg-rose-50 text-[#E11D48]"
                      : "border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#E11D48] hover:text-[#E11D48]"
                  }`}
                >
                  <Heart className={`h-4 w-4 shrink-0 ${favorited ? "fill-current" : ""}`} />
                  <span>{favorited ? "В избранном" : "В избранное"}</span>
                </button>
              </div>
            </div>

            {careGuide && (
              <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 space-y-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0F172A]">
                  <Info className="h-4 w-4 text-[#E11D48]" />
                  <span>{careGuide.title}</span>
                </div>
                <ul className="space-y-1.5 text-xs sm:text-sm leading-relaxed text-[#475569]">
                  {careGuide.points.map((point) => (
                    <li key={point}>• {point}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-3.5 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-[#0F172A]">
                  <Clock className="h-4 w-4 shrink-0 text-[#E11D48]" />
                  <span>{etaInfo.pickupHeadline}</span>
                </div>
                <p className="mt-1 text-[#475569]">{etaInfo.pickupDetail}</p>
              </div>
              <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-3.5 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-[#0F172A]">
                  <Truck className="h-4 w-4 shrink-0 text-[#0F766E]" />
                  <span>{etaInfo.courierEstimate}</span>
                </div>
                <p className="mt-1 text-[#475569]">{etaInfo.ozonEstimate}</p>
              </div>
            </div>

            {addedFeedback && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm font-semibold text-emerald-950">
                <span>Услуга с вашим комментарием добавлена в корзину.</span>
                <div className="flex items-center gap-3">
                  <Link href="/cart" className="font-bold text-[#0F766E] underline">
                    Корзина
                  </Link>
                  <Link href="/checkout" className="inline-flex items-center gap-1 font-bold text-[#E11D48] underline">
                    <span>Оформить заказ</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>

        {complementaryProducts.length > 0 && (
          <div className="mt-10 rounded-3xl border border-[#E7E0D6] bg-white p-5 sm:p-7 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F172A]">
                  Дополните печать готовым подарком
                </h2>
                <p className="text-xs sm:text-sm text-[#475569]">
                  Упаковка и сладкие дополнения
                </p>
              </div>
              <Link
                href="/catalog/packaging_sweets"
                className="text-xs sm:text-sm font-bold text-[#E11D48] hover:underline"
              >
                Упаковка и сладости →
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {complementaryProducts.map((item) => (
                <ProductCard key={`srv-comp-${item.id}`} product={item} settings={settings} />
              ))}
            </div>
          </div>
        )}

        <ItemEngagementSection
          targetKind="service"
          targetId={service.id}
          targetTitle={service.shortLabel}
          initialStats={engagement.ratingStats}
          initialReviews={engagement.reviews}
          initialQuestions={engagement.questions}
        />

        {relatedServices.length > 0 && (
          <div className="mt-12 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F172A]">
                Другие услуги фотопечати
              </h2>
              <Link
                href="/services"
                className="text-sm font-bold text-[#E11D48] hover:underline"
              >
                Все услуги →
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {relatedServices.map((item) => (
                <ServiceCard key={item.id} service={item} />
              ))}
            </div>
          </div>
        )}

        <RecentlyViewedStrip excludeId={service.id} />
      </div>

      {!drawerOpen && (
        <div
          data-mobile-pdp-bar="true"
          className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-[#E7E0D6] bg-white/95 px-4 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur-md lg:hidden"
        >
          <div className="min-w-0">
            <div className="whitespace-nowrap font-mono-num text-lg font-extrabold leading-tight text-[#E11D48]">
              {formatRub(totalWithAssist)}
            </div>
            <div className="truncate text-xs font-semibold text-[#475569]">
              {quantity} шт.{pricing.wholesaleApplied ? ` · −${settings.discountPercent}%` : ""}
            </div>
          </div>
          <button
            type="button"
            onClick={handleAddToCart}
            className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl px-5 py-2 text-sm font-extrabold text-white transition-colors ${
              addedFeedback ? "bg-[#0F766E]" : "bg-[#E11D48] hover:bg-[#BE123C]"
            }`}
          >
            <ShoppingBag className="h-4 w-4 shrink-0" />
            <span>{addedFeedback ? "Добавлено!" : "В корзину"}</span>
          </button>
        </div>
      )}
    </section>
  );
}
