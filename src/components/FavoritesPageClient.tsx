"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Heart, Sparkles, Trash2 } from "lucide-react";
import { SafeImage } from "@/components/BrandLogo";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { CartQuantityButton } from "@/components/CartQuantityButton";
import { useCart } from "@/components/CartProvider";
import type { ShopSettings } from "@/types/cms";

interface FavoritesPageClientProps {
  settings: ShopSettings;
  stockByProductId?: Record<string, { inStock: boolean; stockQty?: number }>;
}

/**
 * Standalone /favorites wishlist page synchronized with localStorage & customer cloud cart.
 */
export function FavoritesPageClient({
  settings: _settings,
  stockByProductId = {},
}: FavoritesPageClientProps) {
  void _settings;
  const { favorites, toggleFavorite, clearFavorites } = useCart();

  return (
    <section className="py-8 sm:py-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
        <Breadcrumbs items={[{ label: "Избранное" }]} />

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
              Избранное ({favorites.length})
            </h1>
            <p className="text-sm text-[#475569]">
              Сохранённые подарки и услуги студии печати
            </p>
          </div>

          {favorites.length > 0 && (
            <button
              type="button"
              onClick={clearFavorites}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-white px-4 py-2 text-xs sm:text-sm font-bold text-[#475569] transition-colors hover:border-[#E11D48] hover:text-[#E11D48]"
            >
              <Trash2 className="h-4 w-4 shrink-0" />
              <span>Очистить список</span>
            </button>
          )}
        </div>

        {favorites.length === 0 ? (
          <div className="rounded-3xl border border-[#E7E0D6] bg-white p-8 sm:p-12 text-center space-y-4 shadow-xs">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-[#E11D48]">
              <Heart className="h-7 w-7" />
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F172A]">
              В избранном пока пусто
            </h2>
            <p className="mx-auto max-w-md text-sm sm:text-base text-[#475569]">
              Нажимайте на сердечко в правом верхнем углу карточек товаров и услуг
              печати, чтобы сохранить понравившиеся подарки и вернуться к ним позже.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                href="/catalog"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#E11D48] px-6 py-3 text-sm font-bold text-white hover:bg-[#BE123C]"
              >
                <span>Перейти в каталог подарков</span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </Link>
              <Link
                href="/services"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] px-6 py-3 text-sm font-bold text-[#0F172A] hover:border-[#0F172A] hover:bg-white"
              >
                <Sparkles className="h-4 w-4 shrink-0 text-[#FF6A00]" />
                <span>Услуги фотопечати</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {favorites.map((fav) => {
              const prodStock =
                fav.kind === "product" ? stockByProductId[fav.itemId] : undefined;
              const isOutOfStock =
                fav.kind === "product" && prodStock && !prodStock.inStock;
              const maxQty =
                fav.kind === "product" &&
                prodStock &&
                typeof prodStock.stockQty === "number" &&
                prodStock.stockQty > 0
                  ? prodStock.stockQty
                  : undefined;

              return (
                <article
                  key={fav.key}
                  className="flex flex-col overflow-hidden rounded-2xl border border-[#E7E0D6] bg-white shadow-xs transition-shadow hover:shadow-md"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F3EDE2]">
                    <Link href={fav.href} className="block h-full w-full">
                      <SafeImage
                        src={fav.imageUrl}
                        alt={fav.title}
                        labelFallback={fav.shortLabel}
                        className="object-cover"
                      />
                    </Link>
                    <button
                      type="button"
                      onClick={() =>
                        toggleFavorite({
                          kind: fav.kind,
                          itemId: fav.itemId,
                          title: fav.title,
                          shortLabel: fav.shortLabel,
                          imageUrl: fav.imageUrl,
                          priceDisplay: fav.priceDisplay,
                          unitPrice: fav.unitPrice,
                          priceIsEstimate: fav.priceIsEstimate,
                          wholesaleEligible: fav.wholesaleEligible,
                          categoryLabel: fav.categoryLabel,
                          href: fav.href,
                        })
                      }
                      aria-label={`Убрать из избранного: ${fav.title}`}
                      className="absolute right-2.5 top-2.5 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#E11D48] bg-rose-50 text-[#E11D48] shadow-xs"
                    >
                      <Heart className="h-4 w-4 fill-current" />
                    </button>
                  </div>

                  <div className="flex flex-1 flex-col p-4">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      {fav.categoryLabel}
                    </span>
                    <h2 className="mt-1 font-display text-sm sm:text-base font-bold leading-snug text-[#0F172A]">
                      <Link href={fav.href} className="hover:text-[#E11D48]">
                        {fav.title}
                      </Link>
                    </h2>
                    <div className="mt-1.5 font-mono-num text-sm font-extrabold text-[#E11D48]">
                      {fav.priceDisplay}
                    </div>

                    <div className="mt-auto flex flex-col gap-2.5 pt-4">
                      {!isOutOfStock && (
                        <CartQuantityButton
                          addInput={{
                            kind: fav.kind,
                            itemId: fav.itemId,
                            title: fav.title,
                            shortLabel: fav.shortLabel,
                            imageUrl: fav.imageUrl,
                            priceDisplay: fav.priceDisplay,
                            unitPrice: fav.unitPrice,
                            priceIsEstimate: fav.priceIsEstimate,
                            variantMode: fav.kind === "service" ? "order" : undefined,
                            variantLabel:
                              fav.kind === "service"
                                ? "На заказ с вашим фото"
                                : "Готовый товар из зала",
                            ...(maxQty !== undefined ? { maxQty } : {}),
                            wholesaleEligible: fav.wholesaleEligible,
                            href: fav.href,
                          }}
                          addLabel="В корзину"
                          idleClassName="bg-[#E11D48] text-white shadow-xs hover:bg-[#BE123C]"
                          className="w-full"
                        />
                      )}
                      <Link
                        href={fav.href}
                        className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#0F172A]/20 bg-[#FAF7F2] px-4 py-2.5 text-sm font-bold text-[#0F172A] transition-colors hover:border-[#0F172A] hover:bg-white"
                      >
                        <span>
                          {isOutOfStock ? "Уведомить о завозе" : "Подробнее"}
                        </span>
                        <ArrowRight className="h-4 w-4 shrink-0" />
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
