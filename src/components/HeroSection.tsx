"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  MapPin,
  Send,
  Star,
} from "lucide-react";
import { SafeImage } from "@/components/BrandLogo";
import { SlidingTabs } from "@/components/SlidingTabs";
import { resolveStorefrontLayout } from "@/data/initial-data";
import type { ServiceItem, ShopSettings } from "@/types/cms";

interface HeroSectionProps {
  settings: ShopSettings;
  services: ServiceItem[];
  onSelectService: (serviceId: string, variantMode?: "stock" | "order") => void;
}

/**
 * Above-the-fold hero section styled as a craft-paper postal studio showcase
 * with an interactive switcher, direct Stock/Custom price toggle, and CMS-driven structure.
 */
export function HeroSection({
  settings,
  services,
  onSelectService,
}: HeroSectionProps) {
  const heroLayout = useMemo(
    () => resolveStorefrontLayout(settings.layout).hero,
    [settings.layout]
  );

  const heroServices = useMemo(() => {
    const picked = heroLayout.showcaseServiceIds
      .map((id) => services.find((srv) => srv.id === id && srv.active))
      .filter((item): item is ServiceItem => Boolean(item));

    if (picked.length > 0) return picked;
    const fallback = services.filter((srv) => srv.active).slice(0, 4);
    return fallback.length > 0 ? fallback : services.slice(0, 4);
  }, [heroLayout.showcaseServiceIds, services]);

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [priceMode, setPriceMode] = useState<"order" | "stock">("order");

  const activeService =
    heroServices[selectedIndex < heroServices.length ? selectedIndex : 0] ??
    heroServices[0] ??
    services[0];

  const activePrice =
    priceMode === "stock" && activeService?.priceStock !== null
      ? activeService.priceStock
      : activeService?.priceOrder ?? 400;

  return (
    <section className="studio-paper-grid relative overflow-hidden border-b border-[#E7E0D6] py-8 sm:py-12 lg:py-16">
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:gap-10 lg:px-8">
        <div className="lg:col-span-7 space-y-6">
          <div className="space-y-3">
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#0F172A] leading-[1.12]">
              {heroLayout.titleMain}{" "}
              <span className="text-[#E11D48]">{heroLayout.titleAccent}</span>
            </h1>

            <p className="max-w-2xl text-base sm:text-lg leading-relaxed text-[#475569]">
              {heroLayout.subtitle}
            </p>

            <ul className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-0.5 text-xs sm:text-sm font-semibold text-[#0F172A]">
              <li className="inline-flex items-center gap-1.5">
                <Clock className="h-4 w-4 shrink-0 text-[#E11D48]" aria-hidden="true" />
                <span>Печать от 30 мин</span>
              </li>
              <li className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />
                <span>ТРК «Галерея», −1 этаж · {settings.hours}</span>
              </li>
              <li className="inline-flex items-center gap-1.5">
                <Star className="h-4 w-4 shrink-0 fill-amber-500 text-amber-500" aria-hidden="true" />
                <span>4.7 в 2ГИС</span>
              </li>
            </ul>
          </div>

          <SlidingTabs<"order" | "stock">
            ariaLabel="Формат заказа"
            value={priceMode}
            onChange={setPriceMode}
            options={[
              {
                id: "order",
                label: "На заказ с вашим фото",
                activeTone: "rose",
              },
              {
                id: "stock",
                label: "Из наличия в зале",
                activeTone: "dark",
              },
            ]}
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (activeService) {
                  onSelectService(activeService.id, priceMode);
                }
              }}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#E11D48] px-6 py-3.5 text-sm sm:text-base font-bold text-white shadow-md shadow-rose-900/15 transition-[background-color,transform] duration-150 hover:bg-[#BE123C] active:scale-[0.98]"
            >
              <span>{heroLayout.primaryCtaText}</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </button>

            {heroLayout.secondaryCtaVisible && (
              <a
                href={settings.telegramManagerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border-2 border-[#0F172A] bg-white px-5 py-3.5 text-sm sm:text-base font-bold text-[#0F172A] transition-colors hover:bg-[#0F172A] hover:text-white"
              >
                <Send className="h-4 w-4 shrink-0" />
                <span>Менеджер {settings.telegramManagerHandle}</span>
              </a>
            )}

            {heroLayout.expressCtaVisible && (
              <Link
                href="/express"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-sky-300 bg-sky-50 px-4 py-3 text-xs sm:text-sm font-bold text-[#0369A1] transition-colors hover:border-[#0284C7] hover:bg-sky-100"
              >
                <Clock className="h-4 w-4 shrink-0" />
                <span>Экспресс к ПВЗ Ozon (30 мин)</span>
              </Link>
            )}
          </div>
        </div>

        <div className="lg:col-span-5">
          {activeService && (
            <div className="postal-airmail-border rounded-3xl p-2 shadow-xl shadow-slate-900/10">
              <div className="rounded-[20px] bg-white p-4 sm:p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#E7E0D6] pb-3">
                  <div>
                    <h2 className="font-display text-base sm:text-lg font-bold text-[#0F172A]">
                      {activeService.shortLabel}
                    </h2>
                  </div>
                  <div className="text-right">
                    <div className="text-[13px] font-medium text-[#475569]">
                      {priceMode === "stock" && activeService.priceStock !== null
                        ? "В наличии в зале"
                        : "На заказ"}
                    </div>
                    <div className="font-mono-num text-lg font-extrabold text-[#E11D48]">
                      {activePrice}&nbsp;₽
                    </div>
                  </div>
                </div>

                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#F3EDE2]">
                  <SafeImage
                    src={activeService.imageUrl}
                    alt={activeService.title}
                    priority
                    labelFallback={activeService.shortLabel}
                    className="object-cover transition-transform duration-500"
                  />
                  <div
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent"
                    aria-hidden="true"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                    <div className="mb-1 text-[13px] font-semibold text-white/90">
                      {activeService.turnaround}
                    </div>
                    <p className="text-sm font-semibold leading-snug text-white drop-shadow-sm">
                      {activeService.title}
                    </p>
                  </div>
                </div>

                <div className="mt-3.5 grid grid-cols-2 gap-2">
                  {heroServices.map((srv, idx) => {
                    const isSelected = idx === selectedIndex;
                    return (
                      <button
                        key={srv.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setSelectedIndex(idx)}
                        className={`min-h-[44px] rounded-xl border px-3 py-2 text-left text-[13px] font-bold transition-colors ${
                          isSelected
                            ? "border-[#E11D48]/45 bg-rose-50/90 text-[#E11D48] shadow-2xs"
                            : "border-transparent bg-[#FAF7F2] text-[#0F172A] hover:border-[#E7E0D6] hover:bg-[#F3EDE2]"
                        }`}
                      >
                        <span className="block leading-tight">{srv.shortLabel}</span>
                        <span className="mt-0.5 block font-mono-num text-[13px] font-semibold text-[#475569]">
                          от {srv.priceStock ?? srv.priceOrder}&nbsp;₽
                        </span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => onSelectService(activeService.id, priceMode)}
                  className="mt-3.5 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#E11D48]"
                >
                  <span>Оформить «{activeService.shortLabel}»</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
