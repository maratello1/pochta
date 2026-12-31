"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Building2, Search, Zap } from "lucide-react";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { CompareDrawer } from "@/components/CompareDrawer";
import { QuickViewModal, type QuickViewTarget } from "@/components/QuickViewModal";
import { ServiceCard } from "@/components/ServiceCard";
import { isSameDayReady, SERVICE_CATEGORIES } from "@/lib/catalog";
import { smartSearchCatalog } from "@/lib/search";
import type { ServiceCategory, ServiceItem, ShopSettings } from "@/types/cms";

interface ServicesCatalogClientProps {
  services: ServiceItem[];
  settings?: ShopSettings;
}

const TABS: Array<{ id: "all" | ServiceCategory; label: string }> = [
  { id: "all", label: "Все услуги" },
  ...SERVICE_CATEGORIES.map((c) => ({ id: c.id, label: c.label })),
];

/**
 * Full multi-page print services directory at /services linking to each /services/[id] detail page.
 */
export function ServicesCatalogClient({
  services,
  settings,
}: ServicesCatalogClientProps) {
  const [activeCategory, setActiveCategory] = useState<"all" | ServiceCategory>(
    "all"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [onlyToday, setOnlyToday] = useState(false);
  const [quickViewTarget, setQuickViewTarget] = useState<QuickViewTarget | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);

  function toggleCompare(id: string) {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  }

  const compareEntries = useMemo(
    () =>
      compareIds
        .map((id) => services.find((s) => s.id === id))
        .filter((s): s is ServiceItem => Boolean(s))
        .map((item) => ({ kind: "service" as const, item })),
    [compareIds, services]
  );

  const searchOutcome = useMemo(() => {
    const smart = smartSearchCatalog({
      services,
      products: [],
      kind: "service",
      query: searchQuery,
      category: activeCategory,
    });
    const list = onlyToday
      ? smart.services.filter((srv) => isSameDayReady(srv))
      : smart.services;
    return {
      services: list,
      correctedQuery: smart.correctedQuery,
    };
  }, [services, activeCategory, searchQuery, onlyToday]);
  const visibleServices = searchOutcome.services;

  return (
    <section className="py-8 sm:py-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Breadcrumbs items={[{ label: "Услуги студии печати" }]} />

        <div className="flex flex-col gap-4 rounded-3xl border border-[#E7E0D6] bg-white p-6 sm:p-8 shadow-xs md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl space-y-2">
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-[#0F172A]">
              Услуги фотопечати и сувениры на заказ
            </h1>
            <p className="text-sm sm:text-base text-[#475569]">
              Срочная печать от 15 минут. Откройте любую услугу, чтобы
              посмотреть характеристики, примерить надпись на превью и добавить
              тираж в корзину (от 10 штук действует оптовая скидка 20%).
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            <Link
              href="/corporate"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs sm:text-sm font-bold text-[#9A3412] transition-colors hover:border-[#FF6A00]"
            >
              <Building2 className="h-4 w-4 shrink-0" />
              <span>Опт и корпоративный мерч</span>
            </Link>
            <Link
              href="/catalog"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-4 py-2.5 text-xs sm:text-sm font-bold text-[#0F172A] transition-colors hover:border-[#E11D48] hover:text-[#E11D48]"
            >
              <span>Смотреть готовые подарки</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </Link>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-4 rounded-2xl border border-[#E7E0D6] bg-white p-4">
          <div className="flex flex-wrap gap-2">
            {TABS.map((tab) => {
              const selected = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveCategory(tab.id)}
                  className={`min-h-[44px] rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-colors ${
                    selected
                      ? "bg-[#E11D48] text-white shadow-sm"
                      : "border border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#E11D48]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Поиск услуги: кружка, футболка, диплом, пазл..."
                aria-label="Поиск по услугам печати"
                className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] pl-10 pr-4 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#E11D48] focus:bg-white focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => setOnlyToday((prev) => !prev)}
              aria-pressed={onlyToday}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs sm:text-sm font-bold transition-colors ${
                onlyToday
                  ? "border-[#FF6A00] bg-[#FF6A00] text-white shadow-sm"
                  : "border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#FF6A00]"
              }`}
            >
              <Zap className="h-4 w-4 shrink-0" />
              <span>Готовность сегодня / за 1 день</span>
            </button>
          </div>

          {searchOutcome.correctedQuery && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-950">
              Исправлена раскладка клавиатуры: показаны услуги по запросу «
              {searchOutcome.correctedQuery}».
            </div>
          )}
        </div>

        <div className="mt-7 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {visibleServices.map((service) => (
            <ServiceCard
              key={service.id}
              service={service}
              onQuickView={
                settings
                  ? () => setQuickViewTarget({ kind: "service", item: service })
                  : undefined
              }
              isCompared={compareIds.includes(service.id)}
              onToggleCompare={
                settings ? () => toggleCompare(service.id) : undefined
              }
            />
          ))}
        </div>
      </div>

      {settings && (
        <>
          <QuickViewModal
            target={quickViewTarget}
            settings={settings}
            onClose={() => setQuickViewTarget(null)}
          />
          <CompareDrawer
            entries={compareEntries}
            settings={settings}
            onRemove={(id) =>
              setCompareIds((prev) => prev.filter((x) => x !== id))
            }
            onClear={() => setCompareIds([])}
          />
        </>
      )}
    </section>
  );
}
