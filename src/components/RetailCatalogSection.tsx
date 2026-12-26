"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Gift } from "lucide-react";
import { ProductCard } from "@/components/ProductCard";
import { PRODUCT_CATEGORIES } from "@/lib/catalog";
import type {
  HomepageSectionConfig,
  ProductCategory,
  ProductItem,
  ShopSettings,
} from "@/types/cms";

interface RetailCatalogSectionProps {
  products: ProductItem[];
  settings: ShopSettings;
  sectionConfig?: HomepageSectionConfig;
}

const PRODUCT_TABS: Array<{ id: "all" | ProductCategory; label: string }> = [
  { id: "all", label: "Весь ассортимент зала" },
  ...PRODUCT_CATEGORIES.map((category) => ({
    id: category.id,
    label: category.label,
  })),
];

/**
 * Home storefront preview of in-stock retail gifts with cart buttons and deep links into /catalog.
 */
export function RetailCatalogSection({
  products,
  settings,
  sectionConfig,
}: RetailCatalogSectionProps) {
  const [activeCategory, setActiveCategory] = useState<"all" | ProductCategory>(
    "all"
  );
  const [showAll, setShowAll] = useState(false);

  const visibleProducts = useMemo(() => {
    if (activeCategory === "all") return products;
    return products.filter((item) => item.category === activeCategory);
  }, [products, activeCategory]);

  const displayedProducts =
    activeCategory === "all" && !showAll
      ? visibleProducts.slice(0, 8)
      : visibleProducts;
  const hiddenProductsCount = visibleProducts.length - displayedProducts.length;

  const activeCategoryHref =
    activeCategory === "all" ? "/catalog" : `/catalog/${activeCategory}`;

  return (
    <section
      id="catalog"
      className="border-b border-[#E7E0D6] bg-[#FAF7F2] py-12 sm:py-16"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl space-y-2">
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
              {sectionConfig?.title || "Витрина готовых подарков, аниме- и K-pop-мерча"}
            </h2>
            <p className="text-sm sm:text-base text-[#475569]">
              {sectionConfig?.subtitle ||
                "На цокольном этаже ТРК «Галерея» собраны сюрприз-боксы Skullpanda и Labubu, постеры Genshin Impact, азиатские сладости, подарочные коробки и уютная канцелярия. Открывайте любую карточку и собирайте заказ в корзину."}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Link
              href="/box-builder"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#E11D48] px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#BE123C]"
            >
              <Gift className="h-4 w-4 shrink-0" />
              <span>Собрать бокс</span>
            </Link>
            <Link
              href={activeCategoryHref}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs sm:text-sm font-bold text-[#0F172A] transition-colors hover:bg-[#EAE2D6] hover:text-[#E11D48]"
            >
              <span>Открыть каталог магазина</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </Link>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-2">
          {PRODUCT_TABS.map((tab) => {
            const isSelected = activeCategory === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveCategory(tab.id)}
                className={`min-h-[44px] rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-colors ${
                  isSelected
                    ? "bg-[#E11D48] text-white shadow-xs"
                    : "bg-white text-[#0F172A] hover:bg-[#F3EDE2]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div
          key={`${activeCategory}-${showAll}`}
          className="tab-content-enter mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4"
        >
          {displayedProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              settings={settings}
            />
          ))}
        </div>

        {hiddenProductsCount > 0 && (
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="inline-flex min-h-[46px] items-center justify-center rounded-xl bg-white px-6 py-2.5 text-sm font-bold text-[#0F172A] transition-colors hover:bg-[#EAE2D6]"
            >
              Показать ещё {hiddenProductsCount} товаров
            </button>
            <Link
              href={activeCategoryHref}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-[#E11D48] transition-colors hover:text-[#BE123C]"
            >
              <span>Весь каталог</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
