"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Scale, ShoppingBag, Trash2, X } from "lucide-react";
import { SafeImage } from "@/components/BrandLogo";
import { useCart } from "@/components/CartProvider";
import {
  extractBasePrice,
  getProductCategoryLabel,
  getServiceCategoryLabel,
  isPriceEstimate,
} from "@/lib/catalog";
import type { ProductItem, ServiceItem, ShopSettings } from "@/types/cms";

type CompareEntry =
  | { kind: "product"; item: ProductItem }
  | { kind: "service"; item: ServiceItem };

interface CompareDrawerProps {
  entries: CompareEntry[];
  settings: ShopSettings;
  onRemove: (id: string) => void;
  onClear: () => void;
}

function getEntryBasePrice(entry: CompareEntry): number | null {
  if (entry.kind === "service") return entry.item.priceOrder;
  const firstVar = entry.item.variants?.[0];
  if (firstVar) return firstVar.price;
  return extractBasePrice(entry.item.priceDisplay);
}

/**
 * Floating comparison dock + side-by-side modal for up to 3 products or print services.
 */
export function CompareDrawer({
  entries,
  settings,
  onRemove,
  onClear,
}: CompareDrawerProps) {
  const { addItem } = useCart();
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen]);

  if (entries.length === 0) return null;

  const prices = entries
    .map(getEntryBasePrice)
    .filter((p): p is number => typeof p === "number" && p > 0);
  const lowestPrice = prices.length > 1 ? Math.min(...prices) : null;

  return (
    <>
      <div
        data-compare-dock="true"
        role="region"
        aria-label="Панель сравнения позиций"
        className="no-print fixed bottom-4 left-4 right-4 z-[35] flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-[#0F172A] px-4 py-2.5 text-white shadow-2xl transition-[bottom,left,transform] duration-200 sm:bottom-5 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:flex-nowrap"
      >
        <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold">
          <Scale className="h-4 w-4 shrink-0 text-[#FF6A00]" />
          <span>Сравнение: {entries.length} из 3</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={entries.length < 2}
            onClick={() => setModalOpen(true)}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#E11D48] px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#BE123C] disabled:cursor-not-allowed disabled:bg-slate-600"
          >
            {entries.length < 2 ? "Выберите ещё 1" : "Сравнить"}
          </button>
          <button
            type="button"
            onClick={() => {
              setModalOpen(false);
              onClear();
            }}
            aria-label="Очистить сравнение"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-white/10 text-slate-200 hover:bg-white/20 hover:text-white"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Сравнение выбранных позиций"
        >
          <div
            className="fixed inset-0 bg-[#0F172A]/70 backdrop-blur-xs"
            onClick={() => setModalOpen(false)}
            aria-hidden="true"
          />
          <div className="modal-enter relative z-10 max-h-[90dvh] w-full max-w-5xl overflow-y-auto rounded-3xl border border-[#E7E0D6] bg-white p-5 sm:p-7 shadow-2xl">
            <div className="mb-5 flex items-center justify-between gap-3 border-b border-[#E7E0D6] pb-4">
              <div className="flex items-center gap-2">
                <Scale className="h-5 w-5 text-[#E11D48]" />
                <h2 className="font-display text-lg sm:text-2xl font-extrabold text-[#0F172A]">
                  Сравнение ({entries.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Закрыть сравнение"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#FAF7F2] text-[#0F172A] hover:bg-rose-50 hover:text-[#E11D48]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] border-collapse text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[#E7E0D6]">
                    <th className="w-36 py-3 pr-3 align-top text-xs font-bold uppercase tracking-wider text-[#64748B]">
                      Параметр
                    </th>
                    {entries.map((entry) => (
                      <th
                        key={entry.item.id}
                        className="px-3 pb-4 align-top"
                      >
                        <div className="relative mb-2.5 aspect-[4/3] w-full max-w-[220px] overflow-hidden rounded-xl bg-[#F3EDE2]">
                          <SafeImage
                            src={entry.item.imageUrl}
                            alt={entry.item.title}
                            labelFallback={entry.item.shortLabel}
                            className="object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => onRemove(entry.item.id)}
                            aria-label={`Убрать ${entry.item.shortLabel} из сравнения`}
                            className="absolute right-1.5 top-1.5 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-[#0F172A] shadow-xs hover:text-[#E11D48]"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="font-display text-sm font-bold leading-snug text-[#0F172A]">
                          {entry.item.shortLabel}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E0D6]">
                  <tr>
                    <td className="py-3 pr-3 font-semibold text-[#475569]">Цена</td>
                    {entries.map((entry) => {
                      const base = getEntryBasePrice(entry);
                      const isBest =
                        lowestPrice !== null && base !== null && base === lowestPrice;
                      return (
                        <td key={entry.item.id} className="px-3 py-3">
                          <div className="font-mono-num text-base font-extrabold text-[#E11D48]">
                            {entry.item.priceDisplay}
                          </div>
                          {isBest && (
                            <span className="mt-1 inline-block rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-[#0F766E]">
                              Выгоднее
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>

                  <tr>
                    <td className="py-3 pr-3 font-semibold text-[#475569]">
                      Категория
                    </td>
                    {entries.map((entry) => (
                      <td key={entry.item.id} className="px-3 py-3 text-[#0F172A]">
                        {entry.kind === "product"
                          ? getProductCategoryLabel(entry.item.category)
                          : getServiceCategoryLabel(entry.item.category)}
                      </td>
                    ))}
                  </tr>

                  <tr>
                    <td className="py-3 pr-3 font-semibold text-[#475569]">
                      {entries[0].kind === "service"
                        ? "Срок готовности"
                        : "Наличие"}
                    </td>
                    {entries.map((entry) => (
                      <td
                        key={entry.item.id}
                        className="px-3 py-3 font-semibold text-[#0F172A]"
                      >
                        {entry.kind === "service"
                          ? entry.item.turnaround
                          : !entry.item.inStock || entry.item.stockQty === 0
                            ? "Нет в наличии"
                            : typeof entry.item.stockQty === "number"
                              ? `В наличии · ${entry.item.stockQty} шт.`
                              : "В наличии в зале"}
                      </td>
                    ))}
                  </tr>

                  <tr>
                    <td className="py-3 pr-3 font-semibold text-[#475569]">
                      Опт / варианты
                    </td>
                    {entries.map((entry) => (
                      <td key={entry.item.id} className="px-3 py-3 text-[#475569]">
                        {entry.kind === "service"
                          ? entry.item.wholesaleEligible
                            ? `−${settings.discountPercent}% от 10 шт.`
                            : "По запросу"
                          : entry.item.variants && entry.item.variants.length > 0
                            ? `${entry.item.variants.length} варианта`
                            : "1 вариант"}
                      </td>
                    ))}
                  </tr>

                  <tr>
                    <td className="py-3 pr-3 font-semibold text-[#475569]">
                      Особенности
                    </td>
                    {entries.map((entry) => (
                      <td
                        key={entry.item.id}
                        className="px-3 py-3 text-xs leading-relaxed text-[#475569]"
                      >
                        {entry.kind === "service" && entry.item.specs.length > 0
                          ? entry.item.specs
                              .map((s) => `${s.label}: ${s.value}`)
                              .join(" · ")
                          : entry.item.description}
                      </td>
                    ))}
                  </tr>

                  <tr>
                    <td className="py-4 pr-3" />
                    {entries.map((entry) => {
                      const href =
                        entry.kind === "product"
                          ? `/product/${entry.item.id}`
                          : `/services/${entry.item.id}`;
                      const outOfStock =
                        entry.kind === "product" &&
                        (!entry.item.inStock || entry.item.stockQty === 0);
                      const unitPrice = getEntryBasePrice(entry) ?? 0;
                      return (
                        <td key={entry.item.id} className="px-3 py-4 align-top">
                          <div className="flex flex-col gap-2">
                            {!outOfStock && (
                              <button
                                type="button"
                                onClick={() => {
                                  addItem({
                                    kind: entry.kind,
                                    itemId: entry.item.id,
                                    title: entry.item.title,
                                    shortLabel: entry.item.shortLabel,
                                    imageUrl: entry.item.imageUrl,
                                    priceDisplay: entry.item.priceDisplay,
                                    unitPrice,
                                    priceIsEstimate:
                                      entry.kind === "product"
                                        ? isPriceEstimate(entry.item.priceDisplay)
                                        : false,
                                    variantMode:
                                      entry.kind === "service"
                                        ? "order"
                                        : undefined,
                                    variantLabel:
                                      entry.kind === "service"
                                        ? "На заказ с вашим фото/текстом"
                                        : "Готовый товар из зала",
                                    quantity: 1,
                                    wholesaleEligible:
                                      entry.kind === "service"
                                        ? entry.item.wholesaleEligible
                                        : false,
                                    href,
                                  });
                                  setModalOpen(false);
                                }}
                                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#E11D48] px-3 py-2 text-xs font-bold text-white hover:bg-[#BE123C]"
                              >
                                <ShoppingBag className="h-3.5 w-3.5 shrink-0" />
                                <span>В корзину</span>
                              </button>
                            )}
                            <Link
                              href={href}
                              onClick={() => setModalOpen(false)}
                              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#F5F0E8] px-3 py-2 text-xs font-bold text-[#0F172A] hover:bg-[#EAE2D6]"
                            >
                              Открыть
                            </Link>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
