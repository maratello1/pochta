"use client";

import React, { useId, useRef, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Images,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  Upload,
} from "lucide-react";
import { useCart } from "@/components/CartProvider";
import { IS_STATIC_EXPORT } from "@/lib/asset-path";
import { formatRub } from "@/lib/catalog";
import { compressImageFromUrl, compressUploadedPhoto } from "@/lib/mockup";
import type { ServiceItem } from "@/types/cms";

interface PhotoBatchUploaderProps {
  service: ServiceItem;
  onBatchAdded?: (totalPrints: number, formatLabel: string) => void;
}

type PrintFormatId = "photo-10x15" | "photo-15x21";
type PrintStyleId = "borderless" | "polaroid" | "kpop";
type PaperFinishId = "glossy" | "satin";

interface BatchPhotoItem {
  id: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  copies: number;
  originalPhotoId?: string;
  isDemo?: boolean;
}

const MAX_BATCH_FILES = 20;
const MAX_ORIGINAL_UPLOADS = 5;

const FORMAT_META: Record<
  PrintFormatId,
  { label: string; shortLabel: string; ratio: number; fallbackPrice: number; hint: string }
> = {
  "photo-10x15": {
    label: "Фотография 10×15 (1 шт.)",
    shortLabel: "10×15 см",
    ratio: 1.5,
    fallbackPrice: 35,
    hint: "Классический альбомный формат 3:2",
  },
  "photo-15x21": {
    label: "Фотография 15×21 (1 шт.)",
    shortLabel: "15×21 см (А5)",
    ratio: 1.4,
    fallbackPrice: 50,
    hint: "Увеличенный формат для рамки 5:7",
  },
};

const STYLE_OPTIONS: Array<{ id: PrintStyleId; label: string; hint: string }> = [
  { id: "borderless", label: "Без полей", hint: "Печать в край" },
  { id: "polaroid", label: "Белая рамка (Polaroid)", hint: "Без потери краёв" },
  { id: "kpop", label: "K-pop мини-карточки", hint: "Скруглённые углы" },
];

const PAPER_OPTIONS: Array<{ id: PaperFinishId; label: string }> = [
  { id: "glossy", label: "Глянцевая" },
  { id: "satin", label: "Сатиновая" },
];

const DEMO_PHOTOS: Array<{ url: string; name: string }> = [
  { url: "/images/srv-family-frame.jpg", name: "семейное-фото.jpg" },
  { url: "/images/port-kpop-cards.jpg", name: "kpop-карточка.jpg" },
  { url: "/images/srv-photo-cards-masks.jpg", name: "отпуск-10x15.jpg" },
];

function pluralRu(n: number, one: string, few: string, many: string): string {
  const mod100 = Math.abs(n) % 100;
  const mod10 = mod100 % 10;
  if (mod100 > 10 && mod100 < 20) return many;
  if (mod10 > 1 && mod10 < 5) return few;
  if (mod10 === 1) return one;
  return many;
}

function evaluateAspectFit(width: number, height: number, targetRatio: number): {
  label: string;
  tone: "ok" | "warn" | "alert";
} {
  if (width <= 0 || height <= 0) {
    return { label: "Размер уточняется", tone: "warn" };
  }
  const actual = Math.max(width, height) / Math.min(width, height);
  const diff = Math.abs(actual - targetRatio);
  if (diff <= 0.14) {
    return { label: "Пропорции 1:1 (без обрезки)", tone: "ok" };
  }
  if (diff <= 0.35) {
    return { label: "Лёгкая обрезка краёв", tone: "warn" };
  }
  return { label: "Сильная обрезка: лучше «С белой рамкой»", tone: "alert" };
}

/**
 * Multi-photo batch uploader for 10x15, 15x21, and K-pop photo card orders
 * with client-side aspect-ratio checks, per-photo copy counters, and cart checkout handoff.
 */
export function PhotoBatchUploader({
  service,
  onBatchAdded,
}: PhotoBatchUploaderProps) {
  const { addItem } = useCart();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const counterRef = useRef(0);

  const [formatId, setFormatId] = useState<PrintFormatId>("photo-10x15");
  const [styleId, setStyleId] = useState<PrintStyleId>("borderless");
  const [paperId, setPaperId] = useState<PaperFinishId>("glossy");
  const [items, setItems] = useState<BatchPhotoItem[]>([]);
  const [processing, setProcessing] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [addedNotice, setAddedNotice] = useState<{ count: number; format: string } | null>(null);

  const formatInfo = FORMAT_META[formatId];
  const matchedVariant = service.variants?.find((v) => v.id === formatId);
  const unitPrice = matchedVariant?.price ?? formatInfo.fallbackPrice;
  const variantLabel = matchedVariant?.label ?? formatInfo.label;
  const paperLabel = PAPER_OPTIONS.find((p) => p.id === paperId)?.label ?? "Глянцевая";
  const styleLabel = STYLE_OPTIONS.find((s) => s.id === styleId)?.label ?? "Без полей";

  const totalPrints = items.reduce((sum, item) => sum + item.copies, 0);
  const totalPrice = totalPrints * unitPrice;

  function nextItemId(): string {
    counterRef.current += 1;
    return `batch-${counterRef.current}`;
  }

  async function uploadOriginalBestEffort(file: File): Promise<string | undefined> {
    if (IS_STATIC_EXPORT || file.size <= 0 || file.size > 10 * 1024 * 1024) return undefined;
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/uploads", {
        method: "POST",
        body: formData,
      });
      if (!res.ok) return undefined;
      const payload = (await res.json()) as { ok?: boolean; fileId?: string };
      return payload.ok ? payload.fileId : undefined;
    } catch {
      return undefined;
    }
  }

  async function handleFiles(fileList: FileList | File[] | null | undefined) {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg(null);
    setAddedNotice(null);

    const incoming = Array.from(fileList);
    const availableSlots = MAX_BATCH_FILES - items.length;
    if (availableSlots <= 0) {
      setErrorMsg(`В одном пакете не более ${MAX_BATCH_FILES} фото. Добавьте этот пакет в корзину и начните следующий.`);
      return;
    }

    const slice = incoming.slice(0, availableSlots);
    if (incoming.length > availableSlots) {
      setErrorMsg(`Добавлены первые ${availableSlots} фото (лимит одного пакета: ${MAX_BATCH_FILES} файлов).`);
    }

    setProcessing(true);
    try {
      const existingRealUploads = items.filter((it) => Boolean(it.originalPhotoId)).length;
      let uploadedCount = existingRealUploads;
      const created: BatchPhotoItem[] = [];

      for (const file of slice) {
        try {
          const compressed = await compressUploadedPhoto(file);
          const id = nextItemId();
          let originalPhotoId: string | undefined;
          if (uploadedCount < MAX_ORIGINAL_UPLOADS) {
            originalPhotoId = await uploadOriginalBestEffort(file);
            if (originalPhotoId) uploadedCount += 1;
          }
          created.push({
            id,
            name: compressed.name,
            dataUrl: compressed.dataUrl,
            width: compressed.width,
            height: compressed.height,
            copies: 1,
            originalPhotoId,
          });
        } catch (err) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : `Не удалось обработать файл «${file.name}».`
          );
        }
      }

      if (created.length > 0) {
        setItems((prev) => [...prev, ...created]);
      }
    } finally {
      setProcessing(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function handleLoadDemoBatch() {
    if (processing) return;
    setErrorMsg(null);
    setAddedNotice(null);
    const availableSlots = MAX_BATCH_FILES - items.length;
    if (availableSlots <= 0) {
      setErrorMsg(`Лимит одного пакета: ${MAX_BATCH_FILES} фото.`);
      return;
    }

    setProcessing(true);
    try {
      const toLoad = DEMO_PHOTOS.slice(0, availableSlots);
      const created: BatchPhotoItem[] = [];
      for (const preset of toLoad) {
        const res = await compressImageFromUrl(preset.url, preset.name);
        created.push({
          id: nextItemId(),
          name: res.name,
          dataUrl: res.dataUrl,
          width: res.width,
          height: res.height,
          copies: 1,
          isDemo: true,
        });
      }
      setItems((prev) => [...prev, ...created]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Не удалось загрузить демо-пакет."
      );
    } finally {
      setProcessing(false);
    }
  }

  function updateCopies(id: string, delta: number) {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, copies: Math.max(1, Math.min(50, item.copies + delta)) }
          : item
      )
    );
  }

  function removePhoto(id: string) {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }

  function handleAddBatchToCart() {
    if (items.length === 0 || totalPrints <= 0) return;
    const summaryFiles = items
      .slice(0, 4)
      .map((f) => `${f.name.slice(0, 18)}×${f.copies}`)
      .join(", ");
    const extraTail = items.length > 4 ? ` +${items.length - 4}` : "";
    const note = `Пакет: ${items.length} фото, ${totalPrints} отп. | ${styleLabel} | ${paperLabel} | ${summaryFiles}${extraTail}`.slice(0, 220);

    addItem({
      kind: "service",
      itemId: service.id,
      title: `${service.title} (${formatInfo.shortLabel})`,
      shortLabel: `Пакет фото ${formatInfo.shortLabel}`,
      imageUrl: service.imageUrl,
      priceDisplay: `${formatRub(unitPrice)} (${formatInfo.shortLabel})`,
      unitPrice,
      priceIsEstimate: false,
      variantMode: "order",
      variantId: matchedVariant?.id ?? formatId,
      variantLabel: `${variantLabel} · ${paperLabel}`,
      quantity: totalPrints,
      wholesaleEligible: false,
      customText: note,
      customPhotoName: items[0]?.name,
      customPhotoDataUrl: items[0]?.dataUrl,
      originalPhotoId: items.find((i) => i.originalPhotoId)?.originalPhotoId,
      href: `/services/${service.id}`,
    });

    setAddedNotice({ count: totalPrints, format: formatInfo.shortLabel });
    onBatchAdded?.(totalPrints, formatInfo.shortLabel);
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-2">
          <span className="block text-xs font-bold text-[#0F172A]">
            1. Формат отпечатков
          </span>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
            {(["photo-10x15", "photo-15x21"] as PrintFormatId[]).map((id) => {
              const info = FORMAT_META[id];
              const price = service.variants?.find((v) => v.id === id)?.price ?? info.fallbackPrice;
              const active = formatId === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFormatId(id)}
                  aria-pressed={active}
                  className={`flex min-h-[48px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-left transition-colors ${
                    active
                      ? "border-[#E11D48] bg-rose-50 text-[#0F172A]"
                      : "border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#0F172A]"
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block text-xs sm:text-sm font-bold">{info.shortLabel}</span>
                    <span className="block text-[11px] text-[#475569]">{info.hint}</span>
                  </span>
                  <span className="shrink-0 whitespace-nowrap font-mono-num text-xs sm:text-sm font-extrabold text-[#E11D48]">
                    {formatRub(price)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-bold text-[#0F172A]">
            2. Стиль полей
          </span>
          <div className="grid grid-cols-1 gap-2">
            {STYLE_OPTIONS.map((opt) => {
              const active = styleId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStyleId(opt.id)}
                  aria-pressed={active}
                  className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-left transition-colors ${
                    active
                      ? "border-[#0F172A] bg-[#0F172A] text-white"
                      : "border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#0F172A]"
                  }`}
                >
                  <span className="text-xs sm:text-sm font-bold">{opt.label}</span>
                  <span
                    className={`text-[11px] font-medium ${
                      active ? "text-slate-200" : "text-[#475569]"
                    }`}
                  >
                    {opt.hint}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-bold text-[#0F172A]">
            3. Фотобумага
          </span>
          <div className="grid grid-cols-2 gap-2">
            {PAPER_OPTIONS.map((opt) => {
              const active = paperId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPaperId(opt.id)}
                  aria-pressed={active}
                  className={`min-h-[44px] rounded-xl border px-3 text-xs sm:text-sm font-bold transition-colors ${
                    active
                      ? "border-[#0F766E] bg-emerald-50 text-[#0F766E]"
                      : "border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#0F172A]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <p className="rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] p-3 text-xs leading-relaxed text-[#475569]">
            Срочная печать в зале ТРК «Галерея» от 15 минут. Загружайте до {MAX_BATCH_FILES} фото сразу, а для каждой карточки укажите число копий.
          </p>
        </div>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={`flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
          dragActive
            ? "border-[#E11D48] bg-rose-50"
            : "border-[#CBD5E1] bg-[#FAF7F2]"
        }`}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => void handleFiles(e.target.files)}
          className="sr-only"
        />
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[#E11D48] shadow-xs border border-[#E7E0D6]">
          <Upload className="h-5 w-5" />
        </div>
        <div className="space-y-1">
          <p className="font-display text-sm sm:text-base font-bold text-[#0F172A]">
            Перетащите фотографии сюда или выберите с устройства
          </p>
          <p className="text-xs text-[#475569]">
            JPG, PNG или WebP · до {MAX_BATCH_FILES} файлов в пакете · авто-проверка пропорций
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <label
            htmlFor={inputId}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2 text-xs sm:text-sm font-bold text-white transition-colors hover:bg-[#E11D48]"
          >
            <Images className="h-4 w-4 shrink-0" />
            <span>{processing ? "Обрабатываем..." : "Выбрать фото"}</span>
          </label>
          <button
            type="button"
            disabled={processing}
            onClick={() => void handleLoadDemoBatch()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#E7E0D6] bg-white px-4 py-2 text-xs sm:text-sm font-bold text-[#0F172A] hover:border-[#E11D48] hover:text-[#E11D48] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
          >
            <span>Загрузить демо-пакет (3 фото)</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs sm:text-sm font-semibold text-rose-900"
        >
          {errorMsg}
        </div>
      )}

      {items.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm sm:text-base font-extrabold text-[#0F172A]">
              Загруженные фото ({items.length} / {MAX_BATCH_FILES})
            </h3>
            <button
              type="button"
              onClick={() => setItems([])}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-white px-3 text-xs font-bold text-[#475569] hover:border-[#E11D48] hover:text-[#E11D48]"
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" />
              <span>Очистить пакет</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {items.map((item) => {
              const fit = evaluateAspectFit(item.width, item.height, formatInfo.ratio);
              const lowRes = Math.min(item.width, item.height) < 350;
              return (
                <div
                  key={item.id}
                  data-batch-photo-card="true"
                  className="flex flex-col gap-3 rounded-2xl border border-[#E7E0D6] bg-white p-3.5 sm:flex-row sm:items-center"
                >
                  <div
                    className={`h-20 w-20 shrink-0 overflow-hidden border border-[#E7E0D6] bg-[#FAF7F2] bg-cover bg-center ${
                      styleId === "kpop" ? "rounded-xl" : "rounded-lg"
                    } ${styleId === "polaroid" ? "ring-4 ring-white ring-inset" : ""}`}
                    role="img"
                    aria-label={item.name}
                    style={{ backgroundImage: `url("${item.dataUrl}")` }}
                  />

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate text-xs sm:text-sm font-bold text-[#0F172A]">
                        {item.name}
                      </p>
                      <button
                        type="button"
                        onClick={() => removePhoto(item.id)}
                        aria-label={`Удалить ${item.name}`}
                        className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] text-[#475569] hover:border-[#E11D48] hover:text-[#E11D48]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                          fit.tone === "ok"
                            ? "bg-emerald-50 text-[#0F766E]"
                            : fit.tone === "warn"
                              ? "bg-amber-50 text-amber-900"
                              : "bg-rose-50 text-[#BE123C]"
                        }`}
                      >
                        {fit.label}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 font-mono-num text-[11px] font-semibold ${
                          lowRes
                            ? "bg-amber-50 text-amber-900"
                            : "bg-[#FAF7F2] text-[#475569]"
                        }`}
                      >
                        {item.width}×{item.height} px{lowRes ? " (низкое)" : ""}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateCopies(item.id, -1)}
                          disabled={item.copies <= 1}
                          aria-label={`Уменьшить копии ${item.name}`}
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#E11D48] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="min-w-[48px] text-center font-mono-num text-sm font-extrabold text-[#0F172A]">
                          {item.copies} шт.
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCopies(item.id, 1)}
                          disabled={item.copies >= 50}
                          aria-label={`Увеличить копии ${item.name}`}
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#E11D48] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                      <span className="whitespace-nowrap font-mono-num text-xs sm:text-sm font-extrabold text-[#E11D48]">
                        {formatRub(item.copies * unitPrice)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col gap-3 rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-xs font-semibold text-[#475569]">
                Итого по пакету: {items.length}{" "}
                {pluralRu(items.length, "файл", "файла", "файлов")}, {totalPrints}{" "}
                {pluralRu(totalPrints, "отпечаток", "отпечатка", "отпечатков")} (
                {formatInfo.shortLabel}, {paperLabel})
              </div>
              <div className="mt-0.5 whitespace-nowrap font-mono-num text-2xl font-extrabold text-[#E11D48]">
                {formatRub(totalPrice)}
              </div>
            </div>
            <button
              type="button"
              onClick={handleAddBatchToCart}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#E11D48] px-6 py-3 text-sm sm:text-base font-extrabold text-white shadow-xs transition-colors hover:bg-[#BE123C]"
            >
              <ShoppingBag className="h-5 w-5 shrink-0" />
              <span>Добавить пакет в корзину ({formatRub(totalPrice)})</span>
            </button>
          </div>
        </div>
      )}

      {addedNotice && (
        <div
          role="status"
          className="toast-spring-enter flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm font-semibold text-emerald-950"
        >
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0F766E]" />
            <span>
              Пакет ({addedNotice.count} отп., {addedNotice.format}) добавлен в корзину.
            </span>
          </span>
          <div className="flex items-center gap-3">
            <Link href="/cart" className="font-bold text-[#0F766E] underline">
              Корзина
            </Link>
            <Link href="/checkout" className="font-bold text-[#E11D48] underline">
              Оформить заказ →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
