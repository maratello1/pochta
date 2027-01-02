"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Bell, Check, Eye, Heart, Scale } from "lucide-react";
import { SafeImage } from "@/components/BrandLogo";
import { CartQuantityButton } from "@/components/CartQuantityButton";
import { useCart } from "@/components/CartProvider";
import {
  extractBasePrice,
  getProductCategoryLabel,
  isPriceEstimate,
} from "@/lib/catalog";
import type { ProductItem, ShopSettings } from "@/types/cms";

interface ProductCardProps {
  product: ProductItem;
  settings: ShopSettings;
  onQuickView?: () => void;
  isCompared?: boolean;
  onToggleCompare?: () => void;
}

/**
 * Reusable retail gift card linking to /product/[id] with a single primary cart CTA
 * and subtle photo overlay actions (wishlist + optional quick view / compare).
 */
export function ProductCard({
  product,
  settings: _settings,
  onQuickView,
  isCompared = false,
  onToggleCompare,
}: ProductCardProps) {
  void _settings;
  const { isFavorite, toggleFavorite } = useCart();

  const unitPrice = extractBasePrice(product.priceDisplay) ?? 0;
  const isEstimate = isPriceEstimate(product.priceDisplay);
  const favorited = isFavorite("product", product.id);
  const hasNumericStock =
    typeof product.stockQty === "number" && Number.isFinite(product.stockQty);
  const isOutOfStock = !product.inStock || product.stockQty === 0;
  const isLowStock =
    hasNumericStock && product.stockQty! > 0 && product.stockQty! <= 5;
  const stockBadgeLabel = isOutOfStock
    ? "Нет в наличии"
    : isLowStock
      ? `Осталось ${product.stockQty} шт.`
      : hasNumericStock
        ? `В наличии · ${product.stockQty} шт.`
        : "В наличии в зале";
  const overlayActionCount = (onQuickView ? 1 : 0) + (onToggleCompare ? 1 : 0);
  const bottomBadgePaddingClass =
    overlayActionCount === 2
      ? "pr-[104px]"
      : overlayActionCount === 1
        ? "pr-[54px]"
        : "";
  const categoryLabel = getProductCategoryLabel(product.category);
  const cartAddInput = {
    kind: "product" as const,
    itemId: product.id,
    title: product.title,
    shortLabel: product.shortLabel,
    imageUrl: product.imageUrl,
    priceDisplay: product.priceDisplay,
    unitPrice,
    priceIsEstimate: isEstimate,
    variantLabel: "Готовый товар из зала",
    ...(hasNumericStock && product.stockQty! > 0
      ? { maxQty: product.stockQty! }
      : {}),
    href: `/product/${product.id}`,
  };

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-[#E7E0D6] bg-white shadow-xs transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-[#E11D48]/40 hover:shadow-md">
      <div className="group relative aspect-[4/3] w-full overflow-hidden bg-[#F3EDE2]">
        <Link
          href={`/product/${product.id}`}
          className="block h-full w-full"
        >
          <SafeImage
            src={product.imageUrl}
            alt={product.title}
            labelFallback={product.shortLabel}
            className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
          <div
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent"
            aria-hidden="true"
          />
          {product.badge && (
            <div className="pointer-events-none absolute inset-x-3 top-3 pr-14">
              <span className="inline-flex rounded-full bg-[#FF6A00] px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm">
                {product.badge}
              </span>
            </div>
          )}
          <div
            className={`pointer-events-none absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 ${bottomBadgePaddingClass}`}
          >
            <span
              className={`inline-flex max-w-full items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold backdrop-blur-xs ${
                isOutOfStock
                  ? "bg-slate-900/90 text-slate-200"
                  : isLowStock
                    ? "bg-amber-500/95 text-slate-950"
                    : "bg-emerald-950/85 text-emerald-100"
              }`}
            >
              {!isOutOfStock && <Check className="h-3 w-3 shrink-0" />}
              <span className="truncate">{stockBadgeLabel}</span>
            </span>
          </div>
        </Link>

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
              priceIsEstimate: isEstimate,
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
          title={favorited ? "В избранном" : "В избранное"}
          className={`absolute right-2.5 top-2.5 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full border shadow-xs backdrop-blur-xs transition-colors ${
            favorited
              ? "border-[#E11D48] bg-rose-50 text-[#E11D48]"
              : "border-white/70 bg-white/90 text-[#0F172A] hover:border-[#E11D48] hover:text-[#E11D48]"
          }`}
        >
          <Heart className={`h-4 w-4 shrink-0 ${favorited ? "fill-current" : ""}`} />
        </button>

        {(onQuickView || onToggleCompare) && (
          <div className="absolute bottom-2.5 right-2.5 z-10 flex items-center gap-1.5">
            {onToggleCompare && (
              <button
                type="button"
                aria-pressed={isCompared}
                aria-label={
                  isCompared
                    ? `Убрать из сравнения: ${product.title}`
                    : `Добавить к сравнению: ${product.title}`
                }
                title={isCompared ? "В сравнении" : "Сравнить"}
                onClick={onToggleCompare}
                className={`inline-flex h-11 w-11 items-center justify-center rounded-full border shadow-xs backdrop-blur-xs transition-colors ${
                  isCompared
                    ? "border-[#0F172A] bg-[#0F172A] text-white"
                    : "border-white/70 bg-white/92 text-[#0F172A] hover:border-[#0F172A]"
                }`}
              >
                <Scale className="h-4 w-4 shrink-0" />
              </button>
            )}
            {onQuickView && (
              <button
                type="button"
                aria-label={`Быстрый просмотр: ${product.title}`}
                title="Быстрый просмотр"
                onClick={onQuickView}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/70 bg-white/92 text-[#0F172A] shadow-xs backdrop-blur-xs transition-colors hover:border-[#E11D48] hover:text-[#E11D48]"
              >
                <Eye className="h-4 w-4 shrink-0" />
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <h3 className="font-display text-sm sm:text-base font-bold leading-snug text-[#0F172A]">
          <Link
            href={`/product/${product.id}`}
            className="transition-colors hover:text-[#E11D48]"
          >
            {product.title}
          </Link>
        </h3>

        <div className="mt-1.5 font-mono-num text-sm font-extrabold text-[#E11D48]">
          {product.priceDisplay}
        </div>

        <p className="mt-2 line-clamp-3 text-xs sm:text-sm leading-relaxed text-[#475569]">
          {product.description}
        </p>

        <div className="mt-auto flex flex-col gap-2.5 pt-4">
          {isOutOfStock ? (
            <Link
              href={`/product/${product.id}`}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#FF6A00]"
            >
              <Bell className="h-4 w-4 shrink-0" />
              <span>Уведомить о поступлении</span>
            </Link>
          ) : (
            <CartQuantityButton
              addInput={cartAddInput}
              addLabel="В корзину"
              idleClassName="bg-[#E11D48] text-white shadow-xs hover:bg-[#BE123C]"
              className="w-full"
            />
          )}

          <Link
            href={`/product/${product.id}`}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#F5F0E8] px-4 py-2.5 text-sm font-bold text-[#0F172A] transition-colors hover:bg-[#EAE2D6]"
          >
            <span>Подробнее</span>
            <ArrowRight className="h-4 w-4 shrink-0" />
          </Link>
        </div>
      </div>
    </article>
  );
}
