"use client";

import React from "react";
import { CheckCircle2, Gift, Percent, Truck } from "lucide-react";
import { formatRub } from "@/lib/catalog";

interface CartProgressBannerProps {
  subtotal: number;
  wholesaleSavings?: number;
  discountPercent?: number;
  hasEligibleNonWholesaleService?: boolean;
  compact?: boolean;
}

const GIFT_BAG_THRESHOLD = 1500;
const FREE_DELIVERY_THRESHOLD = 3000;

/**
 * Shared free-delivery (3 000 ₽ in Nalchik) and wholesale (−20% from 10 pcs)
 * progress indicator for CartDrawer and CartPageClient.
 */
export function CartProgressBanner({
  subtotal,
  wholesaleSavings = 0,
  discountPercent = 20,
  hasEligibleNonWholesaleService = false,
  compact = false,
}: CartProgressBannerProps) {
  const safeSubtotal = Math.max(0, Math.round(subtotal));
  const deliveryRemaining = Math.max(0, FREE_DELIVERY_THRESHOLD - safeSubtotal);
  const giftBagRemaining = Math.max(0, GIFT_BAG_THRESHOLD - safeSubtotal);
  const freeDeliveryUnlocked = safeSubtotal >= FREE_DELIVERY_THRESHOLD;
  const giftBagUnlocked = safeSubtotal >= GIFT_BAG_THRESHOLD;
  const progressPercent = Math.min(
    100,
    Math.round((safeSubtotal / FREE_DELIVERY_THRESHOLD) * 100)
  );

  return (
    <div
      data-cart-progress="true"
      className={`space-y-2 rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] ${
        compact ? "p-3 text-[11px]" : "p-3.5 text-xs"
      }`}
    >
      <div className="flex items-start gap-2">
        {freeDeliveryUnlocked ? (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />
        ) : (
          <Truck className="mt-0.5 h-4 w-4 shrink-0 text-[#E11D48]" aria-hidden="true" />
        )}
        <div className="min-w-0 flex-1 space-y-0.5">
          <div
            className={`font-bold leading-snug ${
              freeDeliveryUnlocked ? "text-[#0F766E]" : "text-[#0F172A]"
            }`}
          >
            {freeDeliveryUnlocked ? (
              "Бесплатная доставка по Нальчику и подарочный пакет открыты!"
            ) : (
              <>
                До бесплатной доставки по Нальчику (3&nbsp;000&nbsp;₽) осталось{" "}
                <span className="font-mono-num text-[#E11D48]">
                  {formatRub(deliveryRemaining)}
                </span>
              </>
            )}
          </div>
          {!freeDeliveryUnlocked && (
            <div className="flex items-center gap-1 font-medium text-[#475569]">
              <Gift className="h-3 w-3 shrink-0 text-[#FF6A00]" aria-hidden="true" />
              <span>
                {giftBagUnlocked
                  ? "Подарочный пакет уже в бонус ✓"
                  : `Ещё ${formatRub(giftBagRemaining)} до подарочного пакета в подарок`}
              </span>
            </div>
          )}
        </div>
      </div>

      <div
        data-progress-track="true"
        role="progressbar"
        aria-label="Прогресс до бесплатной доставки по Нальчику"
        aria-valuemin={0}
        aria-valuemax={FREE_DELIVERY_THRESHOLD}
        aria-valuenow={Math.min(safeSubtotal, FREE_DELIVERY_THRESHOLD)}
        className="relative h-2 w-full overflow-hidden rounded-full bg-[#E7E0D6]"
      >
        <div
          data-progress-fill="true"
          className={`h-full rounded-full transition-[width,background-color] duration-300 ${
            freeDeliveryUnlocked ? "bg-[#0F766E]" : "bg-[#E11D48]"
          }`}
          style={{ width: `${progressPercent}%` }}
        />
        {!freeDeliveryUnlocked && (
          <span
            aria-hidden="true"
            title="Подарочный пакет от 1 500 ₽"
            className="pointer-events-none absolute top-0 bottom-0 left-1/2 w-0.5 bg-white/80"
          />
        )}
      </div>

      {wholesaleSavings > 0 ? (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-50 px-2.5 py-1.5 font-bold text-[#0F766E]">
          <span className="inline-flex items-center gap-1.5">
            <Percent className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Оптовая скидка −{discountPercent}% от 10 шт.</span>
          </span>
          <span className="shrink-0 font-mono-num">
            −{formatRub(wholesaleSavings)}
          </span>
        </div>
      ) : hasEligibleNonWholesaleService ? (
        <div className="flex items-center gap-1.5 font-semibold text-[#0F766E]">
          <Percent className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Опт −{discountPercent}% на печать включается автоматически от 10 шт.
          </span>
        </div>
      ) : null}
    </div>
  );
}
