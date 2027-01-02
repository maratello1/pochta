"use client";

import React, { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Search, Trash2 } from "lucide-react";
import { SafeImage } from "@/components/BrandLogo";
import { AdminCatalogCsvPanel } from "@/components/admin/AdminCatalogCsvPanel";
import {
  AdminImageField,
  AdminSaveBar,
  MOCKUP_TYPE_OPTIONS,
  PORTFOLIO_CATEGORY_OPTIONS,
  PRODUCT_CATEGORY_OPTIONS,
  SERVICE_CATEGORY_OPTIONS,
} from "@/components/admin/AdminShared";
import type {
  CatalogVariant,
  PortfolioCategory,
  PortfolioItem,
  ProductCategory,
  ProductItem,
  ServiceCategory,
  ServiceItem,
} from "@/types/cms";

interface AdminVariantsEditorProps {
  variants?: CatalogVariant[];
  allowMode?: boolean;
  onChange: (next: CatalogVariant[] | undefined) => void;
}

function AdminVariantsEditor({
  variants = [],
  allowMode = false,
  onChange,
}: AdminVariantsEditorProps) {
  function handleAddVariant() {
    const next: CatalogVariant = {
      id: `var-${Date.now()}-${variants.length + 1}`,
      label: allowMode ? "Новый формат" : "Новый вариант / размер",
      price: 350,
      ...(allowMode ? { mode: "order" as const } : {}),
    };
    onChange([...variants, next]);
  }

  function handleUpdateVariant(
    idx: number,
    patch: Partial<CatalogVariant>
  ) {
    const next = variants.map((v, i) => (i === idx ? { ...v, ...patch } : v));
    onChange(next);
  }

  function handleDeleteVariant(idx: number) {
    const next = variants.filter((_, i) => i !== idx);
    onChange(next.length > 0 ? next : undefined);
  }

  return (
    <div className="space-y-2.5 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-[#0F172A]">
          Варианты / размеры SKU ({variants.length})
        </span>
        <button
          type="button"
          onClick={handleAddVariant}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#E7E0D6] bg-white px-3 text-xs font-bold text-[#0F172A] hover:border-[#E11D48] hover:text-[#E11D48]"
        >
          <Plus className="h-3.5 w-3.5 shrink-0" />
          <span>Добавить вариант</span>
        </button>
      </div>

      {variants.length > 0 && (
        <div className="space-y-2">
          {variants.map((variant, idx) => (
            <div
              key={`${variant.id}-${idx}`}
              className="grid grid-cols-1 gap-2 rounded-lg border border-[#E7E0D6] bg-white p-2 sm:grid-cols-12 sm:items-center"
            >
              <input
                type="text"
                value={variant.label}
                onChange={(e) =>
                  handleUpdateVariant(idx, { label: e.target.value })
                }
                placeholder="Название варианта (напр. Малая 15×15)"
                aria-label={`Название варианта ${idx + 1}`}
                className={`min-h-[44px] rounded-lg border border-[#E7E0D6] bg-[#FAF7F2] px-2.5 text-xs font-semibold text-[#0F172A] ${
                  allowMode ? "sm:col-span-5" : "sm:col-span-8"
                }`}
              />
              <input
                type="number"
                min={0}
                value={variant.price}
                onChange={(e) =>
                  handleUpdateVariant(idx, {
                    price: Math.max(0, Number.parseInt(e.target.value, 10) || 0),
                  })
                }
                aria-label={`Цена варианта ${variant.label} в рублях`}
                className="min-h-[44px] rounded-lg border border-[#E7E0D6] bg-white px-2.5 font-mono-num text-xs font-bold text-[#E11D48] sm:col-span-3"
              />
              {allowMode && (
                <select
                  value={variant.mode ?? ""}
                  onChange={(e) => {
                    const val = e.target.value;
                    handleUpdateVariant(idx, {
                      mode:
                        val === "stock" || val === "order" ? val : undefined,
                    });
                  }}
                  aria-label={`Режим варианта ${variant.label}`}
                  className="min-h-[44px] rounded-lg border border-[#E7E0D6] bg-[#FAF7F2] px-2 text-xs font-semibold text-[#0F172A] sm:col-span-3"
                >
                  <option value="order">На заказ</option>
                  <option value="stock">Из наличия</option>
                  <option value="">Без привязки</option>
                </select>
              )}
              <div className="flex justify-end sm:col-span-1">
                <button
                  type="button"
                  onClick={() => handleDeleteVariant(idx)}
                  aria-label={`Удалить вариант ${variant.label}`}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-[#E11D48] hover:bg-[#E11D48] hover:text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface AdminServicesTabProps {
  services: ServiceItem[];
  discountPercent: number;
  saving: boolean;
  dirty: boolean;
  onUpdateField: <K extends keyof ServiceItem>(
    index: number,
    key: K,
    value: ServiceItem[K]
  ) => void;
  onMove?: (index: number, direction: "up" | "down") => void;
  onAdd: () => void;
  onDelete: (id: string) => void;
  onSave: () => void;
  onCsvImported?: (items: ServiceItem[]) => void;
}

export function AdminServicesTab({
  services,
  discountPercent,
  saving,
  dirty,
  onUpdateField,
  onMove,
  onAdd,
  onDelete,
  onSave,
  onCsvImported,
}: AdminServicesTabProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"all" | ServiceCategory>(
    "all"
  );
  const [onlyActive, setOnlyActive] = useState(false);

  const visibleEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return services
      .map((srv, originalIndex) => ({ srv, originalIndex }))
      .filter(({ srv }) => {
        if (categoryFilter !== "all" && srv.category !== categoryFilter) {
          return false;
        }
        if (onlyActive && !srv.active) return false;
        if (!q) return true;
        return (
          srv.title.toLowerCase().includes(q) ||
          srv.shortLabel.toLowerCase().includes(q) ||
          srv.id.toLowerCase().includes(q) ||
          srv.description.toLowerCase().includes(q)
        );
      });
  }, [services, searchQuery, categoryFilter, onlyActive]);

  return (
    <div className="space-y-4">
      <AdminSaveBar
        title={`Услуги студии печати (${services.length})`}
        description="Редактируйте цены, сроки, тип 2D/3D-макета, фото и видимость услуг."
        saving={saving}
        dirty={dirty}
        saveLabel="Сохранить услуги на сайт"
        onSave={onSave}
        addLabel="Добавить услугу"
        onAdd={() => {
          setCategoryFilter("all");
          setSearchQuery("");
          setOnlyActive(false);
          onAdd();
        }}
      />

      {onCsvImported && (
        <AdminCatalogCsvPanel
          type="services"
          onImported={(items) => onCsvImported(items as ServiceItem[])}
        />
      )}

      <div className="flex flex-col gap-3 rounded-2xl border border-[#E7E0D6] bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Поиск по названию услуги или ID..."
            aria-label="Поиск услуг в админке"
            className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] pl-10 pr-4 text-sm text-[#0F172A]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as "all" | ServiceCategory)
            }
            aria-label="Фильтр услуг по категории"
            className="h-11 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 py-2 text-xs font-bold text-[#0F172A]"
          >
            <option value="all">Все категории</option>
            {SERVICE_CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setOnlyActive((prev) => !prev)}
            className={`min-h-[44px] rounded-xl border px-3.5 text-xs font-bold transition-colors ${
              onlyActive
                ? "border-[#E11D48] bg-rose-50 text-[#E11D48]"
                : "border-[#E7E0D6] bg-white text-[#475569] hover:text-[#0F172A]"
            }`}
          >
            {onlyActive ? "Показаны активные" : "Только активные"}
          </button>
        </div>
      </div>

      {visibleEntries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E7E0D6] bg-white p-8 text-center text-sm text-[#475569]">
          По текущему фильтру услуги не найдены.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {visibleEntries.map(({ srv, originalIndex }) => (
            <div
              key={srv.id}
              className="rounded-2xl border border-[#E7E0D6] bg-white p-4 sm:p-5 shadow-xs space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#E7E0D6] pb-3">
                <div className="flex items-center gap-2">
                  <span className="rounded-lg border border-[#E7E0D6] bg-[#FAF7F2] px-2 py-0.5 font-mono-num text-xs font-extrabold text-[#0F172A]">
                    #{originalIndex + 1}
                  </span>
                  <span className="font-mono-num text-xs font-bold text-[#64748B]">
                    {srv.id}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                  <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-xs font-bold text-[#0F172A]">
                    <input
                      type="checkbox"
                      checked={srv.active}
                      onChange={(e) =>
                        onUpdateField(originalIndex, "active", e.target.checked)
                      }
                      className="h-4 w-4 accent-[#E11D48]"
                    />
                    <span>Показывать на сайте</span>
                  </label>
                  <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-xs font-bold text-[#0F766E]">
                    <input
                      type="checkbox"
                      checked={srv.wholesaleEligible}
                      onChange={(e) =>
                        onUpdateField(
                          originalIndex,
                          "wholesaleEligible",
                          e.target.checked
                        )
                      }
                      className="h-4 w-4 accent-[#0F766E]"
                    />
                    <span>Опт −{discountPercent}%</span>
                  </label>
                  {onMove && (
                    <>
                      <button
                        type="button"
                        disabled={originalIndex === 0}
                        onClick={() => onMove(originalIndex, "up")}
                        aria-label={`Поднять услугу ${srv.title} выше`}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#E11D48] disabled:opacity-40"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={originalIndex === services.length - 1}
                        onClick={() => onMove(originalIndex, "down")}
                        aria-label={`Опустить услугу ${srv.title} ниже`}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#E11D48] disabled:opacity-40"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => onDelete(srv.id)}
                    aria-label={`Удалить услугу ${srv.title}`}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-[#E11D48] hover:bg-[#E11D48] hover:text-white transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Удалить</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                <div className="md:col-span-5">
                  <label className="mb-1 block text-xs font-bold text-[#475569]">
                    Название услуги
                  </label>
                  <input
                    type="text"
                    value={srv.title}
                    onChange={(e) =>
                      onUpdateField(originalIndex, "title", e.target.value)
                    }
                    className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 text-sm font-semibold text-[#0F172A]"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="mb-1 block text-xs font-bold text-[#475569]">
                    Короткое имя (кнопка)
                  </label>
                  <input
                    type="text"
                    value={srv.shortLabel}
                    onChange={(e) =>
                      onUpdateField(originalIndex, "shortLabel", e.target.value)
                    }
                    className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 text-sm font-semibold text-[#0F172A]"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-[#475569]">
                    На заказ (₽)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={srv.priceOrder}
                    onChange={(e) =>
                      onUpdateField(
                        originalIndex,
                        "priceOrder",
                        Math.max(0, Number.parseInt(e.target.value, 10) || 0)
                      )
                    }
                    className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3 font-mono-num text-sm font-bold text-[#E11D48]"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-[#475569]">
                    Из наличия (₽)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={srv.priceStock ?? ""}
                    placeholder="Нет"
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      onUpdateField(
                        originalIndex,
                        "priceStock",
                        raw === ""
                          ? null
                          : Math.max(0, Number.parseInt(raw, 10) || 0)
                      );
                    }}
                    className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3 font-mono-num text-sm font-bold text-[#0F172A]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                <div className="md:col-span-4">
                  <label className="mb-1 block text-xs font-bold text-[#475569]">
                    Строка цены на карточке
                  </label>
                  <input
                    type="text"
                    value={srv.priceDisplay}
                    onChange={(e) =>
                      onUpdateField(originalIndex, "priceDisplay", e.target.value)
                    }
                    className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 font-mono-num text-xs sm:text-sm font-bold text-[#0F172A]"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-[#475569]">
                    Срок
                  </label>
                  <input
                    type="text"
                    value={srv.turnaround}
                    onChange={(e) =>
                      onUpdateField(originalIndex, "turnaround", e.target.value)
                    }
                    className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 text-sm text-[#0F172A]"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-[#475569]">
                    Категория
                  </label>
                  <select
                    value={srv.category}
                    onChange={(e) =>
                      onUpdateField(
                        originalIndex,
                        "category",
                        e.target.value as ServiceCategory
                      )
                    }
                    className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-2.5 text-xs font-semibold text-[#0F172A]"
                  >
                    {SERVICE_CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-[#475569]">
                    Тип превью
                  </label>
                  <select
                    value={srv.mockupType}
                    onChange={(e) =>
                      onUpdateField(originalIndex, "mockupType", e.target.value)
                    }
                    className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-2.5 text-xs font-semibold text-[#0F172A]"
                  >
                    {MOCKUP_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-[#475569]">
                    Бейдж акции
                  </label>
                  <input
                    type="text"
                    value={srv.badge ?? ""}
                    placeholder="Без бейджа"
                    onChange={(e) =>
                      onUpdateField(
                        originalIndex,
                        "badge",
                        e.target.value.trim() ? e.target.value : null
                      )
                    }
                    className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 text-sm text-[#0F172A]"
                  />
                </div>
              </div>

              <textarea
                rows={2}
                value={srv.description}
                onChange={(e) =>
                  onUpdateField(originalIndex, "description", e.target.value)
                }
                aria-label={`Описание услуги ${srv.title}`}
                className="w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] p-2.5 text-xs text-[#0F172A]"
              />

              <AdminVariantsEditor
                variants={srv.variants}
                allowMode={true}
                onChange={(nextVariants) =>
                  onUpdateField(originalIndex, "variants", nextVariants)
                }
              />

              <AdminImageField
                value={srv.imageUrl}
                label={srv.title}
                fallback={srv.shortLabel}
                onChange={(nextUrl) =>
                  onUpdateField(originalIndex, "imageUrl", nextUrl)
                }
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface AdminProductsTabProps {
  products: ProductItem[];
  saving: boolean;
  dirty: boolean;
  onUpdateField: <K extends keyof ProductItem>(
    index: number,
    key: K,
    value: ProductItem[K]
  ) => void;
  onMove?: (index: number, direction: "up" | "down") => void;
  onAdd: () => void;
  onDelete: (id: string) => void;
  onSave: () => void;
  onCsvImported?: (items: ProductItem[]) => void;
}

export function AdminProductsTab({
  products,
  saving,
  dirty,
  onUpdateField,
  onMove,
  onAdd,
  onDelete,
  onSave,
  onCsvImported,
}: AdminProductsTabProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"all" | ProductCategory>(
    "all"
  );
  const [stockFilter, setStockFilter] = useState<"all" | "in" | "out">("all");

  const visibleEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products
      .map((prod, originalIndex) => ({ prod, originalIndex }))
      .filter(({ prod }) => {
        if (categoryFilter !== "all" && prod.category !== categoryFilter) {
          return false;
        }
        if (stockFilter === "in" && !prod.inStock) return false;
        if (stockFilter === "out" && prod.inStock) return false;
        if (!q) return true;
        return (
          prod.title.toLowerCase().includes(q) ||
          prod.shortLabel.toLowerCase().includes(q) ||
          prod.description.toLowerCase().includes(q)
        );
      });
  }, [products, searchQuery, categoryFilter, stockFilter]);

  return (
    <div className="space-y-4">
      <AdminSaveBar
        title={`Витрина подарков в зале (${products.length})`}
        description="Переключайте наличие в зале, меняйте цены, описания и фото готовых подарков."
        saving={saving}
        dirty={dirty}
        saveLabel="Сохранить товары"
        onSave={onSave}
        addLabel="Добавить товар"
        onAdd={() => {
          setCategoryFilter("all");
          setStockFilter("all");
          setSearchQuery("");
          onAdd();
        }}
      />

      {onCsvImported && (
        <AdminCatalogCsvPanel
          type="products"
          onImported={(items) => onCsvImported(items as ProductItem[])}
        />
      )}

      <div className="flex flex-col gap-3 rounded-2xl border border-[#E7E0D6] bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Поиск товара (Skullpanda, Genshin, Корги, Булдак)..."
            aria-label="Поиск товаров в админке"
            className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] pl-10 pr-4 text-sm text-[#0F172A]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as "all" | ProductCategory)
            }
            aria-label="Фильтр товаров по категории"
            className="h-11 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 py-2 text-xs font-bold text-[#0F172A]"
          >
            <option value="all">Все категории</option>
            {PRODUCT_CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            value={stockFilter}
            onChange={(e) =>
              setStockFilter(e.target.value as "all" | "in" | "out")
            }
            aria-label="Фильтр товаров по наличию"
            className="min-h-[44px] rounded-xl border border-[#E7E0D6] bg-white px-3 text-xs font-bold text-[#0F172A]"
          >
            <option value="all">Любой статус</option>
            <option value="in">В наличии в зале</option>
            <option value="out">Под запрос</option>
          </select>
        </div>
      </div>

      {visibleEntries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E7E0D6] bg-white p-8 text-center text-sm text-[#475569]">
          По выбранному фильтру товары не найдены.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visibleEntries.map(({ prod, originalIndex }) => (
            <div
              key={prod.id}
              className="rounded-2xl border border-[#E7E0D6] bg-white p-4 shadow-xs space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg border border-[#E7E0D6] bg-[#FAF7F2] px-2 py-0.5 font-mono-num text-xs font-extrabold text-[#0F172A]">
                    #{originalIndex + 1}
                  </span>
                  <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-xs font-bold text-[#0F766E]">
                    <input
                      type="checkbox"
                      checked={prod.inStock}
                      onChange={(e) =>
                        onUpdateField(originalIndex, "inStock", e.target.checked)
                      }
                      className="h-4 w-4 accent-[#0F766E]"
                    />
                    <span>В наличии в ТРК «Галерея»</span>
                  </label>
                  <label className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-2.5 text-xs font-semibold text-[#0F172A]">
                    <span className="text-[#475569]">Остаток (шт.):</span>
                    <input
                      type="number"
                      min={0}
                      max={9999}
                      value={
                        typeof prod.stockQty === "number" ? String(prod.stockQty) : ""
                      }
                      placeholder="∞"
                      aria-label={`Остаток на складе для ${prod.title}`}
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        if (!raw) {
                          onUpdateField(originalIndex, "stockQty", null);
                          return;
                        }
                        const parsed = Number.parseInt(raw, 10);
                        if (!Number.isFinite(parsed)) return;
                        const clamped = Math.max(0, Math.min(9999, parsed));
                        onUpdateField(originalIndex, "stockQty", clamped);
                        if (clamped === 0) {
                          onUpdateField(originalIndex, "inStock", false);
                        } else if (!prod.inStock) {
                          onUpdateField(originalIndex, "inStock", true);
                        }
                      }}
                      className="w-16 rounded-lg border border-[#E7E0D6] bg-white px-2 py-1 text-center font-mono-num text-xs font-bold text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                    />
                  </label>
                </div>
                <div className="flex items-center gap-1.5">
                  {onMove && (
                    <>
                      <button
                        type="button"
                        disabled={originalIndex === 0}
                        onClick={() => onMove(originalIndex, "up")}
                        aria-label={`Поднять товар ${prod.title} выше`}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#E11D48] disabled:opacity-40"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={originalIndex === products.length - 1}
                        onClick={() => onMove(originalIndex, "down")}
                        aria-label={`Опустить товар ${prod.title} ниже`}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#E11D48] disabled:opacity-40"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => onDelete(prod.id)}
                    aria-label={`Удалить товар ${prod.title}`}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-[#E11D48] hover:bg-[#E11D48] hover:text-white transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Удалить</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                <input
                  type="text"
                  value={prod.title}
                  onChange={(e) =>
                    onUpdateField(originalIndex, "title", e.target.value)
                  }
                  aria-label={`Название товара ${prod.id}`}
                  className="min-h-[44px] rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 text-sm font-bold text-[#0F172A] sm:col-span-8"
                />
                <input
                  type="text"
                  value={prod.priceDisplay}
                  onChange={(e) =>
                    onUpdateField(originalIndex, "priceDisplay", e.target.value)
                  }
                  aria-label={`Цена товара ${prod.title}`}
                  className="min-h-[44px] rounded-xl border border-[#E7E0D6] bg-white px-3 font-mono-num text-xs sm:text-sm font-bold text-[#E11D48] sm:col-span-4"
                />
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <select
                  value={prod.category}
                  onChange={(e) =>
                    onUpdateField(
                      originalIndex,
                      "category",
                      e.target.value as ProductCategory
                    )
                  }
                  aria-label={`Категория товара ${prod.title}`}
                  className="min-h-[44px] rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 text-xs font-semibold text-[#0F172A]"
                >
                  {PRODUCT_CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={prod.shortLabel}
                  placeholder="Короткое имя (для чипов)"
                  aria-label={`Короткое имя товара ${prod.title}`}
                  onChange={(e) =>
                    onUpdateField(originalIndex, "shortLabel", e.target.value)
                  }
                  className="min-h-[44px] rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 text-xs font-semibold text-[#0F172A]"
                />
                <input
                  type="text"
                  value={prod.badge ?? ""}
                  placeholder="Бейдж (например: Новинка)"
                  onChange={(e) =>
                    onUpdateField(
                      originalIndex,
                      "badge",
                      e.target.value.trim() ? e.target.value : null
                    )
                  }
                  className="min-h-[44px] rounded-xl border border-[#E7E0D6] bg-white px-3 text-xs text-[#0F172A]"
                />
              </div>

              <textarea
                rows={2}
                value={prod.description}
                onChange={(e) =>
                  onUpdateField(originalIndex, "description", e.target.value)
                }
                aria-label={`Описание товара ${prod.title}`}
                className="w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] p-2.5 text-xs text-[#0F172A]"
              />

              <AdminVariantsEditor
                variants={prod.variants}
                allowMode={false}
                onChange={(nextVariants) =>
                  onUpdateField(originalIndex, "variants", nextVariants)
                }
              />

              <AdminImageField
                value={prod.imageUrl}
                label={prod.title}
                fallback={prod.shortLabel}
                onChange={(nextUrl) =>
                  onUpdateField(originalIndex, "imageUrl", nextUrl)
                }
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface AdminPortfolioTabProps {
  portfolio: PortfolioItem[];
  saving: boolean;
  dirty: boolean;
  onUpdateField: <K extends keyof PortfolioItem>(
    index: number,
    key: K,
    value: PortfolioItem[K]
  ) => void;
  onMove?: (index: number, direction: "up" | "down") => void;
  onAdd: () => void;
  onDelete: (id: string) => void;
  onSave: () => void;
}

export function AdminPortfolioTab({
  portfolio,
  saving,
  dirty,
  onUpdateField,
  onMove,
  onAdd,
  onDelete,
  onSave,
}: AdminPortfolioTabProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<
    "all" | PortfolioCategory
  >("all");

  const visibleEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return portfolio
      .map((item, originalIndex) => ({ item, originalIndex }))
      .filter(({ item }) => {
        if (categoryFilter !== "all" && item.category !== categoryFilter) {
          return false;
        }
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q)
        );
      });
  }, [portfolio, searchQuery, categoryFilter]);

  return (
    <div className="space-y-4">
      <AdminSaveBar
        title={`Галерея примеров работ и фото зала (${portfolio.length})`}
        description="Добавляйте выполненные работы или обновляйте фото и подписи на главной."
        saving={saving}
        dirty={dirty}
        saveLabel="Сохранить портфолио"
        onSave={onSave}
        addLabel="Добавить работу"
        onAdd={() => {
          setCategoryFilter("all");
          setSearchQuery("");
          onAdd();
        }}
      />

      <div className="flex flex-col gap-3 rounded-2xl border border-[#E7E0D6] bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Поиск по примерам работ..."
            aria-label="Поиск в портфолио"
            className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] pl-10 pr-4 text-sm text-[#0F172A]"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) =>
            setCategoryFilter(e.target.value as "all" | PortfolioCategory)
          }
          aria-label="Фильтр портфолио по категории"
          className="h-11 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 py-2 text-xs font-bold text-[#0F172A]"
        >
          <option value="all">Все категории</option>
          {PORTFOLIO_CATEGORY_OPTIONS.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {visibleEntries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E7E0D6] bg-white p-8 text-center text-sm text-[#475569]">
          По выбранному фильтру работы не найдены.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visibleEntries.map(({ item, originalIndex }) => (
            <div
              key={item.id}
              className="rounded-2xl border border-[#E7E0D6] bg-white p-4 shadow-xs space-y-3"
            >
              <div className="flex items-start gap-3">
                <div className="relative h-20 w-24 shrink-0 overflow-hidden rounded-xl border border-[#E7E0D6] bg-[#FAF7F2]">
                  <SafeImage
                    src={item.imageUrl}
                    alt={item.title}
                    labelFallback={item.shortLabel}
                    className="object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  <input
                    type="text"
                    value={item.title}
                    onChange={(e) =>
                      onUpdateField(originalIndex, "title", e.target.value)
                    }
                    className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 text-sm font-bold text-[#0F172A]"
                  />
                  <div className="flex flex-wrap gap-2">
                    <select
                      value={item.category}
                      onChange={(e) =>
                        onUpdateField(
                          originalIndex,
                          "category",
                          e.target.value as PortfolioCategory
                        )
                      }
                      className="min-h-[44px] rounded-xl border border-[#E7E0D6] bg-white px-2.5 text-xs font-semibold text-[#0F172A]"
                    >
                      {PORTFOLIO_CATEGORY_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={item.priceTag}
                      onChange={(e) =>
                        onUpdateField(originalIndex, "priceTag", e.target.value)
                      }
                      className="min-h-[44px] w-28 rounded-xl border border-[#E7E0D6] bg-white px-2.5 font-mono-num text-xs font-bold text-[#E11D48]"
                    />
                    <input
                      type="text"
                      value={item.turnaroundTag}
                      placeholder="Срок"
                      aria-label={`Срок выполнения ${item.title}`}
                      onChange={(e) =>
                        onUpdateField(
                          originalIndex,
                          "turnaroundTag",
                          e.target.value
                        )
                      }
                      className="min-h-[44px] w-32 rounded-xl border border-[#E7E0D6] bg-white px-2.5 text-xs font-semibold text-[#0F766E]"
                    />
                    <input
                      type="text"
                      value={item.shortLabel}
                      placeholder="Короткое имя"
                      aria-label={`Короткое имя ${item.title}`}
                      onChange={(e) =>
                        onUpdateField(
                          originalIndex,
                          "shortLabel",
                          e.target.value
                        )
                      }
                      className="min-h-[44px] w-36 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-2.5 text-xs font-semibold text-[#0F172A]"
                    />
                    <div className="ml-auto flex items-center gap-1.5">
                      {onMove && (
                        <>
                          <button
                            type="button"
                            disabled={originalIndex === 0}
                            onClick={() => onMove(originalIndex, "up")}
                            aria-label={`Поднять работу ${item.title} выше`}
                            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#E11D48] disabled:opacity-40"
                          >
                            <ArrowUp className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={originalIndex === portfolio.length - 1}
                            onClick={() => onMove(originalIndex, "down")}
                            aria-label={`Опустить работу ${item.title} ниже`}
                            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#E11D48] disabled:opacity-40"
                          >
                            <ArrowDown className="h-4 w-4" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => onDelete(item.id)}
                        aria-label={`Удалить работу ${item.title}`}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-[#E11D48] hover:bg-[#E11D48] hover:text-white transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Удалить</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
              <textarea
                rows={2}
                value={item.description}
                onChange={(e) =>
                  onUpdateField(originalIndex, "description", e.target.value)
                }
                className="w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] p-2.5 text-xs text-[#0F172A]"
              />
              <AdminImageField
                value={item.imageUrl}
                label={item.title}
                fallback={item.shortLabel}
                onChange={(nextUrl) =>
                  onUpdateField(originalIndex, "imageUrl", nextUrl)
                }
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
