"use client";

import React, { useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { History, X } from "lucide-react";
import { SafeImage } from "@/components/BrandLogo";
import {
  clearRecentlyViewed,
  getClientRecentViewsSnapshot,
  getServerRecentViewsSnapshot,
  parseRecentlyViewed,
  subscribeRecentlyViewed,
} from "@/lib/recently-viewed";

interface RecentlyViewedStripProps {
  excludeId?: string;
}

/**
 * Displays a compact, clutter-free strip of up to 4 recently viewed storefront items
 * once the visitor has browsed at least 2 items (PDP or Quick View).
 */
export function RecentlyViewedStrip({ excludeId }: RecentlyViewedStripProps) {
  const snapshot = useSyncExternalStore(
    subscribeRecentlyViewed,
    getClientRecentViewsSnapshot,
    getServerRecentViewsSnapshot
  );

  const { totalViewed, items } = useMemo(() => {
    const all = parseRecentlyViewed(snapshot);
    return {
      totalViewed: all.length,
      items: all.filter((entry) => entry.id !== excludeId).slice(0, 4),
    };
  }, [snapshot, excludeId]);

  if (totalViewed < 2 || items.length === 0) return null;

  const gridColsClass =
    items.length === 1
      ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
      : items.length === 2
        ? "grid-cols-1 sm:grid-cols-2"
        : items.length === 3
          ? "grid-cols-1 sm:grid-cols-3"
          : "grid-cols-2 lg:grid-cols-4";

  return (
    <section
      data-recently-viewed="true"
      aria-label="Вы недавно смотрели"
      className="mt-10 rounded-3xl border border-[#E7E0D6] bg-white p-5 sm:p-6 shadow-xs space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="inline-flex items-center gap-2 font-display text-base sm:text-lg font-extrabold text-[#0F172A]">
          <History className="h-4 w-4 shrink-0 text-[#E11D48]" aria-hidden="true" />
          <span>Вы недавно смотрели</span>
        </h2>

        <button
          type="button"
          onClick={clearRecentlyViewed}
          aria-label="Очистить историю просмотров"
          className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-[#64748B] transition-colors hover:bg-[#FAF7F2] hover:text-[#0F172A]"
        >
          <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Очистить</span>
        </button>
      </div>

      <div className={`grid gap-3 ${gridColsClass}`}>
        {items.map((item) => (
          <Link
            key={`${item.kind}-${item.id}`}
            href={item.href}
            className="group flex min-h-[68px] items-center gap-3 rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-2.5 transition-colors hover:border-[#E11D48]/50 hover:bg-white"
          >
            <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-[#E7E0D6] bg-white">
              <SafeImage
                src={item.imageUrl}
                alt={item.shortLabel}
                labelFallback={item.shortLabel}
                sizes="56px"
                className="object-cover transition-transform duration-200 group-hover:scale-105"
              />
            </div>
            <div className="min-w-0 flex-1">
              <span className="block text-[11px] font-semibold text-[#64748B]">
                {item.kind === "service" ? "Печать на заказ" : "Подарок из зала"}
              </span>
              <div className="truncate font-display text-xs sm:text-sm font-bold text-[#0F172A] transition-colors group-hover:text-[#E11D48]">
                {item.shortLabel}
              </div>
              <div className="mt-0.5 font-mono-num text-xs font-extrabold text-[#E11D48]">
                {item.priceDisplay}
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
