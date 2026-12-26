"use client";

import React, { useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { History } from "lucide-react";
import { SafeImage } from "@/components/BrandLogo";
import {
  getClientRecentViewsSnapshot,
  getServerRecentViewsSnapshot,
  parseRecentlyViewed,
  subscribeRecentlyViewed,
} from "@/lib/recently-viewed";

interface RecentlyViewedStripProps {
  excludeId?: string;
}

/**
 * Displays a compact horizontal grid of up to 4 recently viewed storefront items
 * using hydration-safe useSyncExternalStore backed by localStorage.
 */
export function RecentlyViewedStrip({ excludeId }: RecentlyViewedStripProps) {
  const snapshot = useSyncExternalStore(
    subscribeRecentlyViewed,
    getClientRecentViewsSnapshot,
    getServerRecentViewsSnapshot
  );

  const items = useMemo(() => {
    const all = parseRecentlyViewed(snapshot);
    return all.filter((entry) => entry.id !== excludeId).slice(0, 4);
  }, [snapshot, excludeId]);

  if (items.length === 0) return null;

  return (
    <section
      aria-label="Вы недавно смотрели"
      className="mt-10 rounded-3xl border border-[#E4E7EC] bg-white p-5 sm:p-7 shadow-xs space-y-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="inline-flex items-center gap-2 font-display text-lg sm:text-xl font-extrabold text-[#111318]">
          <History className="h-5 w-5 text-[#E11D48]" />
          <span>Вы недавно смотрели</span>
        </h2>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {items.map((item) => (
          <Link
            key={`${item.kind}-${item.id}`}
            href={item.href}
            className="group flex items-center gap-3 rounded-2xl border border-[#E4E7EC] bg-[#F4F5F7] p-2.5 transition-colors hover:border-[#E11D48] hover:bg-white"
          >
            <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-[#E4E7EC] bg-white">
              <SafeImage
                src={item.imageUrl}
                alt={item.shortLabel}
                labelFallback={item.shortLabel}
                className="object-cover"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate font-display text-xs sm:text-sm font-bold text-[#111318] group-hover:text-[#E11D48]">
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
