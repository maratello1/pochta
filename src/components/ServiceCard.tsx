"use client";

import React from "react";
import Link from "next/link";
import { Heart, Percent } from "lucide-react";
import { SafeImage } from "@/components/BrandLogo";
import { CartQuantityButton } from "@/components/CartQuantityButton";
import { buildCartItemKey, useCart } from "@/components/CartProvider";
import { getServiceCategoryLabel } from "@/lib/catalog";
import type { ServiceItem } from "@/types/cms";

interface ServiceCardProps {
  service: ServiceItem;
  onQuickCalculate?: (serviceId: string) => void;
}

/**
 * Frameless gallery print service card with clean photography (zero decorative
 * floating badges), crisp typographic hierarchy below, and two large action buttons.
 */
export function ServiceCard({ service, onQuickCalculate }: ServiceCardProps) {
  const { items, updateQuantity, isFavorite, toggleFavorite } = useCart();
  const favorited = isFavorite("service", service.id);

  const serviceCartInput = {
    kind: "service" as const,
    itemId: service.id,
    title: service.title,
    shortLabel: service.shortLabel,
    imageUrl: service.imageUrl,
    priceDisplay: `${service.priceOrder} ₽ на заказ`,
    unitPrice: service.priceOrder,
    priceIsEstimate: false,
    variantMode: "order" as const,
    variantLabel: "На заказ с вашим фото/текстом",
    wholesaleEligible: service.wholesaleEligible,
    href: `/services/${service.id}`,
  };

  const quickKey = buildCartItemKey(serviceCartInput);
  const matchingLines = items.filter(
    (entry) => entry.kind === "service" && entry.itemId === service.id
  );
  const inCartQty = matchingLines.reduce((sum, entry) => sum + entry.quantity, 0);
  const quickExactLine = matchingLines.find((entry) => entry.key === quickKey);
  const singleLine =
    quickExactLine ?? (matchingLines.length === 1 ? matchingLines[0] : undefined);

  return (
    <article className="flex flex-col">
      <div className="group relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#F4F5F7]">
        <Link href={`/services/${service.id}`} className="block h-full w-full">
          <SafeImage
            src={service.imageUrl}
            alt={service.title}
            labelFallback={service.shortLabel}
            className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </Link>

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
              categoryLabel: getServiceCategoryLabel(service.category),
              href: `/services/${service.id}`,
            })
          }
          aria-pressed={favorited}
          aria-label={
            favorited
              ? `Убрать из избранного: ${service.title}`
              : `Сохранить в избранное: ${service.title}`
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

      <div className="flex flex-1 flex-col pt-4">
        <p className="text-sm text-[#525866]">
          {service.turnaround}
          {service.wholesaleEligible ? ", опт −20% от 10 шт." : ""}
        </p>

        <h3 className="mt-1 font-display text-base font-bold leading-snug text-[#111318]">
          <Link
            href={`/services/${service.id}`}
            className="transition-colors hover:text-[#E11D48]"
          >
            {service.title}
          </Link>
        </h3>

        <div className="mt-1 font-mono-num text-base font-bold text-[#E11D48]">
          {service.priceDisplay}
        </div>

        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#525866]">
          {service.description}
        </p>

        {service.specs.length > 0 && (
          <dl className="mt-3 grid grid-cols-1 gap-1 border-t border-[#E4E7EC] pt-3 text-sm">
            {service.specs.slice(0, 2).map((spec) => (
              <div
                key={`${service.id}-${spec.label}`}
                className="flex flex-wrap items-baseline justify-between gap-2"
              >
                <dt className="text-[#525866]">{spec.label}</dt>
                <dd className="text-right font-semibold text-[#111318]">
                  {spec.value}
                </dd>
              </div>
            ))}
          </dl>
        )}

        <div className="mt-auto flex flex-col gap-2 pt-4">
          <div className="space-y-1.5">
            <CartQuantityButton
              addInput={serviceCartInput}
              addLabel="В корзину"
              idleClassName="bg-[#E11D48] text-white hover:bg-[#BE123C]"
              className="w-full"
            />
            {inCartQty > 0 &&
              service.wholesaleEligible &&
              singleLine &&
              singleLine.quantity < 10 && (
                <button
                  type="button"
                  onClick={() => updateQuantity(singleLine.key, 10)}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1 rounded-xl bg-emerald-50 px-3 text-sm font-semibold text-[#0F766E] hover:bg-emerald-100"
                >
                  <Percent className="h-3.5 w-3.5 shrink-0" />
                  <span>Добавить до 10 шт. (опт −20%)</span>
                </button>
              )}
          </div>

          {onQuickCalculate ? (
            <button
              type="button"
              onClick={() => onQuickCalculate(service.id)}
              className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#F4F5F7] px-4 py-2.5 text-sm font-semibold text-[#111318] transition-colors hover:bg-[#E4E7EC]"
            >
              Рассчитать макет
            </button>
          ) : (
            <Link
              href={`/services/${service.id}`}
              className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#F4F5F7] px-4 py-2.5 text-sm font-semibold text-[#111318] transition-colors hover:bg-[#E4E7EC]"
            >
              Настроить и заказать
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
