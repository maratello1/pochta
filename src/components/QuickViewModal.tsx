"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  Check,
  Clock,
  Minus,
  Percent,
  Plus,
  ShoppingBag,
  X,
} from "lucide-react";
import { SafeImage } from "@/components/BrandLogo";
import { useCart } from "@/components/CartProvider";
import {
  extractBasePrice,
  formatRub,
  getProductCategoryLabel,
  getServiceCategoryLabel,
  isPriceEstimate,
} from "@/lib/catalog";
import { recordRecentlyViewed } from "@/lib/recently-viewed";
import type { ProductItem, ServiceItem, ShopSettings } from "@/types/cms";

export type QuickViewTarget =
  | { kind: "product"; item: ProductItem }
  | { kind: "service"; item: ServiceItem };

interface QuickViewModalProps {
  target: QuickViewTarget | null;
  settings: ShopSettings;
  onClose: () => void;
}

/**
 * Accessible quick-view modal for /catalog and /services allowing SKU variant
 * selection, quantity stepping, wholesale check, and instant add-to-cart
 * without leaving the directory grid.
 */
export function QuickViewModal({
  target,
  settings,
  onClose,
}: QuickViewModalProps) {
  const { addItem } = useCart();
  const [selectedVariantId, setSelectedVariantId] = useState<string>("");
  const [quantity, setQuantity] = useState<number>(1);
  const [addedFlash, setAddedFlash] = useState<boolean>(false);

  const itemKey = target ? `${target.kind}:${target.item.id}` : "";

  useEffect(() => {
    if (!target) return;
    recordRecentlyViewed({
      kind: target.kind,
      id: target.item.id,
      title: target.item.title,
      shortLabel: target.item.shortLabel,
      priceDisplay: target.item.priceDisplay,
      imageUrl: target.item.imageUrl,
      href:
        target.kind === "product"
          ? `/product/${target.item.id}`
          : `/services/${target.item.id}`,
    });
    const t = window.setTimeout(() => {
      const variants = target.item.variants ?? [];
      setSelectedVariantId(variants[0]?.id ?? "");
      setQuantity(1);
      setAddedFlash(false);
    }, 0);
    return () => window.clearTimeout(t);
  }, [itemKey, target]);

  useEffect(() => {
    if (!target) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [target, onClose]);

  if (!target) return null;

  const isProduct = target.kind === "product";
  const product = isProduct ? target.item : null;
  const service = !isProduct ? target.item : null;
  const variants = target.item.variants ?? [];
  const activeVariant =
    variants.find((v) => v.id === selectedVariantId) ?? variants[0];

  const hasNumericStock =
    product !== null &&
    typeof product.stockQty === "number" &&
    Number.isFinite(product.stockQty);
  const isOutOfStock =
    product !== null && (!product.inStock || product.stockQty === 0);
  const maxQty =
    hasNumericStock && product!.stockQty! > 0
      ? Math.min(99, product!.stockQty!)
      : service
        ? 500
        : 99;
  const safeQty = Math.max(1, Math.min(maxQty, quantity));

  const unitPrice = activeVariant
    ? activeVariant.price
    : product
      ? extractBasePrice(product.priceDisplay) ?? 0
      : service!.priceOrder;
  const priceIsEstimate = product
    ? !activeVariant && isPriceEstimate(product.priceDisplay)
    : false;
  const wholesaleEligible = Boolean(service?.wholesaleEligible);
  const wholesaleApplied = wholesaleEligible && safeQty >= 10;
  const lineBase = unitPrice * safeQty;
  const lineFinal = wholesaleApplied
    ? Math.round(lineBase * (1 - settings.discountPercent / 100))
    : lineBase;

  const detailHref = product
    ? `/product/${product.id}`
    : `/services/${service!.id}`;
  const categoryLabel = product
    ? getProductCategoryLabel(product.category)
    : getServiceCategoryLabel(service!.category);

  function handleAdd() {
    if (!target || isOutOfStock) return;
    addItem({
      kind: target.kind,
      itemId: target.item.id,
      title: target.item.title,
      shortLabel: target.item.shortLabel,
      imageUrl: target.item.imageUrl,
      priceDisplay: activeVariant
        ? `${formatRub(activeVariant.price)} (${activeVariant.label})`
        : target.item.priceDisplay,
      unitPrice,
      priceIsEstimate,
      variantId: activeVariant?.id,
      variantMode: service ? "order" : undefined,
      variantLabel: activeVariant
        ? activeVariant.label
        : service
          ? "На заказ с вашим фото/текстом"
          : "Готовый товар из зала",
      quantity: safeQty,
      ...(hasNumericStock && product!.stockQty! > 0
        ? { maxQty: product!.stockQty! }
        : {}),
      wholesaleEligible,
      href: detailHref,
    });
    setAddedFlash(true);
    window.setTimeout(() => setAddedFlash(false), 1800);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`Быстрый просмотр: ${target.item.title}`}
    >
      <div
        className="fixed inset-0 bg-[#0F172A]/70 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="modal-enter relative z-10 max-h-[92dvh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-[#E7E0D6] bg-white shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть быстрый просмотр"
          className="absolute right-3 top-3 z-20 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#E7E0D6] bg-white/95 text-[#0F172A] shadow-xs hover:border-[#E11D48] hover:text-[#E11D48]"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="grid grid-cols-1 gap-6 p-5 sm:p-7 md:grid-cols-12">
          <div className="md:col-span-5 space-y-3">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#F3EDE2]">
              <SafeImage
                src={target.item.imageUrl}
                alt={target.item.title}
                labelFallback={target.item.shortLabel}
                className="object-cover"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#475569]">
              <span className="rounded-lg bg-[#FAF7F2] px-2.5 py-1 text-[#0F172A]">
                {categoryLabel}
              </span>
              {service && (
                <span className="inline-flex items-center gap-1 text-[#0F766E]">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  <span>{service.turnaround}</span>
                </span>
              )}
              {product && (
                <span
                  className={
                    isOutOfStock ? "text-[#475569]" : "text-[#0F766E]"
                  }
                >
                  {isOutOfStock
                    ? "Нет в наличии"
                    : hasNumericStock
                      ? `В наличии · ${product.stockQty} шт.`
                      : "В наличии в зале"}
                </span>
              )}
            </div>
          </div>

          <div className="md:col-span-7 flex flex-col space-y-4">
            <div className="pr-10">
              <h2 className="font-display text-xl sm:text-2xl font-extrabold leading-snug text-[#0F172A]">
                {target.item.title}
              </h2>
              <div className="mt-1.5 flex flex-wrap items-baseline gap-2.5">
                <span className="font-mono-num text-2xl font-extrabold text-[#E11D48]">
                  {unitPrice > 0 ? formatRub(lineFinal) : target.item.priceDisplay}
                </span>
                {wholesaleApplied && lineBase > lineFinal && (
                  <span className="font-mono-num text-sm font-semibold text-[#64748B] line-through">
                    {formatRub(lineBase)}
                  </span>
                )}
              </div>
              {wholesaleEligible && (
                <p className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-[#0F766E]">
                  <Percent className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {wholesaleApplied
                      ? `Применена оптовая скидка −${settings.discountPercent}%`
                      : `Скидка −${settings.discountPercent}% при заказе от 10 шт.`}
                  </span>
                </p>
              )}
            </div>

            <p className="text-sm leading-relaxed text-[#475569]">
              {target.item.description}
            </p>

            {service && service.specs.length > 0 && (
              <dl className="grid grid-cols-1 gap-1.5 border-y border-[#E7E0D6]/80 py-3 text-xs sm:grid-cols-2">
                {service.specs.map((spec) => (
                  <div
                    key={spec.label}
                    className="flex items-baseline justify-between gap-2 sm:block"
                  >
                    <dt className="text-[#475569]">{spec.label}</dt>
                    <dd className="font-bold text-[#0F172A]">{spec.value}</dd>
                  </div>
                ))}
              </dl>
            )}

            {variants.length > 0 && (
              <div className="space-y-2">
                <span className="block text-xs font-bold text-[#0F172A]">
                  Выберите вариант
                </span>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {variants.map((variant) => {
                    const selected = activeVariant?.id === variant.id;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setSelectedVariantId(variant.id)}
                        className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold transition-colors ${
                          selected
                            ? "bg-rose-50 text-[#E11D48] ring-1 ring-[#E11D48]/40"
                            : "bg-[#FAF7F2] text-[#0F172A] hover:bg-[#EAE2D6]"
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

            {!isOutOfStock && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Уменьшить количество"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#FAF7F2] text-[#0F172A] hover:bg-[#EAE2D6]"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="min-w-[36px] text-center font-mono-num text-base font-extrabold text-[#0F172A]">
                    {safeQty}
                  </span>
                  <button
                    type="button"
                    aria-label="Увеличить количество"
                    onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#FAF7F2] text-[#0F172A] hover:bg-[#EAE2D6]"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                {wholesaleEligible && (
                  <button
                    type="button"
                    onClick={() => setQuantity(10)}
                    className="inline-flex min-h-[44px] items-center rounded-xl bg-emerald-50 px-3 text-xs font-bold text-[#0F766E] hover:bg-emerald-100"
                  >
                    10 шт. (−{settings.discountPercent}%)
                  </button>
                )}
              </div>
            )}

            <div className="mt-auto flex flex-col gap-2.5 pt-2 sm:flex-row">
              {isOutOfStock ? (
                <Link
                  href={detailHref}
                  onClick={onClose}
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#E11D48]"
                >
                  <Bell className="h-4 w-4 shrink-0" />
                  <span>Уведомить о поступлении</span>
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={handleAdd}
                  className={`inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-white transition-colors ${
                    addedFlash
                      ? "bg-[#0F766E]"
                      : "bg-[#E11D48] hover:bg-[#BE123C]"
                  }`}
                >
                  {addedFlash ? (
                    <>
                      <Check className="h-4 w-4 shrink-0" />
                      <span>Добавлено в корзину</span>
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="h-4 w-4 shrink-0" />
                      <span>В корзину</span>
                    </>
                  )}
                </button>
              )}

              <Link
                href={detailHref}
                onClick={onClose}
                className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-[#F5F0E8] px-4 py-2.5 text-sm font-bold text-[#0F172A] hover:bg-[#EAE2D6]"
              >
                <span>Полная карточка</span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
