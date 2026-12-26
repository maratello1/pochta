"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Clock,
  Heart,
  MessageCircle,
  Package,
  Plus,
  ShoppingBag,
  X,
} from "lucide-react";
import { SafeImage } from "@/components/BrandLogo";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { useCart } from "@/components/CartProvider";
import {
  extractBasePrice,
  formatRub,
  isPriceEstimate,
} from "@/lib/catalog";
import type { ProductItem, ServiceItem, ShopSettings } from "@/types/cms";

interface BoxBuilderClientProps {
  products: ProductItem[];
  services: ServiceItem[];
  settings: ShopSettings;
}

const BOX_SERVICE_IDS = [
  "srv-mug-classic",
  "srv-mug-chameleon",
  "srv-pillow-print",
  "srv-puzzles",
  "srv-keychains",
  "srv-diploma-metal",
];

const ADDON_PRODUCT_IDS = [
  "prod-choco",
  "prod-ramen-buldak",
  "prod-badges",
  "prod-stickers-50",
  "prod-bears",
  "prod-notebooks",
  "prod-snowglobes",
];

const CARD_NOTE_IDEAS = [
  "С днём рождения! Пусть каждый день дарит повод для улыбки!",
  "Любимой маме — с огромным теплом и заботой.",
  "Маленький бокс радости специально для тебя!",
  "Спасибо, что делаешь этот год особенным!",
];

type MainGiftChoice =
  | { kind: "service"; service: ServiceItem }
  | { kind: "product"; product: ProductItem };

/**
 * Interactive 4-step Gift Box Constructor letting buyers combine packaging, a centerpiece gift
 * or custom studio print item, sweets/stickers add-ons, and a signed greeting card note.
 */
export function BoxBuilderClient({
  products,
  services,
  settings,
}: BoxBuilderClientProps) {
  const { addItem, openDrawer } = useCart();

  const packagingProduct = useMemo(
    () =>
      products.find((p) => p.id === "prod-giftboxes" && p.inStock) ??
      products.find(
        (p) => p.category === "packaging_sweets" && p.inStock
      ) ??
      null,
    [products]
  );

  const mainChoices = useMemo<MainGiftChoice[]>(() => {
    const pickedServices = BOX_SERVICE_IDS.map((id) =>
      services.find((s) => s.id === id && s.active)
    )
      .filter((item): item is ServiceItem => Boolean(item))
      .map((service): MainGiftChoice => ({ kind: "service", service }));

    const pickedProducts = products
      .filter(
        (p) =>
          p.inStock &&
          p.id !== "prod-giftboxes" &&
          !ADDON_PRODUCT_IDS.includes(p.id)
      )
      .slice(0, 6)
      .map((product): MainGiftChoice => ({ kind: "product", product }));

    return [...pickedServices, ...pickedProducts];
  }, [services, products]);

  const addonChoices = useMemo(() => {
    const preferred = ADDON_PRODUCT_IDS.map((id) =>
      products.find((p) => p.id === id && p.inStock)
    ).filter((item): item is ProductItem => Boolean(item));

    if (preferred.length >= 4) return preferred;
    const extras = products.filter(
      (p) => p.inStock && p.id !== "prod-giftboxes" && !preferred.includes(p)
    );
    return [...preferred, ...extras].slice(0, 8);
  }, [products]);

  const photoCardService = useMemo(
    () =>
      services.find((s) => s.id === "srv-photo-cards-masks" && s.active) ??
      null,
    [services]
  );

  const [useGiftBox, setUseGiftBox] = useState<boolean>(
    Boolean(packagingProduct)
  );
  const [selectedMainKey, setSelectedMainKey] = useState<string>(() => {
    const first = mainChoices[0];
    if (!first) return "";
    return first.kind === "service"
      ? `service:${first.service.id}`
      : `product:${first.product.id}`;
  });
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>(() =>
    addonChoices.slice(0, 1).map((item) => item.id)
  );
  const [printCaption, setPrintCaption] = useState<string>("");
  const [includePhotoCard, setIncludePhotoCard] = useState<boolean>(
    Boolean(photoCardService)
  );
  const [cardNote, setCardNote] = useState<string>(CARD_NOTE_IDEAS[0]);
  const [addedSuccess, setAddedSuccess] = useState<boolean>(false);

  const activeMain = useMemo<MainGiftChoice | null>(() => {
    return (
      mainChoices.find((choice) => {
        const key =
          choice.kind === "service"
            ? `service:${choice.service.id}`
            : `product:${choice.product.id}`;
        return key === selectedMainKey;
      }) ??
      mainChoices[0] ??
      null
    );
  }, [mainChoices, selectedMainKey]);

  const activeAddons = useMemo(
    () => addonChoices.filter((item) => selectedAddonIds.includes(item.id)),
    [addonChoices, selectedAddonIds]
  );

  const toggleAddon = (productId: string) => {
    setSelectedAddonIds((prev) => {
      if (prev.includes(productId)) {
        return prev.filter((id) => id !== productId);
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), productId];
      }
      return [...prev, productId];
    });
  };

  const pricingSummary = useMemo(() => {
    let total = 0;
    let hasEstimate = false;

    if (useGiftBox && packagingProduct) {
      total += extractBasePrice(packagingProduct.priceDisplay) ?? 0;
      if (isPriceEstimate(packagingProduct.priceDisplay)) hasEstimate = true;
    }

    if (activeMain) {
      if (activeMain.kind === "service") {
        total += activeMain.service.priceOrder;
      } else {
        total += extractBasePrice(activeMain.product.priceDisplay) ?? 0;
        if (isPriceEstimate(activeMain.product.priceDisplay)) {
          hasEstimate = true;
        }
      }
    }

    for (const addon of activeAddons) {
      total += extractBasePrice(addon.priceDisplay) ?? 0;
      if (isPriceEstimate(addon.priceDisplay)) hasEstimate = true;
    }

    if (includePhotoCard && photoCardService) {
      total += photoCardService.priceOrder;
    }

    return {
      total,
      hasEstimate,
      readinessText:
        activeMain?.kind === "service"
          ? `${activeMain.service.turnaround} (+ сборка бокса)`
          : "Соберём за 15–20 минут в ТРК «Галерея»",
      itemCount:
        (useGiftBox && packagingProduct ? 1 : 0) +
        (activeMain ? 1 : 0) +
        activeAddons.length +
        (includePhotoCard && photoCardService ? 1 : 0),
    };
  }, [
    useGiftBox,
    packagingProduct,
    activeMain,
    activeAddons,
    includePhotoCard,
    photoCardService,
  ]);

  const handleAddBundleToCart = () => {
    const noteText = cardNote.trim();

    if (useGiftBox && packagingProduct) {
      addItem({
        kind: "product",
        itemId: packagingProduct.id,
        title: packagingProduct.title,
        shortLabel: packagingProduct.shortLabel,
        imageUrl: packagingProduct.imageUrl,
        priceDisplay: packagingProduct.priceDisplay,
        unitPrice: extractBasePrice(packagingProduct.priceDisplay) ?? 0,
        priceIsEstimate: isPriceEstimate(packagingProduct.priceDisplay),
        variantLabel: "Подарочный бокс (основа)",
        quantity: 1,
        wholesaleEligible: false,
        customText:
          noteText && !(includePhotoCard && photoCardService)
            ? `Записка в бокс: ${noteText}`
            : undefined,
        href: `/product/${packagingProduct.id}`,
      });
    }

    if (activeMain) {
      if (activeMain.kind === "service") {
        const cleanCaption = printCaption.trim();
        addItem({
          kind: "service",
          itemId: activeMain.service.id,
          title: activeMain.service.title,
          shortLabel: activeMain.service.shortLabel,
          imageUrl: activeMain.service.imageUrl,
          priceDisplay: `${activeMain.service.priceOrder} ₽ (в бокс)`,
          unitPrice: activeMain.service.priceOrder,
          priceIsEstimate: false,
          variantMode: "order",
          variantLabel: "На заказ с вашей надписью/фото (в бокс)",
          quantity: 1,
          wholesaleEligible: activeMain.service.wholesaleEligible,
          customText: cleanCaption
            ? `В бокс · Надпись: ${cleanCaption}`
            : "В подарочный бокс",
          href: `/services/${activeMain.service.id}`,
        });
      } else {
        addItem({
          kind: "product",
          itemId: activeMain.product.id,
          title: activeMain.product.title,
          shortLabel: activeMain.product.shortLabel,
          imageUrl: activeMain.product.imageUrl,
          priceDisplay: activeMain.product.priceDisplay,
          unitPrice: extractBasePrice(activeMain.product.priceDisplay) ?? 0,
          priceIsEstimate: isPriceEstimate(activeMain.product.priceDisplay),
          variantLabel: "Главный подарок в бокс",
          quantity: 1,
          wholesaleEligible: false,
          href: `/product/${activeMain.product.id}`,
        });
      }
    }

    for (const addon of activeAddons) {
      addItem({
        kind: "product",
        itemId: addon.id,
        title: addon.title,
        shortLabel: addon.shortLabel,
        imageUrl: addon.imageUrl,
        priceDisplay: addon.priceDisplay,
        unitPrice: extractBasePrice(addon.priceDisplay) ?? 0,
        priceIsEstimate: isPriceEstimate(addon.priceDisplay),
        variantLabel: "Наполнение в бокс",
        quantity: 1,
        wholesaleEligible: false,
        href: `/product/${addon.id}`,
      });
    }

    if (includePhotoCard && photoCardService) {
      addItem({
        kind: "service",
        itemId: photoCardService.id,
        title: photoCardService.title,
        shortLabel: "Открытка с подписью в бокс",
        imageUrl: photoCardService.imageUrl,
        priceDisplay: `${photoCardService.priceOrder} ₽`,
        unitPrice: photoCardService.priceOrder,
        priceIsEstimate: false,
        variantMode: "order",
        variantLabel: "Открытка в подарочный бокс",
        quantity: 1,
        wholesaleEligible: photoCardService.wholesaleEligible,
        customText: noteText || "Подарочная открытка в бокс",
        href: `/services/${photoCardService.id}`,
      });
    }

    setAddedSuccess(true);
    openDrawer("cart");
  };

  const whatsappBundleHref = useMemo(() => {
    const parts: string[] = [
      "Здравствуйте, Почта Радости! Хочу собрать подарочный бокс:",
      useGiftBox && packagingProduct
        ? `• Упаковка: ${packagingProduct.shortLabel} (${packagingProduct.priceDisplay})`
        : "• Упаковка: Праздничный пакет при выдаче",
    ];
    if (activeMain) {
      if (activeMain.kind === "service") {
        parts.push(
          `• Главный подарок (печать): ${activeMain.service.shortLabel} — ${activeMain.service.priceOrder} ₽${
            printCaption.trim() ? ` (текст: «${printCaption.trim()}»)` : ""
          }`
        );
      } else {
        parts.push(
          `• Главный подарок: ${activeMain.product.shortLabel} (${activeMain.product.priceDisplay})`
        );
      }
    }
    if (activeAddons.length > 0) {
      parts.push(
        `• Дополнения: ${activeAddons.map((a) => a.shortLabel).join(", ")}`
      );
    }
    if (cardNote.trim()) {
      parts.push(`• Текст открытки: «${cardNote.trim()}»`);
    }
    parts.push(
      `• Ориентировочный итог: ${pricingSummary.hasEstimate ? "от " : ""}${formatRub(pricingSummary.total)}`
    );

    return `${settings.whatsappUrl}?text=${encodeURIComponent(parts.join("\n"))}`;
  }, [
    useGiftBox,
    packagingProduct,
    activeMain,
    activeAddons,
    printCaption,
    cardNote,
    pricingSummary,
    settings.whatsappUrl,
  ]);

  return (
    <section className="py-8 sm:py-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
        <Breadcrumbs items={[{ label: "Собрать подарочный бокс" }]} />

        <div className="rounded-3xl border border-[#E7E0D6] bg-white p-6 sm:p-8 shadow-xs space-y-3">
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-[#0F172A]">
            Соберите свой подарочный бокс за 1 минуту
          </h1>
          <p className="max-w-3xl text-sm sm:text-base leading-relaxed text-[#475569]">
            Выберите коробку, объедините готовый подарок или персональную кружку с
            печатью за 30 минут, добавьте сладости и значки, а мы аккуратно
            упакуем всё с вашей тёплой открыткой на цокольном этаже ТРК «Галерея».
          </p>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-6">
            {/* Step 1: Packaging */}
            <div className="rounded-3xl border border-[#E7E0D6] bg-white p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-mono-num text-xs font-extrabold uppercase tracking-wider text-[#E11D48]">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#E11D48] text-white">
                    1
                  </span>
                  <span>Упаковка бокса</span>
                </span>
                <span className="text-xs font-medium text-[#475569]">
                  Крафт-наполнитель и лента на месте
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {packagingProduct && (
                  <button
                    type="button"
                    onClick={() => setUseGiftBox(true)}
                    aria-pressed={useGiftBox}
                    className={`flex min-h-[72px] items-center gap-3 rounded-2xl border p-3.5 text-left transition-[border-color,background-color,box-shadow] ${
                      useGiftBox
                        ? "border-[#E11D48] bg-rose-50/70 ring-1 ring-[#E11D48]"
                        : "border-[#E7E0D6] bg-[#FAF7F2] hover:border-[#0F172A]"
                    }`}
                  >
                    <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-[#E7E0D6] bg-white">
                      <SafeImage
                        src={packagingProduct.imageUrl}
                        alt={packagingProduct.shortLabel}
                        labelFallback={packagingProduct.shortLabel}
                        className="object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-bold text-[#0F172A]">
                          Подарочная коробка
                        </span>
                        {useGiftBox && (
                          <Check className="h-4 w-4 shrink-0 text-[#E11D48]" />
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[#475569]">
                        Подберём размер под ваш набор ({packagingProduct.priceDisplay})
                      </p>
                    </div>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setUseGiftBox(false)}
                  aria-pressed={!useGiftBox}
                  className={`flex min-h-[72px] items-center gap-3 rounded-2xl border p-3.5 text-left transition-[border-color,background-color,box-shadow] ${
                    !useGiftBox
                      ? "border-[#0F172A] bg-[#0F172A] text-white"
                      : "border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#0F172A]"
                  }`}
                >
                  <div
                    className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl ${
                      !useGiftBox
                        ? "bg-white/15 text-white"
                        : "border border-[#E7E0D6] bg-white text-[#475569]"
                    }`}
                  >
                    <Package className="h-6 w-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold">
                        Без коробки (в пакет)
                      </span>
                      {!useGiftBox && (
                        <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                      )}
                    </div>
                    <p
                      className={`mt-0.5 text-xs ${
                        !useGiftBox ? "text-slate-300" : "text-[#475569]"
                      }`}
                    >
                      Удобно, если дарите в своём пакете или нужно забрать быстрее
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* Step 2: Centerpiece */}
            <div className="rounded-3xl border border-[#E7E0D6] bg-white p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-mono-num text-xs font-extrabold uppercase tracking-wider text-[#E11D48]">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#E11D48] text-white">
                    2
                  </span>
                  <span>Главный подарок или печать</span>
                </span>
                <span className="text-xs font-medium text-[#475569]">
                  Выберите центр композиции ({mainChoices.length} вариантов)
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
                {mainChoices.map((choice) => {
                  const key =
                    choice.kind === "service"
                      ? `service:${choice.service.id}`
                      : `product:${choice.product.id}`;
                  const isSelected =
                    (activeMain?.kind === "service"
                      ? `service:${activeMain.service.id}`
                      : activeMain
                        ? `product:${activeMain.product.id}`
                        : "") === key;

                  const item =
                    choice.kind === "service" ? choice.service : choice.product;
                  const priceLabel =
                    choice.kind === "service"
                      ? `${choice.service.priceOrder} ₽`
                      : choice.product.priceDisplay;

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedMainKey(key)}
                      aria-pressed={isSelected}
                      className={`flex flex-col overflow-hidden rounded-2xl border text-left transition-[border-color,background-color,box-shadow] ${
                        isSelected
                          ? "border-[#E11D48] bg-rose-50/70 ring-2 ring-[#E11D48]/30 shadow-sm"
                          : "border-[#E7E0D6] bg-[#FAF7F2] hover:border-[#0F172A]/40"
                      }`}
                    >
                      <div className="relative aspect-[16/10] w-full overflow-hidden bg-white">
                        <SafeImage
                          src={item.imageUrl}
                          alt={item.shortLabel}
                          labelFallback={item.shortLabel}
                          className="object-cover"
                        />
                        <span
                          className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            choice.kind === "service"
                              ? "bg-[#E11D48] text-white"
                              : "bg-[#0F172A]/90 text-white"
                          }`}
                        >
                          {choice.kind === "service" ? "С вашим фото" : "Из зала"}
                        </span>
                        {isSelected && (
                          <span className="absolute right-2 top-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#E11D48] text-white shadow-sm">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </div>
                      <div className="flex flex-1 flex-col justify-between gap-1 p-3">
                        <span className="font-display text-xs sm:text-sm font-bold leading-snug text-[#0F172A]">
                          {item.shortLabel}
                        </span>
                        <span className="font-mono-num text-xs font-extrabold text-[#E11D48]">
                          {priceLabel}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {activeMain?.kind === "service" && (
                <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="box-print-caption"
                      className="text-xs sm:text-sm font-bold text-[#0F172A]"
                    >
                      Надпись или пожелание на «{activeMain.service.shortLabel}»
                    </label>
                    <Link
                      href={`/services/${activeMain.service.id}`}
                      className="text-xs font-bold text-[#E11D48] hover:underline"
                    >
                      Примерить в 3D / загрузить фото →
                    </Link>
                  </div>
                  <input
                    id="box-print-caption"
                    type="text"
                    maxLength={140}
                    value={printCaption}
                    onChange={(e) => setPrintCaption(e.target.value)}
                    placeholder="Например: Любимому брату · Фото пришлю в WhatsApp"
                    className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3.5 text-sm text-[#0F172A] focus:border-[#E11D48] focus:outline-none"
                  />
                </div>
              )}
            </div>

            {/* Step 3: Add-ons */}
            <div className="rounded-3xl border border-[#E7E0D6] bg-white p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-mono-num text-xs font-extrabold uppercase tracking-wider text-[#FF6A00]">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#FF6A00] text-white">
                    3
                  </span>
                  <span>Сладости, значки и мелочи (до 4 шт.)</span>
                </span>
                <span className="font-mono-num text-xs font-bold text-[#475569]">
                  Выбрано: {activeAddons.length} / 4
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {addonChoices.map((addon) => {
                  const selected = selectedAddonIds.includes(addon.id);
                  return (
                    <button
                      key={addon.id}
                      type="button"
                      onClick={() => toggleAddon(addon.id)}
                      aria-pressed={selected}
                      className={`flex min-h-[68px] items-center gap-3 rounded-2xl border p-3 text-left transition-[border-color,background-color,box-shadow] ${
                        selected
                          ? "border-[#0F766E] bg-emerald-50/60 ring-1 ring-[#0F766E]"
                          : "border-[#E7E0D6] bg-[#FAF7F2] hover:border-[#0F172A]/40"
                      }`}
                    >
                      <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-[#E7E0D6] bg-white">
                        <SafeImage
                          src={addon.imageUrl}
                          alt={addon.shortLabel}
                          labelFallback={addon.shortLabel}
                          className="object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-display text-xs sm:text-sm font-bold text-[#0F172A]">
                          {addon.shortLabel}
                        </div>
                        <div className="font-mono-num text-xs font-bold text-[#E11D48]">
                          {addon.priceDisplay}
                        </div>
                      </div>
                      <span
                        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                          selected
                            ? "bg-[#0F766E] text-white"
                            : "border border-[#E7E0D6] bg-white text-[#475569]"
                        }`}
                      >
                        {selected ? (
                          <Check className="h-4 w-4" />
                        ) : (
                          <Plus className="h-4 w-4" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 4: Card note */}
            <div className="rounded-3xl border border-[#E7E0D6] bg-white p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-mono-num text-xs font-extrabold uppercase tracking-wider text-[#0F766E]">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#0F766E] text-white">
                    4
                  </span>
                  <span>Открытка и тёплое пожелание</span>
                </span>
              </div>

              <div className="space-y-3">
                <label
                  htmlFor="box-card-note"
                  className="block text-xs sm:text-sm font-bold text-[#0F172A]"
                >
                  Текст на открытку или вкладыш в коробку
                </label>
                <textarea
                  id="box-card-note"
                  rows={2}
                  maxLength={180}
                  value={cardNote}
                  onChange={(e) => setCardNote(e.target.value)}
                  placeholder="Напишите тёплые слова для получателя..."
                  className="w-full rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] px-4 py-3 text-sm text-[#0F172A] focus:border-[#E11D48] focus:bg-white focus:outline-none"
                />

                <div className="flex flex-wrap gap-1.5">
                  {CARD_NOTE_IDEAS.map((idea) => (
                    <button
                      key={idea}
                      type="button"
                      onClick={() => setCardNote(idea)}
                      className={`min-h-[44px] rounded-xl border px-3 py-1.5 text-left text-xs font-semibold transition-colors ${
                        cardNote === idea
                          ? "border-[#E11D48] bg-rose-50 text-[#E11D48]"
                          : "border-[#E7E0D6] bg-[#FAF7F2] text-[#475569] hover:text-[#0F172A]"
                      }`}
                    >
                      {idea}
                    </button>
                  ))}
                </div>

                {photoCardService && (
                  <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] px-4 py-2.5 text-xs sm:text-sm">
                    <input
                      type="checkbox"
                      checked={includePhotoCard}
                      onChange={(e) => setIncludePhotoCard(e.target.checked)}
                      className="h-5 w-5 shrink-0 accent-[#E11D48]"
                    />
                    <span className="font-semibold text-[#0F172A]">
                      Добавить плотную открытку с печатью текста (
                      {photoCardService.priceOrder} ₽)
                    </span>
                  </label>
                )}
              </div>
            </div>
          </div>

          {/* Right sticky summary */}
          <aside className="lg:col-span-4">
            <div className="sticky top-24 postal-airmail-border rounded-3xl p-2 shadow-xl shadow-slate-900/10">
              <div className="rounded-[20px] bg-white p-5 sm:p-6 space-y-5">
                <div className="flex items-center justify-between gap-2 border-b border-dashed border-[#E7E0D6] pb-3">
                  <div>
                    <span className="font-mono-num text-[11px] font-bold uppercase tracking-wider text-[#E11D48]">
                      Ваш состав бокса
                    </span>
                    <h2 className="font-display text-lg font-extrabold text-[#0F172A]">
                      Посылка радости
                    </h2>
                  </div>
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-[#E11D48]">
                    <Heart className="h-5 w-5" />
                  </span>
                </div>

                {/* Live card preview */}
                {cardNote.trim().length > 0 && (
                  <div className="rounded-2xl border border-dashed border-[#E11D48]/35 bg-[#FAF7F2] p-3.5">
                    <div className="font-mono-num text-[10px] font-bold uppercase tracking-wider text-[#E11D48]">
                      Открытка внутри бокса
                    </div>
                    <p className="mt-1 font-script text-lg leading-snug text-[#0F172A]">
                      «{cardNote.trim()}»
                    </p>
                  </div>
                )}

                <ul className="space-y-2.5 text-xs sm:text-sm">
                  {useGiftBox && packagingProduct && (
                    <li className="flex items-center justify-between gap-2">
                      <span className="text-[#475569]">
                        1. {packagingProduct.shortLabel}
                      </span>
                      <span className="font-mono-num font-bold text-[#0F172A] shrink-0">
                        {packagingProduct.priceDisplay}
                      </span>
                    </li>
                  )}

                  {activeMain && (
                    <li className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#0F172A]">
                        •{" "}
                        {activeMain.kind === "service"
                          ? activeMain.service.shortLabel
                          : activeMain.product.shortLabel}
                      </span>
                      <span className="font-mono-num font-bold text-[#E11D48] shrink-0">
                        {activeMain.kind === "service"
                          ? `${activeMain.service.priceOrder} ₽`
                          : activeMain.product.priceDisplay}
                      </span>
                    </li>
                  )}

                  {activeAddons.map((addon) => (
                    <li
                      key={`sum-${addon.id}`}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="flex items-center gap-1.5 text-[#475569]">
                        <button
                          type="button"
                          onClick={() => toggleAddon(addon.id)}
                          aria-label={`Убрать ${addon.shortLabel}`}
                          className="inline-flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] text-[#64748B] hover:border-[#E11D48] hover:text-[#E11D48]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                        <span>{addon.shortLabel}</span>
                      </span>
                      <span className="font-mono-num font-bold text-[#0F172A] shrink-0">
                        {addon.priceDisplay}
                      </span>
                    </li>
                  ))}

                  {includePhotoCard && photoCardService && (
                    <li className="flex items-center justify-between gap-2">
                      <span className="text-[#475569]">
                        • Открытка с пожеланием
                      </span>
                      <span className="font-mono-num font-bold text-[#0F172A] shrink-0">
                        {photoCardService.priceOrder} ₽
                      </span>
                    </li>
                  )}
                </ul>

                <div className="space-y-2 border-t border-dashed border-[#E7E0D6] pt-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F766E]">
                    <Clock className="h-3.5 w-3.5 shrink-0" />
                    <span>{pricingSummary.readinessText}</span>
                  </div>

                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-bold text-[#0F172A]">
                      Бокс ({pricingSummary.itemCount} поз.):
                    </span>
                    <span className="font-mono-num text-2xl font-extrabold text-[#E11D48]">
                      {pricingSummary.hasEstimate ? "от " : ""}
                      {formatRub(pricingSummary.total)}
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={handleAddBundleToCart}
                    className={`inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm sm:text-base font-bold text-white shadow-md transition-colors ${
                      addedSuccess
                        ? "bg-[#0F766E]"
                        : "bg-[#E11D48] hover:bg-[#BE123C]"
                    }`}
                  >
                    <ShoppingBag className="h-5 w-5 shrink-0" />
                    <span>
                      {addedSuccess
                        ? "Бокс добавлен в корзину!"
                        : "Добавить бокс в корзину"}
                    </span>
                  </button>

                  {addedSuccess && (
                    <Link
                      href="/checkout"
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0F172A] px-4 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-[#E11D48]"
                    >
                      <span>Оформить заказ</span>
                      <ArrowRight className="h-4 w-4 shrink-0" />
                    </Link>
                  )}

                  <a
                    href={whatsappBundleHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#0F766E] bg-white px-4 py-2.5 text-xs sm:text-sm font-bold text-[#0F766E] transition-colors hover:bg-[#0F766E] hover:text-white"
                  >
                    <MessageCircle className="h-4 w-4 shrink-0" />
                    <span>Согласовать бокс в WhatsApp</span>
                  </a>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
