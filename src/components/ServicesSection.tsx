"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Building2, Package, Search, Zap } from "lucide-react";
import { ServiceCard } from "@/components/ServiceCard";
import { isSameDayReady, SERVICE_CATEGORIES } from "@/lib/catalog";
import type {
  HomepageSectionConfig,
  ServiceCategory,
  ServiceItem,
} from "@/types/cms";

interface ServicesSectionProps {
  services: ServiceItem[];
  onSelectService: (serviceId: string) => void;
  sectionConfig?: HomepageSectionConfig;
}

const CATEGORY_TABS: Array<{ id: "all" | ServiceCategory; label: string }> = [
  { id: "all", label: "Все услуги" },
  ...SERVICE_CATEGORIES.map((cat) => ({ id: cat.id, label: cat.label })),
];

/**
 * Searchable and filterable print service catalog driven by store-db.json
 * with links to dedicated /services and /services/[id] pages.
 */
export function ServicesSection({
  services,
  onSelectService,
  sectionConfig,
}: ServicesSectionProps) {
  const [activeCategory, setActiveCategory] = useState<"all" | ServiceCategory>(
    "all"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [onlyToday, setOnlyToday] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const visibleServices = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return services.filter((service) => {
      if (!service.active) return false;
      if (activeCategory !== "all" && service.category !== activeCategory) {
        return false;
      }
      if (onlyToday && !isSameDayReady(service)) {
        return false;
      }
      if (!query) return true;
      return (
        service.title.toLowerCase().includes(query) ||
        service.shortLabel.toLowerCase().includes(query) ||
        service.description.toLowerCase().includes(query)
      );
    });
  }, [services, activeCategory, searchQuery, onlyToday]);

  const isFiltered =
    activeCategory !== "all" || Boolean(searchQuery.trim()) || onlyToday;
  const displayedServices =
    !isFiltered && !showAll ? visibleServices.slice(0, 6) : visibleServices;
  const hiddenServicesCount = visibleServices.length - displayedServices.length;

  return (
    <section
      id="services"
      className="border-b border-[#E7E0D6] bg-white py-12 sm:py-16"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl space-y-2">
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
              {sectionConfig?.title || "Печатаем на подарках любой сложности"}
            </h2>
            <p className="text-sm sm:text-base text-[#475569]">
              {sectionConfig?.subtitle ||
                "Актуальный прайс-лист студии: откройте любую услугу для детального расчёта макета или добавьте готовый вариант сразу в корзину."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <span className="text-sm font-semibold text-[#475569]">
              <span className="font-mono-num font-bold text-[#0F172A]">
                {services.filter((s) => s.active).length}
              </span>{" "}
              позиций в прайсе · опт −20% от 10 шт.
            </span>

            <Link
              href="/services"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#F5F0E8] px-4 py-2.5 text-xs sm:text-sm font-bold text-[#0F172A] transition-colors hover:bg-[#EAE2D6] hover:text-[#E11D48]"
            >
              <span>Все услуги</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </Link>
          </div>
        </div>

        <div className="mt-7 flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            {CATEGORY_TABS.map((tab) => {
              const selected = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveCategory(tab.id)}
                  className={`min-h-[44px] rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-colors ${
                    selected
                      ? "bg-[#E11D48] text-white shadow-xs"
                      : "bg-[#F5F0E8] text-[#0F172A] hover:bg-[#EAE2D6]"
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
                placeholder="Поиск услуги: кружка, хамелеон, диплом, футболка..."
                aria-label="Поиск по услугам печати"
                className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] pl-10 pr-4 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#E11D48] focus:bg-white focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => setOnlyToday((prev) => !prev)}
              aria-pressed={onlyToday}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-colors ${
                onlyToday
                  ? "bg-[#FF6A00] text-white shadow-xs"
                  : "bg-[#F5F0E8] text-[#0F172A] hover:bg-[#EAE2D6]"
              }`}
            >
              <Zap className="h-4 w-4 shrink-0" />
              <span>Готовность сегодня / за 1 день</span>
            </button>
          </div>
        </div>

        {/* Lightweight Ozon PVZ Express & Corporate Utility Bar */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-y border-[#E7E0D6]/70 py-2 text-xs sm:text-sm">
          <Link
            href="/delivery"
            className="inline-flex min-h-[44px] items-center gap-2 font-semibold text-[#0369A1] transition-colors hover:text-[#E11D48]"
          >
            <Package className="h-4 w-4 shrink-0" />
            <span>ПВЗ Ozon в ТРК «Галерея» — печать за 30 мин</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" />
          </Link>

          <Link
            href="/corporate"
            className="inline-flex min-h-[44px] items-center gap-2 font-semibold text-[#0F172A] transition-colors hover:text-[#E11D48]"
          >
            <Building2 className="h-4 w-4 shrink-0 text-[#FF6A00]" />
            <span>Школам и компаниям: тиражи от 10 шт. (−20%)</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#E11D48]" />
          </Link>
        </div>

        {visibleServices.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-[#E7E0D6] bg-[#FAF7F2] p-8 text-center">
            <p className="font-display text-lg font-bold text-[#0F172A]">
              По вашему фильтру услуги не найдены
            </p>
            <p className="mt-1 text-sm text-[#475569]">
              Сбросьте поиск или переключите категорию, чтобы увидеть весь прайс.
            </p>
            <button
              type="button"
              onClick={() => {
                setActiveCategory("all");
                setSearchQuery("");
                setOnlyToday(false);
              }}
              className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#0F172A] px-5 py-2 text-sm font-bold text-white hover:bg-[#E11D48]"
            >
              Показать все услуги
            </button>
          </div>
        ) : (
          <>
            <div
              key={`${activeCategory}-${onlyToday}-${showAll}`}
              className="tab-content-enter mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
            >
              {displayedServices.map((service) => (
                <ServiceCard
                  key={service.id}
                  service={service}
                  onQuickCalculate={onSelectService}
                />
              ))}
            </div>

            {hiddenServicesCount > 0 && (
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowAll(true)}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#F5F0E8] px-6 py-2.5 text-sm font-bold text-[#0F172A] transition-colors hover:bg-[#EAE2D6]"
                >
                  <span>Показать ещё {hiddenServicesCount} услуг</span>
                </button>
                <Link
                  href="/services"
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-[#E11D48] transition-colors hover:text-[#BE123C]"
                >
                  <span>Открыть все услуги</span>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </Link>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
