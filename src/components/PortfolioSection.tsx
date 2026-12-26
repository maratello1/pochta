"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ExternalLink,
  Maximize2,
  X,
} from "lucide-react";
import { SafeImage } from "@/components/BrandLogo";
import { PORTFOLIO_CATEGORIES } from "@/lib/catalog";
import type {
  HomepageSectionConfig,
  PortfolioCategory,
  PortfolioItem,
} from "@/types/cms";

interface PortfolioSectionProps {
  portfolio: PortfolioItem[];
  onOrderSimilar?: (serviceId: string) => void;
  showPageLink?: boolean;
  headingLevel?: "h1" | "h2";
  compactLimit?: number;
  sectionConfig?: HomepageSectionConfig;
}

const CATEGORY_TO_SERVICE_ID: Record<PortfolioCategory, string> = {
  mugs: "srv-mug-classic",
  textile: "srv-tshirt-turnkey",
  frames_diplomas: "srv-diploma-metal",
  souvenirs: "srv-keychains",
  store: "srv-mug-classic",
};

const PORTFOLIO_ITEM_TO_SERVICE_ID: Record<string, string> = {
  "port-1": "srv-mug-wood",
  "port-2": "srv-mug-classic",
  "port-3": "srv-family-frame",
  "port-4": "srv-pillow-print",
  "port-5": "srv-mug-chameleon",
  "port-6": "srv-tshirt-turnkey",
  "port-7": "srv-puzzles",
  "port-8": "srv-mug-classic",
  "port-9": "srv-photo-cards-masks",
  "port-10": "srv-keychains",
  "port-11": "srv-mug-classic",
  "port-12": "srv-mug-classic",
};

function resolveServiceIdForPortfolio(item: PortfolioItem): string {
  return (
    PORTFOLIO_ITEM_TO_SERVICE_ID[item.id] ??
    CATEGORY_TO_SERVICE_ID[item.category] ??
    "srv-mug-classic"
  );
}

/**
 * Portfolio gallery backed by live store photos and custom print samples,
 * complete with category filters and an accessible lightbox modal.
 */
export function PortfolioSection({
  portfolio,
  onOrderSimilar,
  showPageLink = true,
  headingLevel = "h2",
  compactLimit,
  sectionConfig,
}: PortfolioSectionProps) {
  const HeadingTag = headingLevel;
  const [activeTab, setActiveTab] = useState<"all" | PortfolioCategory>("all");
  const [lightboxItem, setLightboxItem] = useState<PortfolioItem | null>(null);
  const [showAll, setShowAll] = useState(false);

  const visibleItems = useMemo(() => {
    if (activeTab === "all") return portfolio;
    return portfolio.filter((item) => item.category === activeTab);
  }, [portfolio, activeTab]);

  const displayedItems =
    compactLimit && activeTab === "all" && !showAll
      ? visibleItems.slice(0, compactLimit)
      : visibleItems;
  const hiddenCount = visibleItems.length - displayedItems.length;

  useEffect(() => {
    if (!lightboxItem) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setLightboxItem(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lightboxItem]);

  return (
    <section
      id="portfolio"
      className="border-b border-[#E7E0D6] bg-white py-12 sm:py-16"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl space-y-2">
            <HeadingTag className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
              {sectionConfig?.title || "Живые фото из студии и зала в ТРК «Галерея»"}
            </HeadingTag>
            <p className="text-sm sm:text-base text-[#475569]">
              {sectionConfig?.subtitle ||
                "Нажмите на любую карточку, чтобы рассмотреть детали крупнее или сразу рассчитать похожий подарок."}
            </p>
          </div>

          {showPageLink && (
            <Link
              href="/portfolio"
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#F5F0E8] px-4 py-2.5 text-xs sm:text-sm font-bold text-[#0F172A] transition-colors hover:bg-[#EAE2D6] hover:text-[#E11D48]"
            >
              <span>Вся галерея работ</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </Link>
          )}
        </div>

        <div className="mt-6 flex flex-wrap gap-2">
          {PORTFOLIO_CATEGORIES.map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[44px] rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-colors ${
                  isSelected
                    ? "bg-[#0F172A] text-white shadow-xs"
                    : "bg-[#F5F0E8] text-[#0F172A] hover:bg-[#EAE2D6]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {displayedItems.map((item) => (
            <article
              key={item.id}
              className="group flex flex-col overflow-hidden rounded-2xl bg-[#FAF7F2] transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-lg"
            >
              <button
                type="button"
                onClick={() => setLightboxItem(item)}
                className="relative aspect-[4/3] w-full overflow-hidden bg-[#F3EDE2] text-left focus-visible:outline-2 focus-visible:outline-[#E11D48]"
                aria-label={`Увеличить работу: ${item.title}`}
              >
                <SafeImage
                  src={item.imageUrl}
                  alt={item.title}
                  labelFallback={item.shortLabel}
                  className="object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <div
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"
                  aria-hidden="true"
                />
                <div className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-xs transition-colors group-hover:bg-[#E11D48]">
                  <Maximize2 className="h-4 w-4" />
                </div>
                <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 text-white">
                  <span className="rounded-full bg-[#E11D48] px-2.5 py-1 font-mono-num text-xs font-bold">
                    {item.priceTag}
                  </span>
                  <span className="rounded-full bg-black/70 px-2.5 py-1 text-xs font-semibold backdrop-blur-xs">
                    {item.turnaroundTag}
                  </span>
                </div>
              </button>

              <div className="flex flex-1 flex-col p-5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  {item.sourcePlatform}
                </span>
                <h3 className="mt-1 font-display text-base font-bold leading-snug text-[#0F172A]">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                  {item.description}
                </p>

                <div className="mt-auto flex flex-wrap gap-2 pt-4">
                  {onOrderSimilar ? (
                    <button
                      type="button"
                      onClick={() => onOrderSimilar(resolveServiceIdForPortfolio(item))}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs sm:text-sm font-bold text-white transition-colors hover:bg-[#E11D48]"
                    >
                      <span>Заказать похожий</span>
                      <ArrowRight className="h-4 w-4 shrink-0" />
                    </button>
                  ) : (
                    <Link
                      href={`/services/${resolveServiceIdForPortfolio(item)}`}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs sm:text-sm font-bold text-white transition-colors hover:bg-[#E11D48]"
                    >
                      <span>Заказать похожий</span>
                      <ArrowRight className="h-4 w-4 shrink-0" />
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => setLightboxItem(item)}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] hover:bg-[#EAE2D6]"
                  >
                    Подробнее
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>

        {hiddenCount > 0 && (
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="inline-flex min-h-[46px] items-center justify-center rounded-xl bg-[#F5F0E8] px-6 py-2.5 text-sm font-bold text-[#0F172A] transition-colors hover:bg-[#EAE2D6]"
            >
              Показать ещё {hiddenCount} работ
            </button>
            {showPageLink && (
              <Link
                href="/portfolio"
                className="inline-flex min-h-[46px] items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-[#E11D48] transition-colors hover:text-[#BE123C]"
              >
                <span>Вся галерея</span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </Link>
            )}
          </div>
        )}
      </div>

      {lightboxItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={lightboxItem.title}
        >
          <div
            className="fixed inset-0 bg-[#0F172A]/80 backdrop-blur-xs"
            onClick={() => setLightboxItem(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 max-h-[90dvh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-[#E7E0D6] bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-4 border-b border-[#E7E0D6] px-5 py-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-[#E11D48]">
                  {lightboxItem.sourcePlatform}
                </span>
                <h3 className="font-display text-lg font-bold text-[#0F172A]">
                  {lightboxItem.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setLightboxItem(null)}
                aria-label="Закрыть просмотр"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:bg-rose-50 hover:text-[#E11D48]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2]">
                <SafeImage
                  src={lightboxItem.imageUrl}
                  alt={lightboxItem.title}
                  labelFallback={lightboxItem.shortLabel}
                  className="object-contain"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-rose-50 px-3 py-1 font-mono-num text-sm font-extrabold text-[#E11D48]">
                  {lightboxItem.priceTag}
                </span>
                <span className="rounded-full bg-[#FAF7F2] px-3 py-1 text-sm font-semibold text-[#0F172A] border border-[#E7E0D6]">
                  {lightboxItem.turnaroundTag}
                </span>
              </div>

              <p className="text-sm sm:text-base leading-relaxed text-[#475569]">
                {lightboxItem.description}
              </p>

              <div className="flex flex-wrap gap-3 pt-2">
                {onOrderSimilar ? (
                  <button
                    type="button"
                    onClick={() => {
                      const target = resolveServiceIdForPortfolio(lightboxItem);
                      setLightboxItem(null);
                      onOrderSimilar(target);
                    }}
                    className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#E11D48] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#BE123C]"
                  >
                    <span>Рассчитать похожий заказ</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <Link
                    href={`/services/${resolveServiceIdForPortfolio(lightboxItem)}`}
                    onClick={() => setLightboxItem(null)}
                    className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#E11D48] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#BE123C]"
                  >
                    <span>Перейти к услуге и расчёту</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                )}
                <a
                  href={lightboxItem.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-4 py-2.5 text-sm font-bold text-[#0F172A] hover:border-[#0F172A]"
                >
                  <span>Открыть источник</span>
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
