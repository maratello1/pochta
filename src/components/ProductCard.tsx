"use client";

import React from "react";
import Link from "next/link";
import { Bell, Heart } from "lucide-react";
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
}

/**
 * Frameless gallery retail card with clean photography (zero floating pills),
 * plain semantic stock text, and two large action buttons.
 */
export function ProductCard({
  product,
  settings: _settings,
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
  const stockLabel = isOutOfStock
    ? "Нет в наличии"
    : isLowStock
      ? `Осталось ${product.stockQty} шт.`
      : hasNumericStock
        ? `В наличии, ${product.stockQty} шт.`
        : "В наличии в зале";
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
    <article className="flex flex-col">
      <div className="group relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#F4F5F7]">
        <Link href={`/product/${product.id}`} className="block h-full w-full">
          <SafeImage
            src={product.imageUrl}
            alt={product.title}
            labelFallback={product.shortLabel}
            className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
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
          className={`absolute right-3 top-3 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/92 shadow-xs backdrop-blur-xs transition-colors ${
            favorited
              ? "text-[#E11D48]"
              : "text-[#111318] hover:text-[#E11D48]"
          }`}
        >
          <Heart className={`h-4 w-4 shrink-0 ${favorited ? "fill-current" : ""}`} />
        </button>
      </div>

      <div className="flex flex-1 flex-col pt-3.5">
        <p
          className={`text-sm font-medium ${
            isOutOfStock
              ? "text-[#525866]"
              : isLowStock
                ? "text-[#B45309]"
                : "text-[#0F766E]"
          }`}
        >
          {stockLabel}
        </p>

        <h3 className="mt-1 font-display text-base font-bold leading-snug text-[#111318]">
          <Link
            href={`/product/${product.id}`}
            className="transition-colors hover:text-[#E11D48]"
          >
            {product.title}
          </Link>
        </h3>

        <div className="mt-1 font-mono-num text-base font-bold text-[#E11D48]">
          {product.priceDisplay}
        </div>

        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-[#525866]">
          {product.description}
        </p>

        <div className="mt-auto flex flex-col gap-2 pt-4">
          {isOutOfStock ? (
            <Link
              href={`/product/${product.id}`}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#111318] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#E11D48]"
            >
              <Bell className="h-4 w-4 shrink-0" />
              <span>Уведомить о поступлении</span>
            </Link>
          ) : (
            <CartQuantityButton
              addInput={cartAddInput}
              addLabel="В корзину"
              idleClassName="bg-[#E11D48] text-white hover:bg-[#BE123C]"
              className="w-full"
            />
          )}

          <Link
            href={`/product/${product.id}`}
            className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#F4F5F7] px-4 py-2.5 text-sm font-semibold text-[#111318] transition-colors hover:bg-[#E4E7EC]"
          >
            Подробнее
          </Link>
        </div>
      </div>
    </article>
  );
}
