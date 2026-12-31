"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Heart, Search, SlidersHorizontal } from "lucide-react";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { useCart } from "@/components/CartProvider";
import { CompareDrawer } from "@/components/CompareDrawer";
import { ProductCard } from "@/components/ProductCard";
import { QuickViewModal, type QuickViewTarget } from "@/components/QuickViewModal";
import {
  getProductCategoryLabel,
  PRODUCT_CATEGORIES,
} from "@/lib/catalog";
import { smartSearchCatalog } from "@/lib/search";
import type { ProductCategory, ProductItem, ShopSettings } from "@/types/cms";

interface CatalogBrowserClientProps {
  products: ProductItem[];
  settings: ShopSettings;
  activeCategory?: ProductCategory;
  initialQuery?: string;
}

type SortOption = "default" | "price-asc" | "price-desc" | "title";

/**
 * Interactive multi-page retail gift catalog with real category route tabs,
 * live search, in-stock toggle, sorting, and add-to-cart ProductCards.
 */
export function CatalogBrowserClient({
  products,
  settings,
  activeCategory,
  initialQuery = "",
}: CatalogBrowserClientProps) {
  const { isFavorite, favorites } = useCart();
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [minPriceInput, setMinPriceInput] = useState("");
  const [maxPriceInput, setMaxPriceInput] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("default");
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
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is ProductItem => Boolean(p))
        .map((item) => ({ kind: "product" as const, item })),
    [compareIds, products]
  );

  const favProductCount = useMemo(
    () =>
      favorites.filter(
        (fav) =>
          fav.kind === "product" &&
          products.some((p) => p.id === fav.itemId && (!activeCategory || p.category === activeCategory))
      ).length,
    [favorites, products, activeCategory]
  );

  const activeCategoryMeta = activeCategory
    ? PRODUCT_CATEGORIES.find((item) => item.id === activeCategory)
    : undefined;

  const searchOutcome = useMemo(() => {
    const parsedMin = minPriceInput.trim()
      ? Number.parseInt(minPriceInput, 10)
      : null;
    const parsedMax = maxPriceInput.trim()
      ? Number.parseInt(maxPriceInput, 10)
      : null;

    const smart = smartSearchCatalog({
      services: [],
      products,
      kind: "product",
      query: searchQuery,
      category: activeCategory ?? "all",
      onlyInStock,
      minPrice: Number.isFinite(parsedMin) ? parsedMin : null,
      maxPrice: Number.isFinite(parsedMax) ? parsedMax : null,
      sort: sortBy,
    });

    const filtered = onlyFavorites
      ? smart.products.filter((p) => isFavorite("product", p.id))
      : smart.products;

    return {
      products: filtered,
      correctedQuery: smart.correctedQuery,
    };
  }, [
    products,
    activeCategory,
    onlyInStock,
    onlyFavorites,
    isFavorite,
    searchQuery,
    minPriceInput,
    maxPriceInput,
    sortBy,
  ]);
  const filteredProducts = searchOutcome.products;

  const breadcrumbItems = activeCategoryMeta
    ? [
        { label: "Каталог подарков", href: "/catalog" },
        { label: activeCategoryMeta.label },
      ]
    : [{ label: "Каталог подарков" }];

  return (
    <section className="py-8 sm:py-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Breadcrumbs items={breadcrumbItems} />

        <div className="flex flex-col gap-4 rounded-3xl border border-[#E7E0D6] bg-white p-6 sm:p-8 shadow-xs md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl space-y-2">
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-[#0F172A]">
              {activeCategoryMeta
                ? activeCategoryMeta.label
                : "Каталог подарков, аниме- и K-pop-мерча"}
            </h1>
            <p className="text-sm sm:text-base text-[#475569]">
              {activeCategoryMeta
                ? activeCategoryMeta.shortDesc
                : "Более 1000 позиций в ТРК «Галерея», -1 этаж. Выбирайте готовые подарки, блайндбоксы, сладости и упаковку из наличия в Нальчике или добавляйте в единую корзину с печатью."}
            </p>
          </div>

          <Link
            href="/services"
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2.5 text-xs sm:text-sm font-bold text-white transition-colors hover:bg-[#E11D48]"
          >
            <span>Перейти к печати на заказ</span>
            <ArrowRight className="h-4 w-4 shrink-0" />
          </Link>
        </div>

        <nav
          aria-label="Категории каталога"
          className="mt-6 flex flex-wrap gap-2"
        >
          <Link
            href="/catalog"
            className={`inline-flex min-h-[44px] items-center rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-colors ${
              !activeCategory
                ? "bg-[#E11D48] text-white shadow-sm"
                : "border border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#E11D48]"
            }`}
          >
            Все категории ({products.length})
          </Link>
          {PRODUCT_CATEGORIES.map((category) => {
            const count = products.filter(
              (p) => p.category === category.id
            ).length;
            const isSelected = activeCategory === category.id;
            return (
              <Link
                key={category.id}
                href={`/catalog/${category.id}`}
                className={`inline-flex min-h-[44px] items-center rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-colors ${
                  isSelected
                    ? "bg-[#E11D48] text-white shadow-sm"
                    : "border border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#E11D48]"
                }`}
              >
                {category.label} ({count})
              </Link>
            );
          })}
        </nav>

        <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-[#E7E0D6] bg-white p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Поиск подарка: Skullpanda, Геншин, рамен, значки..."
                aria-label="Поиск по каталогу товаров"
                className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] pl-10 pr-4 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#E11D48] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setOnlyInStock((prev) => !prev)}
                aria-pressed={onlyInStock}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-4 py-2 text-xs sm:text-sm font-bold transition-colors ${
                  onlyInStock
                    ? "border-[#0F766E] bg-[#0F766E] text-white"
                    : "border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#0F766E]"
                }`}
              >
                <Check className="h-4 w-4 shrink-0" />
                <span>Только в наличии</span>
              </button>

              <button
                type="button"
                onClick={() => setOnlyFavorites((prev) => !prev)}
                aria-pressed={onlyFavorites}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-4 py-2 text-xs sm:text-sm font-bold transition-colors ${
                  onlyFavorites
                    ? "border-[#E11D48] bg-[#E11D48] text-white"
                    : "border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#E11D48]"
                }`}
              >
                <Heart className={`h-4 w-4 shrink-0 ${onlyFavorites ? "fill-current" : ""}`} />
                <span>Избранное ({favProductCount})</span>
              </button>

              <div className="flex items-center gap-2">
                <SlidersHorizontal
                  className="h-4 w-4 shrink-0 text-[#64748B]"
                  aria-hidden="true"
                />
                <select
                  aria-label="Сортировка товаров"
                  value={sortBy}
                  onChange={(event) => setSortBy(event.target.value as SortOption)}
                  className="min-h-[44px] rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 text-xs sm:text-sm font-semibold text-[#0F172A] focus:border-[#E11D48] focus:bg-white focus:outline-none"
                >
                  <option value="default">Сначала популярные</option>
                  <option value="price-asc">Сначала дешевле</option>
                  <option value="price-desc">Сначала дороже</option>
                  <option value="title">По названию (А–Я)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-dashed border-[#E7E0D6] pt-3">
            <span className="text-xs font-bold text-[#475569]">Цена ₽:</span>
            <input
              type="number"
              min={0}
              value={minPriceInput}
              onChange={(e) => setMinPriceInput(e.target.value)}
              placeholder="От"
              aria-label="Минимальная цена в рублях"
              className="min-h-[44px] w-24 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 font-mono-num text-xs font-bold text-[#0F172A]"
            />
            <span className="text-xs text-[#64748B]">—</span>
            <input
              type="number"
              min={0}
              value={maxPriceInput}
              onChange={(e) => setMaxPriceInput(e.target.value)}
              placeholder="До"
              aria-label="Максимальная цена в рублях"
              className="min-h-[44px] w-24 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 font-mono-num text-xs font-bold text-[#0F172A]"
            />
            {[
              { label: "До 500 ₽", min: "", max: "500" },
              { label: "500–1 500 ₽", min: "500", max: "1500" },
              { label: "От 1 500 ₽", min: "1500", max: "" },
            ].map((chip) => {
              const activeChip =
                minPriceInput === chip.min && maxPriceInput === chip.max;
              return (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => {
                    if (activeChip) {
                      setMinPriceInput("");
                      setMaxPriceInput("");
                    } else {
                      setMinPriceInput(chip.min);
                      setMaxPriceInput(chip.max);
                    }
                  }}
                  aria-pressed={activeChip}
                  className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold transition-colors ${
                    activeChip
                      ? "border-[#0F172A] bg-[#0F172A] text-white"
                      : "border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#0F172A]"
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
            {(minPriceInput || maxPriceInput || searchOutcome.correctedQuery) && (
              <button
                type="button"
                onClick={() => {
                  setMinPriceInput("");
                  setMaxPriceInput("");
                }}
                className="min-h-[44px] px-2 text-xs font-bold text-[#E11D48] hover:underline"
              >
                Сбросить цену
              </button>
            )}
          </div>

          {searchOutcome.correctedQuery && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-950">
              Исправлена раскладка клавиатуры: показаны товары по запросу «
              {searchOutcome.correctedQuery}».
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-[#475569]">
          <span>
            Показано позиций:{" "}
            <strong className="font-mono-num text-[#0F172A]">
              {filteredProducts.length}
            </strong>
            {activeCategory && ` в разделе «${getProductCategoryLabel(activeCategory)}»`}
          </span>
        </div>

        {filteredProducts.length === 0 ? (
          <div className="mt-6 rounded-3xl border border-dashed border-[#E7E0D6] bg-white p-8 text-center">
            <p className="font-display text-lg font-bold text-[#0F172A]">
              По заданным параметрам товары не найдены
            </p>
            <p className="mt-1 text-sm text-[#475569]">
              Попробуйте изменить поисковый запрос или открыть весь каталог подарков.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setOnlyInStock(false);
                  setOnlyFavorites(false);
                  setMinPriceInput("");
                  setMaxPriceInput("");
                  setSortBy("default");
                }}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#0F172A] px-5 py-2 text-sm font-bold text-white hover:bg-[#E11D48]"
              >
                Сбросить фильтры
              </button>
              {activeCategory && (
                <Link
                  href="/catalog"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-5 py-2 text-sm font-bold text-[#0F172A]"
                >
                  Весь каталог
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {filteredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                settings={settings}
                onQuickView={() =>
                  setQuickViewTarget({ kind: "product", item: product })
                }
                isCompared={compareIds.includes(product.id)}
                onToggleCompare={() => toggleCompare(product.id)}
              />
            ))}
          </div>
        )}
      </div>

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
    </section>
  );
}
