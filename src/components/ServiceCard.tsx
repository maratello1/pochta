"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Clock, Heart, Percent } from "lucide-react";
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
 * Reusable print studio service card linking to /services/[id] with inline quantity stepper and calculator shortcut.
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
    <article className="flex flex-col overflow-hidden rounded-2xl border border-[#E7E0D6] bg-white shadow-xs transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-[#E11D48]/40 hover:shadow-lg">
      <div className="group relative aspect-[16/10] w-full overflow-hidden bg-[#F3EDE2]">
        <Link
          href={`/services/${service.id}`}
          className="block h-full w-full"
        >
          <SafeImage
            src={service.imageUrl}
            alt={service.title}
            labelFallback={service.shortLabel}
            className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
          <div
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent"
            aria-hidden="true"
          />
          <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-center gap-2 pr-14">
            {service.badge && (
              <span className="rounded-full bg-[#FF6A00] px-2.5 py-1 text-[11px] font-bold text-white shadow-sm">
                {service.badge}
              </span>
            )}
            {service.wholesaleEligible && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#0F172A]/90 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-xs">
                <Percent className="h-3 w-3 text-[#FF6A00]" />
                <span>Опт −20%</span>
              </span>
            )}
          </div>
          <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-xs">
              <Clock className="h-3.5 w-3.5 text-[#FF6A00]" />
              <span>{service.turnaround}</span>
            </span>
          </div>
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
          className={`absolute right-2.5 top-2.5 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full border shadow-xs backdrop-blur-xs transition-colors ${
            favorited
              ? "border-[#E11D48] bg-rose-50 text-[#E11D48]"
              : "border-white/70 bg-white/90 text-[#0F172A] hover:border-[#E11D48] hover:text-[#E11D48]"
          }`}
        >
          <Heart className={`h-4 w-4 shrink-0 ${favorited ? "fill-current" : ""}`} />
        </button>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <h3 className="font-display text-base sm:text-lg font-bold leading-snug text-[#0F172A]">
          <Link
            href={`/services/${service.id}`}
            className="transition-colors hover:text-[#E11D48]"
          >
            {service.title}
          </Link>
        </h3>

        <div className="mt-2 inline-flex w-fit rounded-lg bg-rose-50 px-3 py-1 font-mono-num text-xs sm:text-sm font-extrabold text-[#E11D48]">
          {service.priceDisplay}
        </div>

        <p className="mt-3 text-sm leading-relaxed text-[#475569]">
          {service.description}
        </p>

        {service.specs.length > 0 && (
          <dl className="mt-4 grid grid-cols-1 gap-1.5 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] p-3 text-xs">
            {service.specs.map((spec) => (
              <div
                key={`${service.id}-${spec.label}`}
                className="flex flex-wrap items-baseline justify-between gap-2"
              >
                <dt className="font-medium text-[#475569]">{spec.label}:</dt>
                <dd className="text-right font-bold text-[#0F172A]">
                  {spec.value}
                </dd>
              </div>
            ))}
          </dl>
        )}

        <div className="mt-auto flex flex-col gap-2.5 pt-5">
          <div className="space-y-1.5">
            <CartQuantityButton
              addInput={serviceCartInput}
              addLabel="В корзину"
              idleClassName="bg-[#E11D48] text-white shadow-xs hover:bg-[#BE123C]"
              className="w-full"
            />
            {inCartQty > 0 &&
              service.wholesaleEligible &&
              singleLine &&
              singleLine.quantity < 10 && (
                <button
                  type="button"
                  onClick={() => updateQuantity(singleLine.key, 10)}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1 rounded-xl bg-emerald-50 px-3 text-xs font-bold text-[#0F766E] hover:bg-emerald-100"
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
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#0F172A]/20 bg-[#FAF7F2] px-4 py-2.5 text-sm font-bold text-[#0F172A] transition-colors hover:border-[#0F172A] hover:bg-white"
            >
              <span>Рассчитать макет</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </button>
          ) : (
            <Link
              href={`/services/${service.id}`}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#0F172A]/20 bg-[#FAF7F2] px-4 py-2.5 text-sm font-bold text-[#0F172A] transition-colors hover:border-[#0F172A] hover:bg-white"
            >
              <span>Настроить и заказать</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
