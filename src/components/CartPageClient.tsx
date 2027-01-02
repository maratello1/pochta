"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Gift,
  Minus,
  Percent,
  Plus,
  Share2,
  ShoppingBag,
  Sparkles,
  Trash2,
} from "lucide-react";
import { SafeImage } from "@/components/BrandLogo";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { CartProgressBanner } from "@/components/CartProgressBanner";
import { CartQtyInput } from "@/components/CartQuantityButton";
import { useCart, type AddToCartInput } from "@/components/CartProvider";
import { RecentlyViewedStrip } from "@/components/RecentlyViewedStrip";
import { INITIAL_STORE_DB } from "@/data/initial-data";
import { withBasePath } from "@/lib/asset-path";
import { decodeSharedCart, encodeSharedCart } from "@/lib/cart-share";
import {
  extractBasePrice,
  formatRub,
  isPriceEstimate,
} from "@/lib/catalog";
import { isSafeImageDataUrl } from "@/lib/mockup";
import type { ProductItem, ShopSettings } from "@/types/cms";

interface CartPageClientProps {
  settings: ShopSettings;
  imageByItemId?: Record<string, string>;
  addonProducts?: ProductItem[];
}

/**
 * Interactive multi-item shopping cart page combining ready-made hall gifts and print studio services.
 */
export function CartPageClient({
  settings,
  imageByItemId = {},
  addonProducts = [],
}: CartPageClientProps) {
  const {
    items,
    addItem,
    updateQuantity,
    removeItem,
    clearCart,
    getLinePricing,
    getTotals,
  } = useCart();

  const totals = getTotals(settings.discountPercent);
  const hasEligibleNonWholesaleService = items.some(
    (entry) =>
      entry.kind === "service" &&
      Boolean(entry.wholesaleEligible) &&
      entry.quantity < 10
  );
  const cartProductIds = new Set(
    items.filter((i) => i.kind === "product").map((i) => i.itemId)
  );
  const visibleAddons = addonProducts.filter((p) => !cartProductIds.has(p.id));
  const [sharedItems, setSharedItems] = useState<AddToCartInput[]>([]);
  const [shareCopied, setShareCopied] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("share");
    if (!token) return;
    const decoded = decodeSharedCart(token, INITIAL_STORE_DB);
    if (decoded.length === 0) return;
    const t = window.setTimeout(() => {
      setSharedItems(decoded);
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  async function handleShareCart() {
    if (items.length === 0) return;
    const token = encodeSharedCart(items);
    if (!token) return;
    const url = `${window.location.origin}${withBasePath("/cart")}?share=${encodeURIComponent(token)}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: "Корзина подарков — Почта Радости",
          url,
        });
        return;
      }
    } catch {
      // Fallback to clipboard copy
    }
    try {
      await navigator.clipboard.writeText(url);
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2200);
    } catch {
      window.prompt("Скопируйте ссылку на корзину:", url);
    }
  }

  function handleImportSharedCart() {
    for (const entry of sharedItems) {
      addItem(entry);
    }
    setSharedItems([]);
    window.history.replaceState({}, "", window.location.pathname);
  }

  const sharedSubtotal = sharedItems.reduce(
    (sum, it) => sum + it.unitPrice * (it.quantity ?? 1),
    0
  );

  return (
    <section className="py-8 sm:py-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Breadcrumbs items={[{ label: "Корзина заказов" }]} />

        {sharedItems.length > 0 && (
          <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-[#0F766E]/30 bg-emerald-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5 text-sm">
              <p className="font-bold text-[#0F172A]">
                Вам прислали подборку из {sharedItems.length} поз.
                {sharedSubtotal > 0 ? ` на сумму ${formatRub(sharedSubtotal)}` : ""}
              </p>
              <p className="text-xs text-[#475569]">
                {sharedItems.map((it) => `${it.shortLabel} (${it.quantity ?? 1} шт.)`).join(", ")}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <button
                type="button"
                onClick={handleImportSharedCart}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#0F766E] px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#0D9488]"
              >
                Добавить в корзину
              </button>
              <button
                type="button"
                onClick={() => {
                  setSharedItems([]);
                  window.history.replaceState({}, "", window.location.pathname);
                }}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-white px-3.5 py-2 text-xs sm:text-sm font-bold text-[#0F172A] hover:bg-[#EAE2D6]"
              >
                Скрыть
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-[#0F172A]">
              Корзина заказов
            </h1>
            <p className="mt-1 text-sm text-[#475569]">
              Здесь можно объединить готовые подарки из зала и индивидуальную
              фотопечать в одну заявку.
            </p>
          </div>

          {items.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleShareCart()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#F5F0E8] px-4 py-2 text-xs sm:text-sm font-bold text-[#0F172A] hover:bg-[#EAE2D6]"
              >
                {shareCopied ? (
                  <>
                    <Check className="h-4 w-4 shrink-0 text-[#0F766E]" />
                    <span className="text-[#0F766E]">Ссылка скопирована</span>
                  </>
                ) : (
                  <>
                    <Share2 className="h-4 w-4 shrink-0" />
                    <span>Поделиться корзиной</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={clearCart}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-2 text-xs sm:text-sm font-bold text-[#E11D48] hover:bg-rose-50"
              >
                <Trash2 className="h-4 w-4 shrink-0" />
                <span>Очистить корзину</span>
              </button>
            </div>
          )}
        </div>

        {items.length === 0 ? (
          <div className="mt-8 rounded-3xl border border-dashed border-[#E7E0D6] bg-white p-8 sm:p-12 text-center shadow-xs">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-50 text-[#E11D48]">
              <ShoppingBag className="h-8 w-8" />
            </div>
            <h2 className="mt-4 font-display text-xl sm:text-2xl font-extrabold text-[#0F172A]">
              Ваша корзина пока пуста
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-[#475569]">
              Добавьте подарки из наличия в ТРК «Галерея» или настройте кружку,
              футболку и сувенир с вашим фото.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                href="/catalog"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#E11D48] px-6 py-3 text-sm font-bold text-white hover:bg-[#BE123C]"
              >
                <Gift className="h-4 w-4 shrink-0" />
                <span>Открыть каталог подарков</span>
              </Link>
              <Link
                href="/services"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border-2 border-[#0F172A] bg-white px-6 py-3 text-sm font-bold text-[#0F172A] hover:bg-[#0F172A] hover:text-white"
              >
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>Выбрать печать на заказ</span>
              </Link>
              <Link
                href="/box-builder"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] px-6 py-3 text-sm font-bold text-[#0F172A] hover:border-[#E11D48] hover:text-[#E11D48]"
              >
                <Gift className="h-4 w-4 shrink-0 text-[#E11D48]" />
                <span>Собрать свой бокс</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="lg:col-span-8 space-y-4">
              {items.map((item) => {
                const { lineBase, lineFinal, wholesaleApplied } =
                  getLinePricing(item, settings.discountPercent);
                return (
                  <article
                    key={item.key}
                    className="flex flex-col gap-4 rounded-2xl border border-[#E7E0D6] bg-white p-4 sm:flex-row sm:items-center sm:p-5 shadow-xs"
                  >
                    <Link
                      href={item.href}
                      className="relative h-28 w-full shrink-0 overflow-hidden rounded-xl border border-[#E7E0D6] bg-[#F3EDE2] sm:h-24 sm:w-32"
                    >
                      <SafeImage
                        src={imageByItemId[item.itemId] ?? item.imageUrl}
                        alt={item.title}
                        labelFallback={item.shortLabel}
                        className="object-cover"
                      />
                    </Link>

                    <div className="flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            item.kind === "service"
                              ? "bg-rose-50 text-[#E11D48]"
                              : "bg-amber-100 text-amber-900"
                          }`}
                        >
                          {item.kind === "service"
                            ? "Услуга печати"
                            : "Подарок из зала"}
                        </span>
                        <span className="text-xs font-medium text-[#475569]">
                          {item.variantLabel}
                        </span>
                      </div>

                      <h2 className="font-display text-sm sm:text-base font-bold text-[#0F172A]">
                        <Link href={item.href} className="hover:text-[#E11D48]">
                          {item.title}
                        </Link>
                      </h2>

                      {item.customText && (
                        <p className="text-xs text-[#475569]">
                          Комментарий / текст: «{item.customText}»
                        </p>
                      )}
                      {isSafeImageDataUrl(item.customPhotoDataUrl) && (
                        <div className="mt-1 inline-flex items-center gap-2.5 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-2.5 py-1.5">
                          <div
                            role="img"
                            aria-label={item.customPhotoName || "Макет покупателя"}
                            className="h-10 w-10 shrink-0 rounded-lg border border-[#E7E0D6] bg-white bg-cover bg-center"
                            style={{
                              backgroundImage: `url("${item.customPhotoDataUrl}")`,
                            }}
                          />
                          <div className="min-w-0 text-[11px] leading-tight">
                            <div className="font-bold text-[#0F766E]">
                              Ваш макет прикреплён
                            </div>
                            <div className="max-w-[190px] truncate text-[#475569]">
                              {item.customPhotoName || "photo.jpg"}
                            </div>
                          </div>
                        </div>
                      )}

                      {item.kind === "service" &&
                        item.wholesaleEligible &&
                        !wholesaleApplied && (
                          <div className="mt-1.5 space-y-1.5">
                            <div
                              data-progress-track="true"
                              role="progressbar"
                              aria-label={`Прогресс до оптовой скидки для ${item.shortLabel}`}
                              aria-valuemin={0}
                              aria-valuemax={10}
                              aria-valuenow={Math.min(10, item.quantity)}
                              className="h-1.5 w-full max-w-[240px] overflow-hidden rounded-full bg-[#E7E0D6]"
                            >
                              <div
                                data-progress-fill="true"
                                className="h-full rounded-full bg-[#0F766E] transition-[width] duration-300"
                                style={{
                                  width: `${Math.min(100, Math.round((item.quantity / 10) * 100))}%`,
                                }}
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.key, 10)}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#0F766E]/25 bg-emerald-50/70 px-3 py-1.5 text-left text-xs font-bold text-[#0F766E] hover:border-[#0F766E]"
                            >
                              <Percent className="h-3.5 w-3.5 shrink-0" />
                              <span>
                                Ещё {Math.max(1, 10 - item.quantity)} шт. до скидки −
                                {settings.discountPercent}%
                                {item.unitPrice > 0
                                  ? ` (экономия ${formatRub(
                                      Math.round(
                                        item.unitPrice *
                                          10 *
                                          (settings.discountPercent / 100)
                                      )
                                    )})`
                                  : " (выбрать 10 шт.)"}
                              </span>
                            </button>
                          </div>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4 sm:flex-col sm:items-end">
                      <div className="text-right">
                        {wholesaleApplied && (
                          <div className="font-mono-num text-xs font-semibold text-[#64748B] line-through">
                            {formatRub(lineBase)}
                          </div>
                        )}
                        <div className="font-mono-num text-base sm:text-lg font-extrabold text-[#E11D48]">
                          {item.unitPrice > 0
                            ? `${item.priceIsEstimate ? "от " : ""}${formatRub(lineFinal)}`
                            : "Уточнить в зале"}
                        </div>
                        {wholesaleApplied && (
                          <span className="text-[11px] font-bold text-[#0F766E]">
                            Опт −{settings.discountPercent}%
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            updateQuantity(item.key, item.quantity - 1)
                          }
                          aria-label={`Уменьшить количество: ${item.title}`}
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#E11D48]"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <CartQtyInput
                          value={item.quantity}
                          min={0}
                          max={item.maxQty ?? 500}
                          ariaLabel={`Количество для ${item.title}`}
                          onCommit={(next) => updateQuantity(item.key, next)}
                          className="min-h-[44px] w-14 rounded-xl border border-[#E7E0D6] bg-white px-2 text-center font-mono-num text-sm font-extrabold text-[#0F172A] focus:border-[#E11D48] focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={
                            item.maxQty !== undefined &&
                            item.quantity >= item.maxQty
                          }
                          onClick={() =>
                            updateQuantity(item.key, item.quantity + 1)
                          }
                          aria-label={`Увеличить количество: ${item.title}`}
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#E11D48] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeItem(item.key)}
                          aria-label={`Удалить из корзины: ${item.title}`}
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-[#E11D48] hover:bg-rose-100"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            <aside className="lg:col-span-4">
              <div className="sticky top-24 rounded-3xl border border-[#E7E0D6] bg-white p-6 shadow-sm space-y-5">
                <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#0F172A]">
                  Итого по заказу
                </h2>

                <CartProgressBanner
                  subtotal={totals.subtotal}
                  wholesaleSavings={totals.wholesaleSavings}
                  discountPercent={settings.discountPercent}
                  hasEligibleNonWholesaleService={hasEligibleNonWholesaleService}
                />

                <dl className="space-y-2.5 border-y border-dashed border-[#E7E0D6] py-4 text-sm">
                  <div className="flex items-baseline justify-between gap-2">
                    <dt className="text-[#475569]">Позиций / единиц</dt>
                    <dd className="font-mono-num font-bold text-[#0F172A]">
                      {items.length} поз. · {totals.totalCount} шт.
                    </dd>
                  </div>
                  {totals.wholesaleSavings > 0 && (
                    <div className="flex items-baseline justify-between gap-2 text-[#0F766E]">
                      <dt className="font-semibold">Оптовая выгода</dt>
                      <dd className="font-mono-num font-extrabold">
                        −{formatRub(totals.wholesaleSavings)}
                      </dd>
                    </div>
                  )}
                  <div className="flex items-baseline justify-between gap-2 pt-1">
                    <dt className="font-bold text-[#0F172A]">Сумма</dt>
                    <dd className="font-mono-num text-2xl font-extrabold text-[#E11D48]">
                      {totals.subtotal > 0
                        ? formatRub(totals.subtotal)
                        : "По запросу"}
                    </dd>
                  </div>
                </dl>

                {totals.hasUnpricedItems && (
                  <p className="text-xs leading-relaxed text-[#475569]">
                    Некоторые позиции имеют цену «уточняйте в зале» — мастер
                    подскажет точную стоимость при подтверждении заявки.
                  </p>
                )}

                <Link
                  href="/checkout"
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#E11D48] px-6 py-3 text-sm sm:text-base font-bold text-white shadow-sm transition-colors hover:bg-[#BE123C]"
                >
                  <span>Перейти к оформлению</span>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </Link>

                <div className="flex flex-wrap justify-between gap-2 text-xs font-semibold text-[#475569]">
                  <Link href="/catalog" className="hover:text-[#E11D48]">
                    + Добавить подарок
                  </Link>
                  <Link href="/services" className="hover:text-[#E11D48]">
                    + Добавить печать
                  </Link>
                </div>
              </div>
            </aside>
          </div>
        )}

        {items.length > 0 && visibleAddons.length > 0 && (
          <div className="mt-10 rounded-3xl border border-[#E7E0D6] bg-white p-5 sm:p-7 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-mono-num text-xs font-bold uppercase tracking-wider text-[#E11D48]">
                  Дополнить подарочный бокс
                </span>
                <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#0F172A]">
                  С этим часто берут к заказу
                </h2>
              </div>
              <Link
                href="/catalog"
                className="text-xs sm:text-sm font-bold text-[#E11D48] hover:underline"
              >
                Весь каталог →
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {visibleAddons.map((addon) => {
                const addonPrice = extractBasePrice(addon.priceDisplay) ?? 0;
                const addonEstimate = isPriceEstimate(addon.priceDisplay);
                return (
                  <article
                    key={addon.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-3.5"
                  >
                    <div className="flex items-center gap-3">
                      <Link
                        href={`/product/${addon.id}`}
                        className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#E7E0D6] bg-white"
                      >
                        <SafeImage
                          src={addon.imageUrl}
                          alt={addon.title}
                          labelFallback={addon.shortLabel}
                          className="object-cover"
                        />
                      </Link>
                      <div className="min-w-0">
                        <Link
                          href={`/product/${addon.id}`}
                          className="block font-display text-xs sm:text-sm font-bold leading-snug text-[#0F172A] hover:text-[#E11D48]"
                        >
                          {addon.shortLabel}
                        </Link>
                        <div className="mt-0.5 font-mono-num text-xs font-extrabold text-[#E11D48]">
                          {addon.priceDisplay}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        addItem({
                          kind: "product",
                          itemId: addon.id,
                          title: addon.title,
                          shortLabel: addon.shortLabel,
                          imageUrl: addon.imageUrl,
                          priceDisplay: addon.priceDisplay,
                          unitPrice: addonPrice,
                          priceIsEstimate: addonEstimate,
                          variantLabel: "Готовый товар из зала",
                          quantity: 1,
                          href: `/product/${addon.id}`,
                        })
                      }
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#0F172A] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] transition-colors hover:bg-[#0F172A] hover:text-white"
                    >
                      <Plus className="h-3.5 w-3.5 shrink-0" />
                      <span>Добавить к заказу</span>
                    </button>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        <RecentlyViewedStrip />
      </div>
    </section>
  );
}
