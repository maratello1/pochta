"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Clock, Gift, Search, Sparkles, X } from "lucide-react";
import { SafeImage } from "@/components/BrandLogo";
import { trackStoreEvent } from "@/lib/analytics";
import { INITIAL_STORE_DB } from "@/data/initial-data";
import { IS_STATIC_EXPORT } from "@/lib/asset-path";
import { smartSearchCatalog } from "@/lib/search";
import type { ProductItem, ServiceItem } from "@/types/cms";

interface SearchDialogProps {
  open: boolean;
  onClose: () => void;
}

interface SearchCatalogData {
  services: ServiceItem[];
  products: ProductItem[];
}

const QUICK_TAGS = [
  "Кружка",
  "Футболка",
  "Диплом",
  "Пазл",
  "Брелок",
  "Skullpanda",
  "Геншин",
  "Рамен",
];

const RECENT_SEARCHES_KEY = "pochta_recent_searches_v1";

function loadRecentSearches(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(
      window.localStorage.getItem(RECENT_SEARCHES_KEY) || "[]"
    ) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string").slice(0, 5)
      : [];
  } catch {
    return [];
  }
}

function pushRecentSearch(raw: string): string[] {
  const q = raw.trim();
  if (q.length < 2 || typeof window === "undefined") return loadRecentSearches();
  const next = [q, ...loadRecentSearches().filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(
    0,
    5
  );
  try {
    window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // Ignore private-browsing error
  }
  return next;
}

/**
 * Global storefront search modal across print services and retail gifts
 * with keyboard layout fix (QWERTY<->ЙЦУКЕН), typo tolerance, Arrow/Enter navigation, and search telemetry.
 */
export function SearchDialog({ open, onClose }: SearchDialogProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState("");
  const [catalog, setCatalog] = useState<SearchCatalogData | null>(null);
  const [loading, setLoading] = useState(false);
  const [recentQueries, setRecentQueries] = useState<string[]>([]);
  const [activeIdx, setActiveIdx] = useState<number>(-1);

  useEffect(() => {
    if (!open) return;

    const timer = window.setTimeout(() => {
      setRecentQueries(loadRecentSearches());
      setActiveIdx(-1);
      inputRef.current?.focus();
    }, 30);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open || catalog) return;
    let active = true;

    async function loadCatalog() {
      if (IS_STATIC_EXPORT) {
        setCatalog({
          services: INITIAL_STORE_DB.services.filter((s) => s.active),
          products: INITIAL_STORE_DB.products,
        });
        return;
      }
      setLoading(true);
      try {
        const res = await fetch("/api/cms");
        if (!res.ok) return;
        const data = (await res.json()) as Partial<SearchCatalogData>;
        if (!active) return;
        setCatalog({
          services: Array.isArray(data.services)
            ? data.services.filter((s) => s.active)
            : [],
          products: Array.isArray(data.products) ? data.products : [],
        });
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadCatalog();
    return () => {
      active = false;
    };
  }, [open, catalog]);

  const normalizedQuery = query.trim();

  const searchResult = useMemo(() => {
    if (!catalog) {
      return {
        services: [] as ServiceItem[],
        products: [] as ProductItem[],
        correctedQuery: null as string | null,
        totalMatches: 0,
      };
    }
    if (!normalizedQuery) {
      return {
        services: catalog.services.slice(0, 4),
        products: catalog.products.slice(0, 4),
        correctedQuery: null,
        totalMatches: catalog.services.length + catalog.products.length,
      };
    }
    const res = smartSearchCatalog({
      services: catalog.services,
      products: catalog.products,
      query: normalizedQuery,
    });
    return {
      services: res.services.slice(0, 6),
      products: res.products.slice(0, 6),
      correctedQuery: res.correctedQuery,
      totalMatches: res.totalMatches,
    };
  }, [catalog, normalizedQuery]);

  // Debounced anonymous search demand & zero-result analytics
  useEffect(() => {
    if (!open || !catalog || normalizedQuery.length < 2) return;
    const timer = window.setTimeout(() => {
      trackStoreEvent({
        eventType: "search",
        queryText: normalizedQuery.slice(0, 80),
        resultsCount: searchResult.totalMatches,
      });
    }, 550);
    return () => window.clearTimeout(timer);
  }, [open, catalog, normalizedQuery, searchResult.totalMatches]);

  const flatHrefs = useMemo(
    () => [
      ...searchResult.services.map((s) => `/services/${s.id}`),
      ...searchResult.products.map((p) => `/product/${p.id}`),
    ],
    [searchResult.services, searchResult.products]
  );

  function handleSelectResult(href: string) {
    if (normalizedQuery.length >= 2) {
      setRecentQueries(pushRecentSearch(normalizedQuery));
    }
    onClose();
    router.push(href);
  }

  function handleInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (flatHrefs.length === 0) {
      if (event.key === "Enter" && normalizedQuery) {
        setRecentQueries(pushRecentSearch(normalizedQuery));
        onClose();
        router.push(`/catalog?q=${encodeURIComponent(normalizedQuery)}`);
      }
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIdx((prev) => (prev + 1) % flatHrefs.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIdx((prev) => (prev <= 0 ? flatHrefs.length - 1 : prev - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const targetHref =
        activeIdx >= 0 && flatHrefs[activeIdx]
          ? flatHrefs[activeIdx]
          : flatHrefs[0];
      if (targetHref) {
        handleSelectResult(targetHref);
      }
    }
  }

  if (!open) return null;

  const hasResults =
    searchResult.services.length > 0 || searchResult.products.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center p-3 pt-6 sm:p-6 sm:pt-14"
      role="dialog"
      aria-modal="true"
      aria-label="Умный поиск по каталогу и услугам"
    >
      <div
        className="fixed inset-0 bg-[#0F172A]/70 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[85dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#E7E0D6] bg-white shadow-2xl">
        <div className="flex items-center gap-2 border-b border-[#E7E0D6] bg-[#FAF7F2] px-4 py-3">
          <Search className="h-5 w-5 shrink-0 text-[#E11D48]" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(-1);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="Найти кружку, футболку, Skullpanda, Геншин (понимает раскладку и опечатки)..."
            aria-label="Поисковый запрос"
            className="min-h-[44px] flex-1 bg-transparent text-sm sm:text-base font-medium text-[#0F172A] placeholder:text-[#64748B] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть поиск"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#E11D48] hover:text-[#E11D48]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 border-b border-[#E7E0D6] px-4 py-2.5">
          {recentQueries.map((rq) => (
            <button
              key={`recent-${rq}`}
              type="button"
              onClick={() => setQuery(rq)}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold text-[#0284C7] hover:border-[#0284C7]"
            >
              <Clock className="h-3 w-3 shrink-0" />
              <span>{rq}</span>
            </button>
          ))}
          {QUICK_TAGS.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setQuery(tag)}
              className="min-h-[44px] rounded-full border border-[#E7E0D6] bg-[#FAF7F2] px-3 py-1 text-xs font-semibold text-[#0F172A] hover:border-[#E11D48] hover:text-[#E11D48]"
            >
              {tag}
            </button>
          ))}
          <Link
            href="/box-builder"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-[#E11D48]/30 bg-rose-50 px-3 py-1 text-xs font-bold text-[#E11D48] hover:bg-[#E11D48] hover:text-white"
          >
            <Gift className="h-3.5 w-3.5 shrink-0" />
            <span>Собрать бокс</span>
          </Link>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {searchResult.correctedQuery && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-950">
              Исправлена раскладка клавиатуры: показаны результаты для{" "}
              <button
                type="button"
                onClick={() => setQuery(searchResult.correctedQuery!)}
                className="font-bold text-[#E11D48] underline"
              >
                «{searchResult.correctedQuery}»
              </button>
            </div>
          )}

          {loading && !catalog ? (
            <div className="py-10 text-center text-sm text-[#475569]">
              Загружаем каталог подарков и услуг…
            </div>
          ) : !hasResults ? (
            <div className="rounded-2xl border border-dashed border-[#E7E0D6] bg-[#FAF7F2] p-8 text-center">
              <p className="font-display text-base font-bold text-[#0F172A]">
                По запросу «{query}» ничего не найдено
              </p>
              <p className="mt-1 text-xs sm:text-sm text-[#475569]">
                Попробуйте другое слово или откройте полный каталог всех подарков
                и сувениров.
              </p>
            </div>
          ) : (
            <>
              {searchResult.services.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#E11D48]">
                    <span className="inline-flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5" />
                      {normalizedQuery
                        ? "Услуги фотопечати"
                        : "Популярные услуги студии"}
                    </span>
                    <Link
                      href="/services"
                      onClick={onClose}
                      className="text-[#475569] hover:text-[#E11D48]"
                    >
                      Все услуги →
                    </Link>
                  </div>
                  <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {searchResult.services.map((srv, idx) => {
                      const highlighted = activeIdx === idx;
                      return (
                        <li key={srv.id}>
                          <Link
                            href={`/services/${srv.id}`}
                            onClick={() => {
                              if (normalizedQuery.length >= 2) {
                                pushRecentSearch(normalizedQuery);
                              }
                              onClose();
                            }}
                            className={`flex items-center gap-3 rounded-2xl border p-2.5 transition-colors ${
                              highlighted
                                ? "border-[#E11D48] bg-rose-50"
                                : "border-[#E7E0D6] bg-[#FAF7F2] hover:border-[#E11D48] hover:bg-white"
                            }`}
                          >
                            <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-[#E7E0D6] bg-white">
                              <SafeImage
                                src={srv.imageUrl}
                                alt={srv.shortLabel}
                                labelFallback={srv.shortLabel}
                                className="object-cover"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs sm:text-sm font-bold text-[#0F172A]">
                                {srv.shortLabel}
                              </div>
                              <div className="font-mono-num text-xs font-extrabold text-[#E11D48]">
                                от {srv.priceStock ?? srv.priceOrder} ₽ ·{" "}
                                <span className="font-sans font-medium text-[#475569]">
                                  {srv.turnaround}
                                </span>
                              </div>
                            </div>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {searchResult.products.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#FF6A00]">
                    <span className="inline-flex items-center gap-1.5">
                      <Gift className="h-3.5 w-3.5" />
                      {normalizedQuery
                        ? "Готовые подарки из зала"
                        : "Популярные товары в наличии"}
                    </span>
                    <Link
                      href="/catalog"
                      onClick={onClose}
                      className="text-[#475569] hover:text-[#E11D48]"
                    >
                      Весь каталог →
                    </Link>
                  </div>
                  <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {searchResult.products.map((prod, idx) => {
                      const highlighted =
                        activeIdx === searchResult.services.length + idx;
                      return (
                        <li key={prod.id}>
                          <Link
                            href={`/product/${prod.id}`}
                            onClick={() => {
                              if (normalizedQuery.length >= 2) {
                                pushRecentSearch(normalizedQuery);
                              }
                              onClose();
                            }}
                            className={`flex items-center gap-3 rounded-2xl border p-2.5 transition-colors ${
                              highlighted
                                ? "border-[#E11D48] bg-rose-50"
                                : "border-[#E7E0D6] bg-[#FAF7F2] hover:border-[#E11D48] hover:bg-white"
                            }`}
                          >
                            <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-[#E7E0D6] bg-white">
                              <SafeImage
                                src={prod.imageUrl}
                                alt={prod.shortLabel}
                                labelFallback={prod.shortLabel}
                                className="object-cover"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs sm:text-sm font-bold text-[#0F172A]">
                                {prod.shortLabel}
                              </div>
                              <div className="font-mono-num text-xs font-extrabold text-[#E11D48]">
                                {prod.priceDisplay}
                              </div>
                            </div>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[#E7E0D6] bg-[#FAF7F2] px-4 py-3">
          <span className="text-xs text-[#64748B]">
            Стрелки ↑↓ и Enter для выбора · Esc закрыть
          </span>
          <Link
            href={
              normalizedQuery
                ? `/catalog?q=${encodeURIComponent(normalizedQuery)}`
                : "/catalog"
            }
            onClick={() => {
              if (normalizedQuery.length >= 2) {
                pushRecentSearch(normalizedQuery);
              }
              onClose();
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#E11D48]"
          >
            <span>Искать в каталоге</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
