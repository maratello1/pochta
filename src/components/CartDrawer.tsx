"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Heart,
  Minus,
  Percent,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { SafeImage } from "@/components/BrandLogo";
import { CartQtyInput } from "@/components/CartQuantityButton";
import { useCart } from "@/components/CartProvider";
import { SlidingTabs } from "@/components/SlidingTabs";
import { INITIAL_STORE_DB } from "@/data/initial-data";
import { IS_STATIC_EXPORT } from "@/lib/asset-path";
import { extractBasePrice, formatRub, isPriceEstimate } from "@/lib/catalog";
import { isSafeImageDataUrl } from "@/lib/mockup";
import type { ProductItem, ServiceItem, ShopSettings } from "@/types/cms";

interface CartDrawerProps {
  settings: ShopSettings;
}

/**
 * Accessible slide-over mini-cart & saved favorites drawer with Backdrop tap-to-close,
 * Escape dismiss, dvh viewport ergonomics, and lazy live CMS image hydration.
 */
export function CartDrawer({ settings }: CartDrawerProps) {
  const pathname = usePathname() || "/";
  const {
    items,
    totalCount,
    updateQuantity,
    removeItem,
    favorites,
    favoritesCount,
    toggleFavorite,
    addItem,
    drawerOpen,
    drawerTab,
    openDrawer,
    closeDrawer,
    setDrawerTab,
    lastAddedNotice,
    dismissAddedNotice,
    getLinePricing,
    getTotals,
  } = useCart();

  const [imageByItemId, setImageByItemId] = useState<Record<string, string>>({});
  const [upsellItems, setUpsellItems] = useState<ProductItem[]>([]);

  useEffect(() => {
    if (!drawerOpen || items.length === 0) return;
    let cancelled = false;
    const first = items[0];
    const exclude = items
      .filter((i) => i.kind === "product")
      .map((i) => i.itemId)
      .join(",");

    fetch(
      `/api/recommendations?kind=${encodeURIComponent(first.kind)}&id=${encodeURIComponent(first.itemId)}&exclude=${encodeURIComponent(exclude)}`,
      { cache: "no-store" }
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { ok?: boolean; items?: ProductItem[] } | null) => {
        if (!cancelled && payload?.ok && Array.isArray(payload.items)) {
          setUpsellItems(payload.items.slice(0, 2));
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [drawerOpen, items]);

  useEffect(() => {
    if (!drawerOpen || Object.keys(imageByItemId).length > 0) return;
    let cancelled = false;

    if (IS_STATIC_EXPORT) {
      const t = window.setTimeout(() => {
        const map: Record<string, string> = {};
        for (const srv of INITIAL_STORE_DB.services) {
          if (srv.imageUrl) map[srv.id] = srv.imageUrl;
        }
        for (const prod of INITIAL_STORE_DB.products) {
          if (prod.imageUrl) map[prod.id] = prod.imageUrl;
        }
        setImageByItemId(map);
      }, 0);
      return () => window.clearTimeout(t);
    }

    fetch("/api/cms")
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            services?: ServiceItem[];
            products?: ProductItem[];
          } | null
        ) => {
          if (cancelled || !data) return;
          const map: Record<string, string> = {};
          for (const srv of data.services ?? []) {
            if (srv.imageUrl) map[srv.id] = srv.imageUrl;
          }
          for (const prod of data.products ?? []) {
            if (prod.imageUrl) map[prod.id] = prod.imageUrl;
          }
          setImageByItemId(map);
        }
      )
      .catch(() => {
        // Fallback smoothly to stored cart/favorite item thumbnails
      });

    return () => {
      cancelled = true;
    };
  }, [drawerOpen, imageByItemId]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeDrawer();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen, closeDrawer]);

  const totals = getTotals(settings.discountPercent);
  const suppressToast =
    drawerOpen || pathname === "/cart" || pathname === "/checkout";

  return (
    <>
      {!suppressToast && lastAddedNotice && (
        <div
          key={lastAddedNotice.id}
          data-cart-toast="true"
          role="status"
          aria-live="polite"
          className="toast-spring-enter fixed bottom-20 lg:bottom-6 right-4 left-4 sm:left-auto sm:w-auto sm:max-w-[calc(100vw-2rem)] z-50 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-[#111318] px-3.5 py-3 text-white shadow-2xl"
        >
          <div className="flex min-w-[140px] flex-1 items-center gap-3">
            <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-slate-800">
              <SafeImage
                src={imageByItemId[lastAddedNotice.itemId] ?? lastAddedNotice.imageUrl}
                alt={lastAddedNotice.shortLabel}
                labelFallback={lastAddedNotice.shortLabel}
                className="object-cover"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-xs font-bold text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>В корзине</span>
              </div>
              <div className="truncate text-sm font-semibold text-white">
                {lastAddedNotice.shortLabel}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => openDrawer("cart")}
              className="inline-flex min-h-[44px] items-center rounded-xl bg-white/10 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-white/20"
            >
              Корзина ({totalCount})
            </button>
            <Link
              href="/checkout"
              onClick={dismissAddedNotice}
              className="inline-flex min-h-[44px] items-center rounded-xl bg-[#E11D48] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#BE123C]"
            >
              Оформить
            </Link>
            <button
              type="button"
              onClick={dismissAddedNotice}
              aria-label="Скрыть уведомление"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Мини-корзина и избранное"
        >
          <div
            className="fixed inset-0 bg-[#111318]/60 backdrop-blur-xs"
            onClick={closeDrawer}
            aria-hidden="true"
          />

          <div className="drawer-enter relative z-10 flex h-[100dvh] w-full max-w-md flex-col bg-[#F4F5F7] shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-[#E4E7EC] bg-white px-4 py-3 sm:px-5">
              <SlidingTabs<"cart" | "favorites">
                ariaLabel="Вкладки корзины и избранного"
                value={drawerTab}
                onChange={setDrawerTab}
                className="flex-1 bg-[#F4F5F7] border-[#E4E7EC]"
                fullWidth
                options={[
                  {
                    id: "cart",
                    activeTone: "rose",
                    label: (
                      <>
                        <ShoppingBag className="h-4 w-4 shrink-0" />
                        <span>Корзина ({totalCount})</span>
                      </>
                    ),
                  },
                  {
                    id: "favorites",
                    activeTone: "dark",
                    label: (
                      <>
                        <Heart className="h-4 w-4 shrink-0" />
                        <span>Избранное ({favoritesCount})</span>
                      </>
                    ),
                  },
                ]}
              />

              <button
                type="button"
                onClick={closeDrawer}
                aria-label="Закрыть панель"
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-[#E4E7EC] bg-[#F4F5F7] text-[#111318] hover:border-[#E11D48]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
              {drawerTab === "cart" ? (
                items.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#E4E7EC] bg-white p-6 text-center space-y-3">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-[#E11D48]">
                      <ShoppingBag className="h-6 w-6" />
                    </div>
                    <h2 className="font-display text-lg font-extrabold text-[#111318]">
                      Корзина пока пуста
                    </h2>
                    <p className="text-xs sm:text-sm text-[#525866]">
                      Добавьте готовые подарки из наличия или создайте кружку,
                      футболку и брелок со своим фото.
                    </p>
                    <div className="flex flex-col gap-2 pt-2">
                      <Link
                        href="/catalog"
                        onClick={closeDrawer}
                        className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#E11D48] px-4 py-2 text-xs sm:text-sm font-bold text-white"
                      >
                        Открыть каталог подарков
                      </Link>
                      <Link
                        href="/services"
                        onClick={closeDrawer}
                        className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#E4E7EC] bg-[#F4F5F7] px-4 py-2 text-xs sm:text-sm font-bold text-[#111318]"
                      >
                        Перейти в студию печати
                      </Link>
                    </div>
                  </div>
                ) : (
                  items.map((item) => {
                    const { lineBase, lineFinal, wholesaleApplied } =
                      getLinePricing(item, settings.discountPercent);
                    return (
                      <article
                        key={item.key}
                        className="flex gap-3 rounded-2xl border border-[#E4E7EC] bg-white p-3 shadow-2xs"
                      >
                        <Link
                          href={item.href}
                          onClick={closeDrawer}
                          className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-[#E4E7EC] bg-[#F4F5F7]"
                        >
                          <SafeImage
                            src={imageByItemId[item.itemId] ?? item.imageUrl}
                            alt={item.title}
                            labelFallback={item.shortLabel}
                            className="object-cover"
                          />
                        </Link>

                        <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
                          <div>
                            <Link
                              href={item.href}
                              onClick={closeDrawer}
                              className="block font-display text-xs sm:text-sm font-bold leading-snug text-[#111318] hover:text-[#E11D48]"
                            >
                              {item.shortLabel}
                            </Link>
                            <div className="text-[11px] text-[#525866]">
                              {item.variantLabel}
                            </div>
                            {isSafeImageDataUrl(item.customPhotoDataUrl) && (
                              <div className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-[#F4F5F7] px-2 py-0.5 text-[11px] font-semibold text-[#0F766E]">
                                <Sparkles className="h-3 w-3 shrink-0" />
                                <span className="max-w-[140px] truncate">
                                  {item.customPhotoName || "Макет"}
                                </span>
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  updateQuantity(item.key, item.quantity - 1)
                                }
                                aria-label={`Уменьшить ${item.shortLabel}`}
                                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E4E7EC] bg-[#F4F5F7] text-[#111318] hover:border-[#E11D48]"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <CartQtyInput
                                value={item.quantity}
                                min={0}
                                max={item.maxQty ?? 500}
                                ariaLabel={`Количество для ${item.shortLabel}`}
                                onCommit={(next) => updateQuantity(item.key, next)}
                                className="min-h-[44px] w-11 rounded-xl border border-[#E4E7EC] bg-white px-1 text-center font-mono-num text-xs font-extrabold text-[#111318] focus:border-[#E11D48] focus:outline-none"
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
                                aria-label={`Увеличить ${item.shortLabel}`}
                                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E4E7EC] bg-[#F4F5F7] text-[#111318] hover:border-[#E11D48] disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <div className="flex items-center gap-2">
                              <div className="text-right">
                                {wholesaleApplied && (
                                  <div className="font-mono-num text-[11px] text-[#64748B] line-through">
                                    {formatRub(lineBase)}
                                  </div>
                                )}
                                <div className="font-mono-num text-sm font-extrabold text-[#E11D48]">
                                  {item.unitPrice > 0
                                    ? formatRub(lineFinal)
                                    : "По запросу"}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => removeItem(item.key)}
                                aria-label={`Удалить ${item.shortLabel}`}
                                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-[#E11D48] hover:bg-rose-100"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {item.kind === "service" &&
                            item.wholesaleEligible &&
                            !wholesaleApplied && (
                              <div className="space-y-1 pt-0.5">
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E4E7EC]">
                                  <div
                                    className="h-full rounded-full bg-[#0F766E] transition-[width] duration-300"
                                    style={{
                                      width: `${Math.min(100, Math.round((item.quantity / 10) * 100))}%`,
                                    }}
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={() => updateQuantity(item.key, 10)}
                                  className="inline-flex min-h-[44px] items-center gap-1.5 self-start rounded-xl border border-[#0F766E]/25 bg-emerald-50/70 px-3 py-1.5 text-left text-[11px] font-bold text-[#0F766E] hover:border-[#0F766E]"
                                >
                                  <Percent className="h-3.5 w-3.5 shrink-0" />
                                  <span>
                                    Ещё {Math.max(1, 10 - item.quantity)} шт. до скидки −
                                    {settings.discountPercent}% (10 шт.)
                                  </span>
                                </button>
                              </div>
                            )}
                        </div>
                      </article>
                    );
                  })
                )
              ) : favorites.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#E4E7EC] bg-white p-6 text-center space-y-3">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-[#E11D48]">
                    <Heart className="h-6 w-6" />
                  </div>
                  <h2 className="font-display text-lg font-extrabold text-[#111318]">
                    В избранном пока пусто
                  </h2>
                  <p className="text-xs sm:text-sm text-[#525866]">
                    Нажмите на сердечко у любого подарка или услуги печати, чтобы
                    сохранить идеи для сравнения.
                  </p>
                </div>
              ) : (
                favorites.map((fav) => (
                  <article
                    key={fav.key}
                    className="flex gap-3 rounded-2xl border border-[#E4E7EC] bg-white p-3 shadow-2xs"
                  >
                    <Link
                      href={fav.href}
                      onClick={closeDrawer}
                      className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-[#E4E7EC] bg-[#F4F5F7]"
                    >
                      <SafeImage
                        src={imageByItemId[fav.itemId] ?? fav.imageUrl}
                        alt={fav.title}
                        labelFallback={fav.shortLabel}
                        className="object-cover"
                      />
                    </Link>

                    <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#E11D48]">
                          {fav.categoryLabel}
                        </span>
                        <Link
                          href={fav.href}
                          onClick={closeDrawer}
                          className="block font-display text-xs sm:text-sm font-bold leading-snug text-[#111318] hover:text-[#E11D48]"
                        >
                          {fav.shortLabel}
                        </Link>
                        <div className="font-mono-num text-xs font-extrabold text-[#111318]">
                          {fav.priceDisplay}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            addItem({
                              kind: fav.kind,
                              itemId: fav.itemId,
                              title: fav.title,
                              shortLabel: fav.shortLabel,
                              imageUrl: imageByItemId[fav.itemId] ?? fav.imageUrl,
                              priceDisplay: fav.priceDisplay,
                              unitPrice: fav.unitPrice,
                              priceIsEstimate: fav.priceIsEstimate,
                              variantMode:
                                fav.kind === "service" ? "order" : undefined,
                              variantLabel:
                                fav.kind === "service"
                                  ? "На заказ с вашим фото/текстом"
                                  : "Готовый товар из зала",
                              quantity: 1,
                              wholesaleEligible: fav.wholesaleEligible,
                              href: fav.href,
                            });
                            setDrawerTab("cart");
                          }}
                          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#E11D48] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#BE123C]"
                        >
                          <ShoppingBag className="h-3.5 w-3.5 shrink-0" />
                          <span>В корзину</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleFavorite(fav)}
                          aria-label={`Удалить из избранного: ${fav.shortLabel}`}
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-[#E11D48] hover:bg-rose-100"
                        >
                          <Heart className="h-4 w-4 fill-current" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))
              )}
            </div>

            {drawerTab === "cart" && items.length > 0 && (
              <div className="border-t border-[#E4E7EC] bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-3">
                {upsellItems.length > 0 && (
                  <div className="space-y-1.5 rounded-2xl border border-[#E4E7EC] bg-[#F4F5F7] p-2.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#FF6A00]">
                      Добавить к подарку в 1 клик
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {upsellItems.map((up) => {
                        const upPrice = extractBasePrice(up.priceDisplay) ?? 0;
                        return (
                          <button
                            key={up.id}
                            type="button"
                            onClick={() =>
                              addItem({
                                kind: "product",
                                itemId: up.id,
                                title: up.title,
                                shortLabel: up.shortLabel,
                                imageUrl: up.imageUrl,
                                priceDisplay: up.priceDisplay,
                                unitPrice: upPrice,
                                priceIsEstimate: isPriceEstimate(up.priceDisplay),
                                variantLabel: "Готовый товар из зала",
                                quantity: 1,
                                href: `/product/${up.id}`,
                              })
                            }
                            className="flex min-h-[44px] items-center justify-between gap-1.5 rounded-xl border border-[#E4E7EC] bg-white px-2.5 py-1.5 text-left text-[11px] font-bold text-[#111318] hover:border-[#E11D48]"
                          >
                            <span className="truncate">{up.shortLabel}</span>
                            <span className="shrink-0 font-mono-num text-[#E11D48]">
                              +{up.priceDisplay}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="space-y-1.5 rounded-xl bg-[#F4F5F7] px-3 py-2 text-[11px]">
                  <div className="flex items-center justify-between gap-2 font-semibold text-[#0F766E]">
                    <span>
                      {totals.subtotal >= 3000
                        ? "Бесплатная доставка по Нальчику и упаковка!"
                        : totals.subtotal >= 1500
                          ? `Бесплатный пакет открыт · ещё ${formatRub(3000 - totals.subtotal)} до бесплатной доставки`
                          : `Ещё ${formatRub(1500 - totals.subtotal)} до подарочного пакета в бонус`}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E4E7EC]">
                    <div
                      className="h-full rounded-full bg-[#0F766E] transition-[width] duration-300"
                      style={{
                        width: `${Math.min(100, Math.round((totals.subtotal / 3000) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
                {totals.wholesaleSavings > 0 && (
                  <div className="flex items-center justify-between text-xs font-bold text-[#0F766E]">
                    <span>Оптовая экономия</span>
                    <span className="font-mono-num">
                      −{formatRub(totals.wholesaleSavings)}
                    </span>
                  </div>
                )}
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-bold text-[#111318]">
                    Итого ({totalCount} шт.)
                  </span>
                  <span className="font-mono-num text-xl font-extrabold text-[#E11D48]">
                    {totals.subtotal > 0
                      ? formatRub(totals.subtotal)
                      : "По запросу"}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Link
                    href="/cart"
                    onClick={closeDrawer}
                    className="inline-flex min-h-[46px] items-center justify-center rounded-xl border border-[#E4E7EC] bg-[#F4F5F7] px-4 py-2 text-xs sm:text-sm font-bold text-[#111318] hover:border-[#E11D48]"
                  >
                    Вся корзина
                  </Link>
                  <Link
                    href="/checkout"
                    onClick={closeDrawer}
                    className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-[#E11D48] px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#BE123C]"
                  >
                    <span>Оформить</span>
                    <ArrowRight className="h-4 w-4 shrink-0" />
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
