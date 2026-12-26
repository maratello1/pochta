"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  TicketPercent,
} from "lucide-react";
import { SafeImage } from "@/components/BrandLogo";
import { CartQuantityButton } from "@/components/CartQuantityButton";
import { GiftCertificateStudio } from "@/components/GiftCertificateStudio";
import { SlidingTabs } from "@/components/SlidingTabs";
import {
  extractBasePrice,
  isPriceEstimate,
  isSameDayReady,
} from "@/lib/catalog";
import type {
  HomepageSectionConfig,
  ProductItem,
  ServiceItem,
} from "@/types/cms";

interface GiftFinderSectionProps {
  services: ServiceItem[];
  products: ProductItem[];
  onSelectService: (serviceId: string) => void;
  sectionConfig?: HomepageSectionConfig;
}

type RecipientFilter =
  | "all"
  | "her"
  | "him"
  | "kids_anime"
  | "friend_colleague"
  | "teacher_boss"
  | "driver";

type OccasionFilter =
  | "all"
  | "birthday"
  | "fast_30m"
  | "school_diploma"
  | "box_sweets";

type BudgetFilter = "all" | "under_450" | "450_1000" | "over_1000";

const RECIPIENT_OPTIONS: Array<{ id: RecipientFilter; label: string }> = [
  { id: "all", label: "Кому угодно" },
  { id: "her", label: "Маме / Для неё" },
  { id: "him", label: "Папе / Для него" },
  { id: "kids_anime", label: "Ребёнку / Аниме и K-pop" },
  { id: "friend_colleague", label: "Другу / Коллеге" },
  { id: "teacher_boss", label: "Учителю / Руководителю" },
  { id: "driver", label: "Автолюбителю" },
];

const OCCASION_OPTIONS: Array<{ id: OccasionFilter; label: string }> = [
  { id: "all", label: "Любой повод" },
  { id: "birthday", label: "День рождения" },
  { id: "fast_30m", label: "Срочно за 30 мин (к ПВЗ Ozon)" },
  { id: "school_diploma", label: "Выпускной / Награда" },
  { id: "box_sweets", label: "Сюрприз-бокс и сладости" },
];

const BUDGET_OPTIONS: Array<{ id: BudgetFilter; label: string }> = [
  { id: "all", label: "Любой бюджет" },
  { id: "under_450", label: "До 450 ₽" },
  { id: "450_1000", label: "450–1 000 ₽" },
  { id: "over_1000", label: "От 1 000 ₽" },
];

interface FinderCandidate {
  key: string;
  kind: "service" | "product";
  id: string;
  title: string;
  shortLabel: string;
  priceDisplay: string;
  unitPrice: number;
  imageUrl: string;
  tag: string;
  score: number;
  href: string;
  service?: ServiceItem;
  product?: ProductItem;
}

function matchesBudget(price: number | null, budget: BudgetFilter): boolean {
  if (budget === "all") return true;
  if (price === null) return false;
  if (budget === "under_450") return price <= 450;
  if (budget === "450_1000") return price >= 450 && price <= 1000;
  return price >= 1000;
}

function computeCandidateScore(
  text: string,
  category: string,
  kind: "service" | "product",
  sameDay: boolean,
  recipient: RecipientFilter,
  occasion: OccasionFilter
): number {
  let score = 1;
  const hay = text.toLowerCase();

  if (recipient === "her") {
    if (/подуш|круж|фото|рамк|шоппер|шоколад|короб/.test(hay)) score += 4;
  } else if (recipient === "him") {
    if (/брелок|авто|футболк|диплом|рамен|игра|модел/.test(hay)) score += 4;
  } else if (recipient === "kids_anime") {
    if (
      category === "anime_kpop" ||
      category === "blindboxes_toys" ||
      /аниме|k-pop|kor|лабубу|skullpanda|корги|пазл|знач/.test(hay)
    ) {
      score += 5;
    }
  } else if (recipient === "friend_colleague") {
    if (/круж|футболк|бокс|игр|блокнот|булдак|антистресс/.test(hay)) score += 4;
  } else if (recipient === "teacher_boss") {
    if (category === "frames_diplomas" || /диплом|рамк|ручк|блокнот|шоколад/.test(hay)) {
      score += 5;
    }
  } else if (recipient === "driver") {
    if (/авто|госномер|обложк|глаза|модел/.test(hay)) score += 6;
  }

  if (occasion === "birthday") {
    if (kind === "service" || /подар|бокс|круж|подуш|короб/.test(hay)) score += 3;
  } else if (occasion === "fast_30m") {
    if (sameDay || kind === "product") score += 5;
    else score -= 3;
  } else if (occasion === "school_diploma") {
    if (category === "frames_diplomas" || category === "stationery" || /диплом|пазл|блокнот/.test(hay)) {
      score += 6;
    }
  } else if (occasion === "box_sweets") {
    if (category === "packaging_sweets" || category === "blindboxes_toys" || /бокс|шоколад|булдак|короб/.test(hay)) {
      score += 6;
    }
  }

  return score;
}

/**
 * Competitor-inspired (PichShop & NetPrint) quick Gift Finder wizard + Digital Gift Certificate generator.
 */
export function GiftFinderSection({
  services,
  products,
  onSelectService,
  sectionConfig,
}: GiftFinderSectionProps) {
  const [activeTab, setActiveTab] = useState<"finder" | "certificate">("finder");
  const [recipient, setRecipient] = useState<RecipientFilter>("all");
  const [showMoreIdeas, setShowMoreIdeas] = useState<boolean>(false);
  const [occasion, setOccasion] = useState<OccasionFilter>("all");
  const [budget, setBudget] = useState<BudgetFilter>("all");

  const candidates = useMemo<FinderCandidate[]>(() => {
    const list: FinderCandidate[] = [];

    for (const srv of services) {
      if (!srv.active) continue;
      const basePrice = srv.priceStock ?? srv.priceOrder;
      if (!matchesBudget(basePrice, budget)) continue;

      const fullText = `${srv.title} ${srv.description} ${srv.turnaround}`;
      const sameDay = isSameDayReady(srv);
      if (occasion === "fast_30m" && !sameDay) continue;

      const score = computeCandidateScore(
        fullText,
        srv.category,
        "service",
        sameDay,
        recipient,
        occasion
      );

      list.push({
        key: `srv-${srv.id}`,
        kind: "service",
        id: srv.id,
        title: srv.title,
        shortLabel: srv.shortLabel,
        priceDisplay: srv.priceDisplay,
        unitPrice: srv.priceOrder,
        imageUrl: srv.imageUrl,
        tag: `Печать · ${srv.turnaround}`,
        score,
        href: `/services/${srv.id}`,
        service: srv,
      });
    }

    for (const prod of products) {
      if (!prod.inStock) continue;
      const numeric = prod.variants?.[0]?.price ?? extractBasePrice(prod.priceDisplay);
      if (!matchesBudget(numeric, budget)) continue;

      const fullText = `${prod.title} ${prod.description}`;
      const score = computeCandidateScore(
        fullText,
        prod.category,
        "product",
        true,
        recipient,
        occasion
      );

      list.push({
        key: `prod-${prod.id}`,
        kind: "product",
        id: prod.id,
        title: prod.title,
        shortLabel: prod.shortLabel,
        priceDisplay: prod.priceDisplay,
        unitPrice: numeric ?? 0,
        imageUrl: prod.imageUrl,
        tag: "В наличии в зале",
        score,
        href: `/product/${prod.id}`,
        product: prod,
      });
    }

    return list.sort((a, b) => b.score - a.score).slice(0, 6);
  }, [services, products, recipient, occasion, budget]);

  return (
    <section
      id="gift-finder"
      className="bg-[#F4F5F7] py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl space-y-2">
            <h2 className="font-display text-2xl sm:text-[30px] font-extrabold tracking-[-0.02em] text-[#111318]">
              {sectionConfig?.title ||
                "Подбор подарка за 15 секунд или электронный сертификат"}
            </h2>
            <p className="text-base text-[#525866]">
              {sectionConfig?.subtitle ||
                "Укажите получателя, повод и бюджет, и сразу покажем лучшие готовые подарки или фотосувениры. Не знаете, что выбрать? Оформите подарочный сертификат."}
            </p>
          </div>

          <SlidingTabs<"finder" | "certificate">
            ariaLabel="Режим подбора"
            value={activeTab}
            onChange={setActiveTab}
            className="bg-white"
            options={[
              {
                id: "finder",
                activeTone: "dark",
                label: (
                  <>
                    <Sparkles className="h-4 w-4 shrink-0" />
                    <span>Подобрать подарок</span>
                  </>
                ),
              },
              {
                id: "certificate",
                activeTone: "dark",
                label: (
                  <>
                    <TicketPercent className="h-4 w-4 shrink-0" />
                    <span>Сертификат</span>
                  </>
                ),
              },
            ]}
          />
        </div>

        {activeTab === "finder" ? (
          <div key="finder-panel" className="tab-content-enter space-y-6">
            <div className="space-y-4 border-y border-[#E4E7EC] py-5">
              <div className="space-y-2">
                <span className="block text-sm font-semibold text-[#525866]">
                  Кому выбираем подарок
                </span>
                <div className="flex flex-wrap gap-2">
                  {RECIPIENT_OPTIONS.map((opt) => {
                    const selected = recipient === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setRecipient(opt.id)}
                        aria-pressed={selected}
                        className={`min-h-[44px] rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                          selected
                            ? "bg-[#111318] text-white"
                            : "bg-white text-[#111318] hover:bg-[#E4E7EC]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="space-y-2 lg:col-span-7">
                  <span className="block text-sm font-semibold text-[#525866]">
                    Повод или скорость
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {OCCASION_OPTIONS.map((opt) => {
                      const selected = occasion === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setOccasion(opt.id)}
                          aria-pressed={selected}
                          className={`min-h-[44px] rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                            selected
                              ? "bg-[#111318] text-white"
                              : "bg-white text-[#111318] hover:bg-[#E4E7EC]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2 lg:col-span-5">
                  <span className="block text-sm font-semibold text-[#525866]">
                    Бюджет
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {BUDGET_OPTIONS.map((opt) => {
                      const selected = budget === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setBudget(opt.id)}
                          aria-pressed={selected}
                          className={`min-h-[44px] rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                            selected
                              ? "bg-[#E11D48] text-white"
                              : "bg-white text-[#111318] hover:bg-[#E4E7EC]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {candidates.length === 0 ? (
              <div className="rounded-2xl bg-white p-8 text-center space-y-3">
                <p className="text-base font-semibold text-[#111318]">
                  По такому сочетанию фильтров позиций не найдено.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setRecipient("all");
                    setOccasion("all");
                    setBudget("all");
                  }}
                  className="inline-flex min-h-[44px] items-center rounded-full bg-[#111318] px-5 text-sm font-semibold text-white hover:bg-[#E11D48]"
                >
                  Показать все идеи
                </button>
              </div>
            ) : (
              (() => {
                const isDefaultFinder =
                  recipient === "all" && occasion === "all" && budget === "all";
                const visibleCandidates =
                  isDefaultFinder && !showMoreIdeas
                    ? candidates.slice(0, 3)
                    : candidates;
                const hiddenIdeasCount =
                  candidates.length - visibleCandidates.length;
                return (
                  <>
                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                      {visibleCandidates.map((item) => (
                        <article
                          key={item.key}
                          className="flex flex-col justify-between rounded-2xl bg-white p-5 transition-colors hover:bg-white/95"
                        >
                          <div className="flex items-start gap-4">
                            <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#F4F5F7]">
                              <SafeImage
                                src={item.imageUrl}
                                alt={item.title}
                                labelFallback={item.shortLabel}
                                className="object-cover"
                              />
                            </div>
                            <div className="min-w-0 flex-1 space-y-1">
                              <span className="block text-sm font-medium text-[#525866]">
                                {item.tag}
                              </span>
                              <h3 className="font-display text-base font-bold text-[#111318] leading-snug">
                                {item.title}
                              </h3>
                              <div className="font-mono-num text-base font-bold text-[#E11D48]">
                                {item.priceDisplay}
                              </div>
                            </div>
                          </div>

                          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#E4E7EC] pt-3">
                            {item.kind === "service" ? (
                              <button
                                type="button"
                                onClick={() => onSelectService(item.id)}
                                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#111318] px-3.5 text-sm font-semibold text-white hover:bg-[#E11D48]"
                              >
                                <Sparkles className="h-4 w-4 shrink-0" />
                                <span>Примерить макет</span>
                              </button>
                            ) : item.product ? (
                              (() => {
                                const prod = item.product;
                                const firstVar = prod.variants?.[0];
                                const unitPrice =
                                  firstVar?.price ?? extractBasePrice(prod.priceDisplay) ?? 0;
                                return (
                                  <CartQuantityButton
                                    addInput={{
                                      kind: "product",
                                      itemId: prod.id,
                                      title: prod.title,
                                      shortLabel: prod.shortLabel,
                                      imageUrl: prod.imageUrl,
                                      priceDisplay: firstVar
                                        ? `${firstVar.price} ₽`
                                        : prod.priceDisplay,
                                      unitPrice,
                                      priceIsEstimate:
                                        !firstVar && isPriceEstimate(prod.priceDisplay),
                                      variantId: firstVar?.id,
                                      variantLabel:
                                        firstVar?.label ?? "Готовый подарок в зале",
                                      wholesaleEligible: false,
                                      href: item.href,
                                    }}
                                    idleClassName="bg-[#E11D48] text-white hover:bg-[#BE123C]"
                                    className="flex-1"
                                  />
                                );
                              })()
                            ) : null}

                            <Link
                              href={item.href}
                              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#F4F5F7] px-3.5 text-sm font-semibold text-[#111318] hover:bg-[#E4E7EC]"
                            >
                              Открыть
                            </Link>
                          </div>
                        </article>
                      ))}
                    </div>

                    {hiddenIdeasCount > 0 && (
                      <div className="flex justify-center">
                        <button
                          type="button"
                          onClick={() => setShowMoreIdeas(true)}
                          className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-white px-6 text-sm font-semibold text-[#111318] transition-colors hover:bg-[#E4E7EC]"
                        >
                          Показать ещё {hiddenIdeasCount} идеи
                        </button>
                      </div>
                    )}
                  </>
                );
              })()
            )}
          </div>
        ) : (
          <GiftCertificateStudio showStandaloneLink />
        )}
      </div>
    </section>
  );
}
