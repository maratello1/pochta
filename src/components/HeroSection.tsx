"use client";

import React, { useMemo, useState } from "react";
import { SafeImage } from "@/components/BrandLogo";
import { SlidingTabs } from "@/components/SlidingTabs";
import { resolveStorefrontLayout } from "@/data/initial-data";
import type { ServiceItem, ShopSettings } from "@/types/cms";

interface HeroSectionProps {
  settings: ShopSettings;
  services: ServiceItem[];
  onSelectService: (serviceId: string, variantMode?: "stock" | "order") => void;
}

const STUDIO_STAGE_IMAGE = "/images/hero-studio-stage.jpg";

/**
 * Full-width editorial gallery hero with a monumental single-ink display headline,
 * concise supporting copy, one primary action, and a wide interactive studio stage
 * showcasing custom print photography generated for the studio workbench.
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

    if (picked.length > 0) return picked.slice(0, 4);
    const fallback = services.filter((srv) => srv.active).slice(0, 4);
    return fallback.length > 0 ? fallback : services.slice(0, 4);
  }, [heroLayout.showcaseServiceIds, services]);

  const [selectedIndex, setSelectedIndex] = useState<number>(-1);
  const [priceMode, setPriceMode] = useState<"order" | "stock">("order");

  const activeService =
    selectedIndex >= 0 && selectedIndex < heroServices.length
      ? heroServices[selectedIndex]
      : null;

  const targetService = activeService ?? heroServices[0] ?? services[0];
  const stageImageSrc = activeService ? activeService.imageUrl : STUDIO_STAGE_IMAGE;
  const stageAlt = activeService
    ? activeService.title
    : "Студийный стол Почты Радости: керамическая кружка с принтом, фотографии 10×15, металлический диплом и подарочная коробка";

  return (
    <section className="bg-white pt-10 pb-14 sm:pt-14 sm:pb-20 lg:pt-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="hero-reveal mx-auto max-w-5xl text-center">
          <h1 className="font-display text-[clamp(2rem,5.2vw,4.2rem)] font-extrabold tracking-[-0.03em] text-[#111318] leading-[1.03]">
            {heroLayout.titleMain} {heroLayout.titleAccent}
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[#525866]">
            Кружки, футболки, дипломы на металле и готовые подарки в ТРК «Галерея», цокольный этаж.
          </p>

          <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-4">
            <SlidingTabs<"order" | "stock">
              ariaLabel="Формат заказа"
              value={priceMode}
              onChange={setPriceMode}
              options={[
                {
                  id: "order",
                  label: "На заказ",
                  activeTone: "dark",
                },
                {
                  id: "stock",
                  label: "Из наличия",
                  activeTone: "dark",
                },
              ]}
            />

            <button
              type="button"
              onClick={() => {
                if (targetService) {
                  onSelectService(targetService.id, priceMode);
                }
              }}
              className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center rounded-full bg-[#E11D48] px-7 py-3 text-sm font-bold text-white transition-colors hover:bg-[#BE123C]"
            >
              {activeService
                ? `Настроить «${activeService.shortLabel}»`
                : heroLayout.primaryCtaText}
            </button>
          </div>
        </div>

        <div className="mt-10 sm:mt-12">
          <div className="relative aspect-[16/10] sm:aspect-[16/9] lg:aspect-[21/9] w-full overflow-hidden rounded-3xl bg-[#F4F5F7]">
            <SafeImage
              key={stageImageSrc}
              src={stageImageSrc}
              alt={stageAlt}
              priority
              sizes="(max-width: 768px) 100vw, 1280px"
              labelFallback="Почта Радости"
              className="object-cover transition-transform duration-500"
            />
          </div>

          <div
            className="mt-5 grid grid-cols-2 gap-x-4 gap-y-2 border-b border-[#E4E7EC] pb-4 lg:grid-cols-4"
            role="group"
            aria-label="Популярные направления печати"
          >
            {heroServices.map((srv, idx) => {
              const isSelected = idx === selectedIndex;
              const price =
                priceMode === "stock" && srv.priceStock !== null
                  ? srv.priceStock
                  : srv.priceOrder;
              return (
                <button
                  key={srv.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedIndex(isSelected ? -1 : idx)}
                  className={`group min-h-[48px] rounded-xl px-3 py-2.5 text-left transition-colors ${
                    isSelected
                      ? "bg-[#111318] text-white"
                      : "bg-transparent text-[#111318] hover:bg-[#F4F5F7]"
                  }`}
                >
                  <span className="block text-sm font-semibold leading-snug">
                    {srv.shortLabel}
                  </span>
                  <span
                    className={`mt-0.5 block font-mono-num text-sm ${
                      isSelected ? "text-slate-300" : "text-[#525866]"
                    }`}
                  >
                    {priceMode === "stock" && srv.priceStock !== null
                      ? `в наличии ${price} ₽`
                      : `от ${price} ₽`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
