"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bell,
  Check,
  Clock,
  Gift,
  Heart,
  MessageCircle,
  Minus,
  Plus,
  Share2,
  ShoppingBag,
  Star,
  Truck,
  Zap,
} from "lucide-react";
import { SafeImage } from "@/components/BrandLogo";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { CartQtyInput } from "@/components/CartQuantityButton";
import { useCart } from "@/components/CartProvider";
import { ItemEngagementSection } from "@/components/ItemEngagementSection";
import { ProductCard } from "@/components/ProductCard";
import { QuickOrderModal } from "@/components/QuickOrderModal";
import { RecentlyViewedStrip } from "@/components/RecentlyViewedStrip";
import { trackStoreEvent } from "@/lib/analytics";
import {
  extractBasePrice,
  formatRub,
  getProductCategoryLabel,
  isPriceEstimate,
} from "@/lib/catalog";
import { computeNalchikDeliveryEta } from "@/lib/delivery-eta";
import { recordRecentlyViewed } from "@/lib/recently-viewed";
import type {
  ItemQuestion,
  ItemRatingStats,
  ItemReview,
  ProductItem,
  ShopSettings,
} from "@/types/cms";

interface ProductDetailClientProps {
  product: ProductItem;
  relatedProducts: ProductItem[];
  complementaryProducts?: ProductItem[];
  initialEngagement?: {
    ratingStats: ItemRatingStats;
    reviews: ItemReview[];
    questions: ItemQuestion[];
  };
  settings: ShopSettings;
}

const EMPTY_STATS: ItemRatingStats = {
  average: 0,
  count: 0,
  distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
};

const WRAP_OPTIONS = [
  "Стандартно (без доп. упаковки)",
  "В праздничном пакете магазина",
  "Подарочная коробка с наполнителем (согласуем при сборке)",
];

/**
 * Full Product Detail Page (PDP) with packaging notes, quantity selector,
 * add-to-cart, WhatsApp inquiry, and related items.
 */
export function ProductDetailClient({
  product,
  relatedProducts,
  complementaryProducts = [],
  initialEngagement,
  settings,
}: ProductDetailClientProps) {
  const { items, addItem, isFavorite, toggleFavorite, drawerOpen } = useCart();
  const variants = product.variants ?? [];
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(
    variants[0]?.id ?? null
  );
  const [quantity, setQuantity] = useState(1);
  const [wrapOption, setWrapOption] = useState(WRAP_OPTIONS[0]);
  const [giftNote, setGiftNote] = useState("");
  const [addedFeedback, setAddedFeedback] = useState(false);
  const [quickOrderOpen, setQuickOrderOpen] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

  async function handleShareItem() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: product.title, url });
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
      window.prompt("Скопируйте ссылку на товар:", url);
    }
  }

  // Back-in-stock waitlist state (when stockQty === 0 or !inStock)
  const [wlName, setWlName] = useState("");
  const [wlContact, setWlContact] = useState("");
  const [wlConsent, setWlConsent] = useState(false);
  const [wlHp, setWlHp] = useState("");
  const [wlSubmitting, setWlSubmitting] = useState(false);
  const [wlNotice, setWlNotice] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const engagement = initialEngagement ?? {
    ratingStats: EMPTY_STATS,
    reviews: [],
    questions: [],
  };

  const inCartQty = items
    .filter((entry) => entry.kind === "product" && entry.itemId === product.id)
    .reduce((sum, entry) => sum + entry.quantity, 0);

  const activeVariant =
    variants.find((item) => item.id === selectedVariantId) ?? variants[0];
  const unitPrice = activeVariant
    ? activeVariant.price
    : (extractBasePrice(product.priceDisplay) ?? 0);
  const estimate = activeVariant ? false : isPriceEstimate(product.priceDisplay);
  const categoryLabel = getProductCategoryLabel(product.category);
  const favorited = isFavorite("product", product.id);

  const hasNumericStock =
    typeof product.stockQty === "number" && Number.isFinite(product.stockQty);
  const isOutOfStock = !product.inStock || product.stockQty === 0;
  const remainingStock = hasNumericStock
    ? Math.max(0, product.stockQty! - inCartQty)
    : 500;
  const isFullyInCart = !isOutOfStock && hasNumericStock && remainingStock <= 0;
  const maxSelectableQty = hasNumericStock
    ? Math.max(1, remainingStock > 0 ? remainingStock : product.stockQty!)
    : 500;
  const effectiveQuantity = Math.min(quantity, maxSelectableQty);
  const etaInfo = computeNalchikDeliveryEta({
    kind: "product",
    inStock: !isOutOfStock,
  });

  useEffect(() => {
    recordRecentlyViewed({
      kind: "product",
      id: product.id,
      title: product.title,
      shortLabel: product.shortLabel,
      priceDisplay: product.priceDisplay,
      imageUrl: product.imageUrl,
      href: `/product/${product.id}`,
    });
    trackStoreEvent({
      eventType: "view_item",
      itemKind: "product",
      itemId: product.id,
      itemTitle: product.shortLabel,
      valueRub: extractBasePrice(product.priceDisplay) ?? 0,
    });
  }, [product.id, product.title, product.shortLabel, product.priceDisplay, product.imageUrl]);

  async function handleWaitlistSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setWlNotice(null);
    setWlSubmitting(true);
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          customerName: wlName,
          contact: wlContact,
          consent: wlConsent,
          website_hp: wlHp,
        }),
      });
      const payload = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !payload.ok) {
        setWlNotice({
          type: "err",
          text: payload.error || "Не удалось записаться в лист ожидания.",
        });
        return;
      }
      setWlName("");
      setWlContact("");
      setWlConsent(false);
      setWlNotice({
        type: "ok",
        text: "Заявка принята! Сообщим вам сразу, как товар появится в зале ТРК «Галерея».",
      });
    } catch {
      setWlNotice({
        type: "err",
        text: "Сетевая ошибка при записи в лист ожидания.",
      });
    } finally {
      setWlSubmitting(false);
    }
  }

  const buildCombinedNote = () => {
    const parts = [
      wrapOption !== WRAP_OPTIONS[0] ? wrapOption : "",
      giftNote.trim() ? `Открытка/пожелание: ${giftNote.trim()}` : "",
    ].filter(Boolean);
    return parts.join(" · ");
  };

  const handleAddToCart = () => {
    if (isFullyInCart) return;
    addItem({
      kind: "product",
      itemId: product.id,
      title: product.title,
      shortLabel: product.shortLabel,
      imageUrl: product.imageUrl,
      priceDisplay: activeVariant
        ? `${formatRub(activeVariant.price)} (${activeVariant.label})`
        : product.priceDisplay,
      unitPrice,
      priceIsEstimate: estimate,
      variantId: activeVariant?.id,
      variantLabel: activeVariant ? activeVariant.label : wrapOption,
      quantity: effectiveQuantity,
      ...(hasNumericStock && product.stockQty! > 0
        ? { maxQty: product.stockQty! }
        : {}),
      customText: buildCombinedNote() || undefined,
      href: `/product/${product.id}`,
    });
    setAddedFeedback(true);
    window.setTimeout(() => setAddedFeedback(false), 3500);
  };

  const whatsappHref = `${settings.whatsappUrl}?text=${encodeURIComponent(
    [
      `Здравствуйте! Хочу уточнить и заказать подарок: ${product.title}`,
      activeVariant ? `Вариант: ${activeVariant.label} (${formatRub(activeVariant.price)})` : "",
      `Количество: ${effectiveQuantity} шт.`,
      `Упаковка: ${wrapOption}`,
      giftNote.trim() ? `Пожелание: ${giftNote.trim()}` : "",
    ]
      .filter(Boolean)
      .join("\n")
  )}`;

  return (
    <section className="py-8 pb-24 sm:py-12 lg:pb-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Breadcrumbs
          items={[
            { label: "Каталог подарков", href: "/catalog" },
            { label: categoryLabel, href: `/catalog/${product.category}` },
            { label: product.shortLabel },
          ]}
        />

        <div className="grid grid-cols-1 gap-8 rounded-3xl border border-[#E7E0D6] bg-white p-5 sm:p-8 shadow-sm lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-4">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#F3EDE2]">
              <SafeImage
                src={product.imageUrl}
                alt={product.title}
                labelFallback={product.shortLabel}
                className="object-cover"
              />
              <div
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent"
                aria-hidden="true"
              />
              {product.badge && (
                <span className="absolute left-4 top-4 rounded-full bg-[#FF6A00] px-3 py-1 text-xs font-bold text-white shadow-sm">
                  {product.badge}
                </span>
              )}
              <div className="bottom-4 left-4 absolute flex flex-wrap gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold backdrop-blur-xs ${
                    isOutOfStock
                      ? "bg-slate-900/90 text-slate-200"
                      : hasNumericStock && product.stockQty! <= 5
                        ? "bg-amber-400 text-slate-950"
                        : "bg-emerald-950/85 text-emerald-100"
                  }`}
                >
                  {!isOutOfStock && <Check className="h-3.5 w-3.5" />}
                  <span>
                    {isOutOfStock
                      ? "Нет в наличии в зале"
                      : hasNumericStock
                        ? product.stockQty! <= 5
                          ? `Осталось ${product.stockQty} шт. в ТРК «Галерея»`
                          : `В наличии · ${product.stockQty} шт.`
                        : "В наличии в зале ТРК «Галерея»"}
                  </span>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-[#E7E0D6]/70 pt-4 sm:grid-cols-2">
              <div className="text-xs sm:text-sm">
                <div className="flex items-center gap-1.5 font-bold text-[#0F172A]">
                  <Clock className="h-4 w-4 shrink-0 text-[#E11D48]" />
                  <span>{etaInfo.pickupHeadline}</span>
                </div>
                <p className="mt-1 text-[#475569]">{etaInfo.pickupDetail}</p>
              </div>
              <div className="text-xs sm:text-sm">
                <div className="flex items-center gap-1.5 font-bold text-[#0F172A]">
                  <Truck className="h-4 w-4 shrink-0 text-[#0F766E]" />
                  <span>{etaInfo.courierEstimate}</span>
                </div>
                <p className="mt-1 text-[#475569]">{etaInfo.ozonEstimate}</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 flex flex-col space-y-5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/catalog/${product.category}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold uppercase tracking-wider text-amber-900 hover:bg-amber-200"
                >
                  <Gift className="h-3.5 w-3.5 text-[#FF6A00]" />
                  <span>{categoryLabel}</span>
                </Link>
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
                  aria-label="Поделиться ссылкой на товар"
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
                {product.title}
              </h1>
              <div className="mt-3 flex flex-wrap items-baseline gap-3">
                <span className="font-mono-num text-2xl sm:text-3xl font-extrabold text-[#E11D48]">
                  {activeVariant
                    ? formatRub(activeVariant.price)
                    : product.priceDisplay}
                </span>
                {activeVariant && (
                  <span className="text-xs sm:text-sm font-medium text-[#475569]">
                    Прайс позиции: {product.priceDisplay}
                  </span>
                )}
                {!activeVariant && estimate && unitPrice > 0 && (
                  <span className="text-xs sm:text-sm font-medium text-[#475569]">
                    Расчёт в корзине от базовой цены ({formatRub(unitPrice)})
                  </span>
                )}
              </div>
            </div>

            <p className="text-sm sm:text-base leading-relaxed text-[#475569]">
              {product.description}
            </p>

            <div className="space-y-4 border-t border-[#E7E0D6]/80 pt-5">
              {variants.length > 0 && (
                <div>
                  <span className="mb-1.5 block text-xs sm:text-sm font-bold text-[#0F172A]">
                    Выберите вариант / размер
                  </span>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {variants.map((variant) => {
                      const selected = activeVariant?.id === variant.id;
                      return (
                        <button
                          key={variant.id}
                          type="button"
                          onClick={() => setSelectedVariantId(variant.id)}
                          aria-pressed={selected}
                          className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-left text-xs sm:text-sm font-bold transition-colors ${
                            selected
                              ? "bg-rose-50 text-[#E11D48] ring-1 ring-[#E11D48]/35"
                              : "bg-[#F5F0E8] text-[#0F172A] hover:bg-[#EAE2D6]"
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

              <div>
                <label
                  htmlFor="pdp-wrap"
                  className="mb-1.5 block text-xs sm:text-sm font-bold text-[#0F172A]"
                >
                  Подарочная упаковка
                </label>
                <select
                  id="pdp-wrap"
                  value={wrapOption}
                  onChange={(e) => setWrapOption(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3.5 text-sm font-semibold text-[#0F172A] focus:border-[#E11D48] focus:outline-none"
                >
                  {WRAP_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="pdp-note"
                  className="mb-1.5 block text-xs sm:text-sm font-bold text-[#0F172A]"
                >
                  Пожелание / выбор персонажа (необязательно)
                </label>
                <input
                  id="pdp-note"
                  type="text"
                  maxLength={180}
                  value={giftNote}
                  onChange={(e) => setGiftNote(e.target.value)}
                  placeholder="Например: фигурка №3 или добавить открытку к подарку"
                  className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3.5 text-sm text-[#0F172A] focus:border-[#E11D48] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <div>
                  <span className="mb-1 block text-xs font-bold text-[#475569]">
                    Количество
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isFullyInCart || effectiveQuantity <= 1}
                      onClick={() =>
                        setQuantity(() => Math.max(1, effectiveQuantity - 1))
                      }
                      aria-label="Уменьшить количество"
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#E11D48] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <CartQtyInput
                      value={effectiveQuantity}
                      min={1}
                      max={maxSelectableQty}
                      onCommit={(next) => setQuantity(Math.min(maxSelectableQty, next))}
                      ariaLabel="Количество штук"
                      className="min-h-[44px] w-14 rounded-xl border border-[#E7E0D6] bg-white px-2 text-center font-mono-num text-base font-extrabold text-[#0F172A] focus:border-[#E11D48] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={
                        isFullyInCart || effectiveQuantity >= maxSelectableQty
                      }
                      onClick={() =>
                        setQuantity(() =>
                          Math.min(maxSelectableQty, effectiveQuantity + 1)
                        )
                      }
                      aria-label="Увеличить количество"
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#E11D48] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {[2, 3, 5, 10]
                      .filter((preset) => preset <= maxSelectableQty && !isFullyInCart)
                      .map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setQuantity(preset)}
                          className={`min-h-[44px] rounded-xl px-3 font-mono-num text-xs font-bold transition-colors ${
                            effectiveQuantity === preset
                              ? "bg-rose-50 text-[#E11D48] ring-1 ring-[#E11D48]/35"
                              : "bg-[#F5F0E8] text-[#475569] hover:bg-[#EAE2D6] hover:text-[#0F172A]"
                          }`}
                        >
                          {preset} шт.
                        </button>
                      ))}
                  </div>
                  {inCartQty > 0 && (
                    <p className="mt-2 text-xs font-bold text-[#0F766E]">
                      {isFullyInCart
                        ? `В корзине уже весь доступный остаток зала (${inCartQty} шт.)`
                        : hasNumericStock
                          ? `В корзине уже ${inCartQty} шт. (доступно ещё ${remainingStock} шт.)`
                          : `В корзине уже ${inCartQty} шт. (можно сразу добавить ещё ${effectiveQuantity} шт.)`}
                    </p>
                  )}
                </div>

                {unitPrice > 0 && (
                  <div className="text-right">
                    <span className="block text-xs font-semibold text-[#475569]">
                      Итого ({effectiveQuantity} шт.):
                    </span>
                    <span className="font-mono-num text-2xl font-extrabold text-[#E11D48]">
                      {estimate ? "от " : ""}
                      {formatRub(unitPrice * effectiveQuantity)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {isOutOfStock ? (
              <form
                id="pdp-waitlist-form"
                onSubmit={handleWaitlistSubmit}
                className="rounded-2xl border-2 border-[#0F172A]/15 bg-[#FAF7F2] p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-center gap-2 font-display text-sm sm:text-base font-extrabold text-[#0F172A]">
                  <Bell className="h-4 w-4 text-[#FF6A00]" />
                  <span>Уведомить о поступлении в ТРК «Галерея»</span>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={wlName}
                    onChange={(e) => setWlName(e.target.value)}
                    placeholder="Ваше имя *"
                    aria-label="Имя для листа ожидания"
                    className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3.5 text-sm text-[#0F172A]"
                  />
                  <input
                    type="text"
                    required
                    minLength={5}
                    maxLength={80}
                    value={wlContact}
                    onChange={(e) => setWlContact(e.target.value)}
                    placeholder="Телефон или @telegram *"
                    aria-label="Контакт для листа ожидания"
                    className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3.5 text-sm text-[#0F172A]"
                  />
                </div>
                <div className="hidden" aria-hidden="true">
                  <input
                    type="text"
                    name="website_hp"
                    tabIndex={-1}
                    autoComplete="off"
                    value={wlHp}
                    onChange={(e) => setWlHp(e.target.value)}
                  />
                </div>
                <label className="flex cursor-pointer items-start gap-2 text-xs text-[#475569]">
                  <input
                    type="checkbox"
                    checked={wlConsent}
                    onChange={(e) => setWlConsent(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#E11D48]"
                  />
                  <span>
                    Даю{" "}
                    <Link href="/consent" className="font-bold text-[#E11D48] underline">
                      согласие на обработку ПДн
                    </Link>{" "}
                    по{" "}
                    <Link href="/privacy" className="font-bold text-[#0F766E] underline">
                      политике 152-ФЗ
                    </Link>
                  </span>
                </label>
                {wlNotice && (
                  <div
                    role="status"
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                      wlNotice.type === "ok"
                        ? "border-emerald-300 bg-emerald-50 text-emerald-950"
                        : "border-rose-300 bg-rose-50 text-rose-950"
                    }`}
                  >
                    {wlNotice.text}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={wlSubmitting || !wlConsent}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#FF6A00] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                >
                  <Bell className="h-4 w-4 shrink-0" />
                  <span>{wlSubmitting ? "Сохраняем..." : "Сообщить о завозе"}</span>
                </button>
              </form>
            ) : (
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={isFullyInCart}
                  onClick={handleAddToCart}
                  className={`inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-6 py-3.5 text-sm sm:text-base font-extrabold text-white shadow-sm transition-colors disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-600 disabled:shadow-none ${
                    addedFeedback
                      ? "bg-[#0F766E]"
                      : "bg-[#E11D48] hover:bg-[#BE123C]"
                  }`}
                >
                  <ShoppingBag className="h-5 w-5 shrink-0" />
                  <span>
                    {isFullyInCart
                      ? `Весь остаток уже в корзине (${inCartQty} шт.)`
                      : addedFeedback
                        ? "Добавлено в корзину!"
                        : "Добавить в корзину"}
                  </span>
                </button>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => setQuickOrderOpen(true)}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-white px-3.5 py-2 text-xs sm:text-sm font-bold text-[#0F172A] transition-colors hover:border-[#FF6A00] hover:text-[#EA580C]"
                  >
                    <Zap className="h-4 w-4 shrink-0 text-[#FF6A00]" />
                    <span>Купить в 1 клик</span>
                  </button>

                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-white px-3.5 py-2 text-xs sm:text-sm font-bold text-[#0F172A] transition-colors hover:border-[#0F766E] hover:text-[#0F766E]"
                  >
                    <MessageCircle className="h-4 w-4 shrink-0 text-[#0F766E]" />
                    <span>WhatsApp</span>
                  </a>

                  <button
                    type="button"
                    onClick={() =>
                      toggleFavorite({
                        kind: "product",
                        itemId: product.id,
                        title: product.title,
                        shortLabel: product.shortLabel,
                        imageUrl: product.imageUrl,
                        priceDisplay: product.priceDisplay,
                        unitPrice,
                        priceIsEstimate: estimate,
                        categoryLabel,
                        href: `/product/${product.id}`,
                      })
                    }
                    aria-pressed={favorited}
                    aria-label={
                      favorited
                        ? `Убрать из избранного: ${product.title}`
                        : `Сохранить в избранное: ${product.title}`
                    }
                    className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-bold transition-colors ${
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
            )}

            {addedFeedback && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm font-semibold text-emerald-950">
                <span>Товар добавлен в корзину заказа.</span>
                <div className="flex items-center gap-3">
                  <Link href="/cart" className="font-bold text-[#0F766E] underline">
                    Открыть корзину
                  </Link>
                  <Link href="/checkout" className="font-bold text-[#E11D48] underline">
                    Оформить заказ →
                  </Link>
                </div>
              </div>
            )}

            <p className="text-xs leading-relaxed text-[#64748B]">
              Информация о товарах и ценах носит справочный характер до
              подтверждения наличия в зале продавцом-консультантом.{" "}
              <Link href="/offer" className="underline hover:text-[#E11D48]">
                Публичная оферта и условия возврата
              </Link>
              .
            </p>
          </div>
        </div>

        {complementaryProducts.length > 0 && (
          <div className="mt-10 rounded-3xl border border-[#E7E0D6] bg-white p-5 sm:p-7 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F172A]">
                  С этим часто покупают
                </h2>
                <p className="text-xs sm:text-sm text-[#475569]">
                  Соберите идеальный подарок
                </p>
              </div>
              <Link
                href="/box-builder"
                className="text-xs sm:text-sm font-bold text-[#E11D48] hover:underline"
              >
                Конструктор бокса →
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {complementaryProducts.map((item) => (
                <ProductCard key={`comp-${item.id}`} product={item} settings={settings} />
              ))}
            </div>
          </div>
        )}

        <ItemEngagementSection
          targetKind="product"
          targetId={product.id}
          targetTitle={product.shortLabel}
          initialStats={engagement.ratingStats}
          initialReviews={engagement.reviews}
          initialQuestions={engagement.questions}
        />

        {relatedProducts.length > 0 && (
          <div className="mt-12 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F172A]">
                Похожие подарки из этой категории
              </h2>
              <Link
                href={`/catalog/${product.category}`}
                className="text-sm font-bold text-[#E11D48] hover:underline"
              >
                Смотреть все →
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {relatedProducts.map((item) => (
                <ProductCard key={item.id} product={item} settings={settings} />
              ))}
            </div>
          </div>
        )}

        <RecentlyViewedStrip excludeId={product.id} />
      </div>

      {!drawerOpen && !quickOrderOpen && (
        <div
          data-mobile-pdp-bar="true"
          className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-[#E7E0D6] bg-white/95 px-4 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur-md lg:hidden"
        >
          <div className="min-w-0">
            <div className="whitespace-nowrap font-mono-num text-lg font-extrabold leading-tight text-[#E11D48]">
              {unitPrice > 0
                ? formatRub(unitPrice * effectiveQuantity)
                : product.priceDisplay}
            </div>
            <div className="truncate text-xs font-semibold text-[#475569]">
              {isOutOfStock ? "Нет в наличии" : `${effectiveQuantity} шт.`}
            </div>
          </div>
          {isOutOfStock ? (
            <button
              type="button"
              onClick={() => {
                const el = document.getElementById("pdp-waitlist-form");
                el?.scrollIntoView({ behavior: "smooth", block: "center" });
              }}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2 text-xs sm:text-sm font-bold text-white"
            >
              <Bell className="h-4 w-4 shrink-0" />
              <span>Сообщить о завозе</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isFullyInCart}
              onClick={handleAddToCart}
              className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl px-5 py-2 text-sm font-extrabold text-white transition-colors disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-600 ${
                addedFeedback
                  ? "bg-[#0F766E]"
                  : "bg-[#E11D48] hover:bg-[#BE123C]"
              }`}
            >
              <ShoppingBag className="h-4 w-4 shrink-0" />
              <span>
                {isFullyInCart
                  ? "В корзине"
                  : addedFeedback
                    ? "Добавлено!"
                    : "В корзину"}
              </span>
            </button>
          )}
        </div>
      )}

      <QuickOrderModal
        open={quickOrderOpen}
        onClose={() => setQuickOrderOpen(false)}
        item={{
          kind: "product",
          itemId: product.id,
          title: product.title,
          shortLabel: product.shortLabel,
          variantId: activeVariant?.id,
          variantLabel: activeVariant ? activeVariant.label : wrapOption,
          quantity,
          unitPrice,
          priceIsEstimate: estimate,
          customText: buildCombinedNote() || undefined,
        }}
      />
    </section>
  );
}
