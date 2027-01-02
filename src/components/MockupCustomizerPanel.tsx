"use client";

import React, {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  BookmarkPlus,
  Check,
  Download,
  Frame,
  Grid2x2,
  ImagePlus,
  Layers,
  Maximize2,
  Minimize2,
  Palette,
  RotateCcw,
  Sparkles,
  Trash2,
  Type,
  Upload,
  X,
} from "lucide-react";
import { IS_STATIC_EXPORT } from "@/lib/asset-path";
import {
  COLLAGE_LAYOUTS,
  composeCollageDataUrl,
  DEMO_COLLAGE_SOURCES,
  type CollageLayout,
} from "@/lib/collage";
import {
  assessPrintQuality,
  compressImageFromUrl,
  compressUploadedPhoto,
  DEFAULT_MOCKUP_CUSTOMIZATION,
  deleteSavedMockupDraft,
  downloadStudioMockupPng,
  isSafeImageDataUrl,
  MOCKUP_DRAFTS_STORAGE_KEY,
  MOCKUP_FONT_OPTIONS,
  MOCKUP_FRAME_OPTIONS,
  MOCKUP_INK_OPTIONS,
  MOCKUP_OCCASION_PRESETS,
  MOCKUP_PRINT_ZONE_OPTIONS,
  MOCKUP_SURFACE_OPTIONS,
  MOCKUP_TEXTILE_SIZES,
  readSavedMockupDrafts,
  saveMockupDraft,
  type MockupCaptionStyle,
  type MockupCustomization,
  type SavedMockupDraft,
} from "@/lib/mockup";

interface MockupCustomizerPanelProps {
  value: MockupCustomization;
  onChange: (next: MockupCustomization) => void;
  disabled?: boolean;
  customText?: string;
  serviceLabel?: string;
  showTextileZone?: boolean;
  showApparelSize?: boolean;
  onApplyCaption?: (caption: string) => void;
}

const CAPTION_STYLE_OPTIONS: Array<{ id: MockupCaptionStyle; label: string }> = [
  { id: "light", label: "Светлая" },
  { id: "dark", label: "Тёмная" },
  { id: "hidden", label: "Без надписи" },
];

const DRAFTS_EVENT = "pochta-drafts-change";

function subscribeMockupDrafts(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const handler = () => onStoreChange();
  window.addEventListener("storage", handler);
  window.addEventListener(DRAFTS_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(DRAFTS_EVENT, handler);
  };
}

function getClientDraftsSnapshot(): string {
  if (typeof window === "undefined") return "[]";
  try {
    return window.localStorage.getItem(MOCKUP_DRAFTS_STORAGE_KEY) || "[]";
  } catch {
    return "[]";
  }
}

function getServerDraftsSnapshot(): string {
  return "[]";
}

function formatDraftDate(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString("ru-RU", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

/**
 * Shared photo upload, one-click studio demo photo tester, base color switcher,
 * frame presets, saved drafts ("Мои макеты"), and placement toolbar.
 */
export function MockupCustomizerPanel({
  value,
  onChange,
  disabled = false,
  customText = "",
  serviceLabel = "Подарок на заказ",
  showTextileZone = false,
  showApparelSize = false,
  onApplyCaption,
}: MockupCustomizerPanelProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const latestValueRef = useRef<MockupCustomization>(value);
  useEffect(() => {
    latestValueRef.current = value;
  }, [value]);

  const [processing, setProcessing] = useState(false);
  const [uploadingOriginal, setUploadingOriginal] = useState(false);
  const [downloadingPng, setDownloadingPng] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [draftSavedFlash, setDraftSavedFlash] = useState(false);

  // Multi-photo collage builder state
  const collageInputId = useId();
  const collageInputRef = useRef<HTMLInputElement | null>(null);
  const [collageOpen, setCollageOpen] = useState(false);
  const [collageLayout, setCollageLayout] = useState<CollageLayout>("grid-2x2");
  const [collagePhotos, setCollagePhotos] = useState<
    Array<{ id: string; name: string; dataUrl: string }>
  >([]);
  const [collageCaption, setCollageCaption] = useState("");
  const [collageDate, setCollageDate] = useState("");
  const [collageBusy, setCollageBusy] = useState(false);
  const [collageAppliedFlash, setCollageAppliedFlash] = useState(false);
  const collageSeqRef = useRef(0);

  async function handleAddCollageFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setUploadError(null);
    const slots = Math.max(0, 4 - collagePhotos.length);
    if (slots === 0) {
      setUploadError("В коллаж можно добавить до 4 фотографий.");
      return;
    }
    setCollageBusy(true);
    try {
      const next: Array<{ id: string; name: string; dataUrl: string }> = [];
      for (const file of Array.from(fileList).slice(0, slots)) {
        const res = await compressUploadedPhoto(file);
        collageSeqRef.current += 1;
        next.push({
          id: `col-${collageSeqRef.current}`,
          name: res.name,
          dataUrl: res.dataUrl,
        });
      }
      setCollagePhotos((prev) => [...prev, ...next].slice(0, 4));
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Не удалось обработать фото для коллажа."
      );
    } finally {
      setCollageBusy(false);
      if (collageInputRef.current) collageInputRef.current.value = "";
    }
  }

  async function handleLoadDemoCollage() {
    setUploadError(null);
    setCollageBusy(true);
    try {
      const loaded: Array<{ id: string; name: string; dataUrl: string }> = [];
      for (const preset of DEMO_COLLAGE_SOURCES) {
        const res = await compressImageFromUrl(preset.url, preset.name);
        collageSeqRef.current += 1;
        loaded.push({
          id: `col-${collageSeqRef.current}`,
          name: res.name,
          dataUrl: res.dataUrl,
        });
      }
      setCollagePhotos(loaded);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Не удалось загрузить демо-фото."
      );
    } finally {
      setCollageBusy(false);
    }
  }

  async function handleApplyCollage() {
    if (collagePhotos.length === 0) {
      setUploadError("Добавьте фото или нажмите «Демо-коллаж (4 фото)».");
      return;
    }
    setUploadError(null);
    setCollageBusy(true);
    try {
      const composed = await composeCollageDataUrl({
        photoDataUrls: collagePhotos.map((p) => p.dataUrl),
        layout: collageLayout,
        caption: collageCaption || customText,
        dateLabel: collageDate,
      });
      const layoutMeta = COLLAGE_LAYOUTS.find((l) => l.id === collageLayout);
      onChange({
        ...latestValueRef.current,
        photoDataUrl: composed.dataUrl,
        photoName: `коллаж-${layoutMeta?.id ?? "mix"}.jpg`,
        photoWidth: composed.width,
        photoHeight: composed.height,
        originalPhotoId: undefined,
        zoom: 100,
        offsetX: 0,
        offsetY: 0,
        fitMode: "cover",
      });
      setCollageAppliedFlash(true);
      window.setTimeout(() => setCollageAppliedFlash(false), 2200);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Не удалось собрать коллаж."
      );
    } finally {
      setCollageBusy(false);
    }
  }

  const draftsSnapshot = useSyncExternalStore(
    subscribeMockupDrafts,
    getClientDraftsSnapshot,
    getServerDraftsSnapshot
  );
  const savedDrafts = useMemo<SavedMockupDraft[]>(() => {
    if (draftsSnapshot === "[]") return [];
    return readSavedMockupDrafts();
  }, [draftsSnapshot]);

  function handleSaveCurrentDraft() {
    saveMockupDraft({
      serviceLabel,
      customText,
      customization: value,
    });
    window.dispatchEvent(new Event(DRAFTS_EVENT));
    setDraftSavedFlash(true);
    window.setTimeout(() => setDraftSavedFlash(false), 2200);

    if (IS_STATIC_EXPORT) return;
    // Sync draft to authenticated customer's SQLite cloud locker without causing guest 401 noise
    fetch("/api/customer/session", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((sessionPayload: { authenticated?: boolean } | null) => {
        if (!sessionPayload?.authenticated) return;
        return fetch("/api/customer/drafts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: serviceLabel,
            serviceLabel,
            customText,
            customization: value,
          }),
        });
      })
      .catch(() => undefined);
  }

  function handleDeleteDraft(id: string) {
    deleteSavedMockupDraft(id);
    window.dispatchEvent(new Event(DRAFTS_EVENT));
  }

  async function uploadOriginalPrintFile(file: File): Promise<string | undefined> {
    if (IS_STATIC_EXPORT || file.size <= 0 || file.size > 10 * 1024 * 1024) {
      return undefined;
    }
    try {
      setUploadingOriginal(true);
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
    } finally {
      setUploadingOriginal(false);
    }
  }

  async function processFile(file: File | null | undefined) {
    if (!file || disabled) return;
    setUploadError(null);
    setProcessing(true);

    try {
      const result = await compressUploadedPhoto(file);
      const nextState: MockupCustomization = {
        ...latestValueRef.current,
        photoDataUrl: result.dataUrl,
        photoName: result.name,
        photoWidth: result.width,
        photoHeight: result.height,
        originalPhotoId: undefined,
        zoom: 100,
        offsetX: 0,
        offsetY: 0,
      };
      onChange(nextState);

      const originalId = await uploadOriginalPrintFile(file);
      if (originalId && latestValueRef.current.photoName === result.name) {
        onChange({
          ...latestValueRef.current,
          originalPhotoId: originalId,
        });
      }
    } catch (error) {
      setUploadError(
        error instanceof Error
          ? error.message
          : "Не удалось загрузить выбранное фото."
      );
    } finally {
      setProcessing(false);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  }

  async function handleLoadSamplePhoto() {
    if (disabled || processing) return;
    setUploadError(null);
    setProcessing(true);
    try {
      const result = await compressImageFromUrl(
        "/images/srv-family-frame.jpg",
        "пример-макета.jpg"
      );
      onChange({
        ...value,
        photoDataUrl: result.dataUrl,
        photoName: result.name,
        photoWidth: result.width,
        photoHeight: result.height,
        originalPhotoId: undefined,
        zoom: 105,
        offsetX: 0,
        offsetY: 0,
      });
    } catch (error) {
      setUploadError(
        error instanceof Error
          ? error.message
          : "Не удалось загрузить пример изображения."
      );
    } finally {
      setProcessing(false);
    }
  }

  function handleClearPhoto() {
    setUploadError(null);
    onChange({
      ...DEFAULT_MOCKUP_CUSTOMIZATION,
      surfaceColor: value.surfaceColor ?? "white",
    });
  }

  function handleResetPlacement() {
    onChange({
      ...value,
      zoom: 100,
      offsetX: 0,
      offsetY: 0,
      fitMode: "cover",
    });
  }

  async function handleDownloadPreview() {
    if (disabled || downloadingPng) return;
    setUploadError(null);
    setDownloadingPng(true);
    try {
      await downloadStudioMockupPng({
        serviceLabel,
        customText,
        customization: value,
      });
    } catch (error) {
      setUploadError(
        error instanceof Error
          ? error.message
          : "Не удалось скачать PNG-макет."
      );
    } finally {
      setDownloadingPng(false);
    }
  }

  const hasPhoto = Boolean(value.photoDataUrl);
  const activeSurface = value.surfaceColor ?? "white";
  const activeCaptionStyle = value.captionStyle ?? "light";
  const activeFont = value.fontStyle ?? "sans";
  const activeInk = value.inkColor ?? "auto";
  const activeZone = value.printZone ?? "front-a4";
  const activeFrame = value.framePreset ?? "none";
  const qualityBadge = assessPrintQuality(value.photoWidth, value.photoHeight);

  return (
    <div className="mt-4 space-y-3 border-t border-[#E7E0D6]/70 pt-4">
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/*"
        disabled={disabled || processing}
        onChange={(event) => {
          void processFile(event.target.files?.[0]);
        }}
        className="sr-only"
      />

      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragActive(false);
          void processFile(event.dataTransfer.files?.[0]);
        }}
        className={`rounded-xl border border-dashed p-3 transition-colors ${
          dragActive
            ? "border-[#E11D48] bg-rose-50/70"
            : "border-[#CBD5E1] bg-[#FAF7F2]"
        }`}
      >
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-[#0F172A]">
              {hasPhoto
                ? `Загружено фото: ${value.photoName || "изображение"}`
                : "Примерьте ваше фото прямо на макете"}
            </p>
            <p className="mt-0.5 text-[11px] text-[#475569]">
              {hasPhoto
                ? "Потяните фото на превью мышью/пальцем или подгоните ползунками"
                : "JPG, PNG или WebP · перетащите файл, выберите с устройства или откройте пример"}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            {!hasPhoto && (
              <button
                type="button"
                disabled={disabled || processing}
                onClick={() => void handleLoadSamplePhoto()}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-bold text-[#0F172A] transition-colors hover:bg-[#EAE2D6] hover:text-[#E11D48] disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#FF6A00]" />
                <span>Пример фото</span>
              </button>
            )}

            <label
              htmlFor={inputId}
              className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                disabled || processing
                  ? "cursor-not-allowed bg-slate-200 text-slate-500"
                  : "bg-[#0F172A] text-white hover:bg-[#E11D48]"
              }`}
            >
              {processing ? (
                <span>Обработка…</span>
              ) : hasPhoto ? (
                <>
                  <Upload className="h-3.5 w-3.5 shrink-0" />
                  <span>Заменить</span>
                </>
              ) : (
                <>
                  <ImagePlus className="h-3.5 w-3.5 shrink-0" />
                  <span>Загрузить фото</span>
                </>
              )}
            </label>

            {hasPhoto && (
              <button
                type="button"
                onClick={handleClearPhoto}
                aria-label="Удалить загруженное фото"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-[#E11D48] transition-colors hover:bg-rose-100"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-[#E7E0D6] pt-2.5">
          <button
            type="button"
            disabled={disabled}
            aria-expanded={collageOpen}
            onClick={() => setCollageOpen((prev) => !prev)}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors ${
              collageOpen
                ? "bg-[#E11D48] text-white"
                : "bg-white text-[#0F172A] hover:bg-[#EAE2D6] hover:text-[#E11D48]"
            }`}
          >
            <Grid2x2 className="h-3.5 w-3.5 shrink-0" />
            <span>
              {collageOpen
                ? "Скрыть конструктор коллажа"
                : "Собрать коллаж из 2–4 фото"}
            </span>
          </button>
          <span className="text-[11px] text-[#475569]">
            2 рядом, 3 в ряд, 2×2 или Polaroid с датой
          </span>
        </div>

        {collageOpen && (
          <div className="mt-3 space-y-3 border-t border-[#E7E0D6]/80 pt-3">
            <input
              ref={collageInputRef}
              id={collageInputId}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/*"
              disabled={disabled || collageBusy}
              onChange={(event) => void handleAddCollageFiles(event.target.files)}
              className="sr-only"
            />

            <div className="flex flex-wrap gap-1.5">
              {COLLAGE_LAYOUTS.map((opt) => {
                const selected = collageLayout === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setCollageLayout(opt.id)}
                    title={opt.hint}
                    className={`inline-flex min-h-[44px] items-center rounded-xl px-3 text-xs font-bold transition-colors ${
                      selected
                        ? "bg-[#0F172A] text-white"
                        : "bg-white text-[#0F172A] hover:bg-[#EAE2D6]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-2">
              <label
                htmlFor={collageInputId}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] hover:bg-[#EAE2D6]"
              >
                <ImagePlus className="h-3.5 w-3.5 shrink-0" />
                <span>Добавить фото ({collagePhotos.length}/4)</span>
              </label>

              <button
                type="button"
                disabled={disabled || collageBusy}
                onClick={() => void handleLoadDemoCollage()}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-amber-50 px-3.5 py-2 text-xs font-bold text-[#9A3412] hover:bg-amber-100 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span>Демо-коллаж (4 фото)</span>
              </button>
            </div>

            {collagePhotos.length > 0 && (
              <div className="grid grid-cols-4 gap-2">
                {collagePhotos.map((item, idx) => (
                  <div
                    key={item.id}
                    className="relative aspect-square overflow-hidden rounded-xl bg-white"
                  >
                    <div
                      role="img"
                      aria-label={`Кадр ${idx + 1}: ${item.name}`}
                      className="h-full w-full bg-cover bg-center"
                      style={{ backgroundImage: `url("${item.dataUrl}")` }}
                    />
                    <button
                      type="button"
                      aria-label={`Убрать кадр ${idx + 1}`}
                      onClick={() =>
                        setCollagePhotos((prev) =>
                          prev.filter((p) => p.id !== item.id)
                        )
                      }
                      className="absolute right-0.5 top-0.5 inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/70 text-white hover:bg-[#E11D48]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {collageLayout === "polaroid-date" && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  maxLength={60}
                  value={collageCaption}
                  onChange={(e) => setCollageCaption(e.target.value)}
                  placeholder="Подпись на рамке (напр. Наш отпуск)"
                  className="min-h-[44px] rounded-xl border border-[#E7E0D6] bg-white px-3 text-xs text-[#0F172A]"
                />
                <input
                  type="text"
                  maxLength={24}
                  value={collageDate}
                  onChange={(e) => setCollageDate(e.target.value)}
                  placeholder="Дата (напр. Декабрь 2026)"
                  className="min-h-[44px] rounded-xl border border-[#E7E0D6] bg-white px-3 text-xs text-[#0F172A]"
                />
              </div>
            )}

            <button
              type="button"
              disabled={disabled || collageBusy || collagePhotos.length === 0}
              onClick={() => void handleApplyCollage()}
              className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white transition-colors disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 ${
                collageAppliedFlash
                  ? "bg-[#0F766E]"
                  : "bg-[#E11D48] hover:bg-[#BE123C]"
              }`}
            >
              <Check className="h-4 w-4 shrink-0" />
              <span>
                {collageBusy
                  ? "Собираем коллаж…"
                  : collageAppliedFlash
                    ? "Коллаж применён на макет!"
                    : "Применить коллаж на макет"}
              </span>
            </button>
          </div>
        )}
      </div>

      {hasPhoto && (qualityBadge || uploadingOriginal || value.originalPhotoId) && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          {qualityBadge && (
            <div className="min-w-0">
              <span
                className={`font-bold ${
                  qualityBadge.level === "high"
                    ? "text-[#0F766E]"
                    : qualityBadge.level === "good"
                      ? "text-[#0284C7]"
                      : "text-amber-700"
                }`}
              >
                {qualityBadge.label}
              </span>
              <span className="ml-1.5 text-[#475569]">· {qualityBadge.hint}</span>
            </div>
          )}
          {uploadingOriginal && (
            <span className="font-semibold text-[#475569]">
              Загружаем оригинал для печати…
            </span>
          )}
          {!uploadingOriginal && value.originalPhotoId && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-bold text-[#0F766E] border border-emerald-200">
              <Check className="h-3 w-3" />
              <span>Оригинал 300 DPI сохранён</span>
            </span>
          )}
        </div>
      )}

      {showTextileZone && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E0D6]/60 pt-3">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#475569]">
            <Layers className="h-3.5 w-3.5 text-[#0F766E]" />
            <span>Зона и формат печати:</span>
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {MOCKUP_PRINT_ZONE_OPTIONS.map((zone) => {
              const selected = activeZone === zone.id;
              return (
                <button
                  key={zone.id}
                  type="button"
                  onClick={() => onChange({ ...value, printZone: zone.id })}
                  aria-pressed={selected}
                  className={`inline-flex min-h-[44px] items-center rounded-xl px-3 text-[11px] font-bold transition-colors ${
                    selected
                      ? "bg-emerald-50 text-[#0F766E] ring-1 ring-[#0F766E]/40"
                      : "bg-[#F5F0E8] text-[#0F172A] hover:bg-[#EAE2D6]"
                  }`}
                >
                  {zone.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {showApparelSize && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E0D6]/60 pt-3">
          <span className="text-[11px] font-bold text-[#475569]">
            Размер изделия:
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {MOCKUP_TEXTILE_SIZES.map((size) => {
              const selected = value.textileSize === size;
              return (
                <button
                  key={size}
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    onChange({
                      ...value,
                      textileSize: selected ? undefined : size,
                    })
                  }
                  aria-pressed={selected}
                  className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl px-2.5 font-mono-num text-xs font-bold transition-colors ${
                    selected
                      ? "bg-rose-50 text-[#E11D48] ring-1 ring-[#E11D48]/40"
                      : "bg-[#F5F0E8] text-[#0F172A] hover:bg-[#EAE2D6]"
                  }`}
                >
                  {size}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E0D6]/60 pt-3">
        <span className="text-[11px] font-bold text-[#475569]">
          Цвет основы:
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {MOCKUP_SURFACE_OPTIONS.map((opt) => {
            const selected = activeSurface === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChange({ ...value, surfaceColor: opt.id })}
                aria-pressed={selected}
                aria-label={`Цвет основы: ${opt.label}`}
                title={opt.label}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2.5 text-[11px] font-bold transition-colors ${
                  selected
                    ? "bg-rose-50 text-[#E11D48] ring-1 ring-[#E11D48]/40"
                    : "bg-[#F5F0E8] text-[#0F172A] hover:bg-[#EAE2D6]"
                }`}
              >
                <span
                  className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-slate-300"
                  style={{ backgroundColor: opt.fillHex }}
                >
                  {selected && (
                    <Check
                      className={`h-2.5 w-2.5 ${
                        opt.isDark ? "text-white" : "text-[#E11D48]"
                      }`}
                    />
                  )}
                </span>
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2.5 border-t border-[#E7E0D6]/60 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#475569]">
            <Type className="h-3.5 w-3.5 text-[#E11D48]" />
            <span>Шрифт надписи:</span>
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {MOCKUP_FONT_OPTIONS.map((opt) => {
              const selected = activeFont === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChange({ ...value, fontStyle: opt.id })}
                  aria-pressed={selected}
                  style={{ fontFamily: opt.cssFamily }}
                  className={`inline-flex min-h-[44px] items-center rounded-xl px-3 text-xs font-bold transition-colors ${
                    selected
                      ? "bg-[#0F172A] text-white"
                      : "bg-[#F5F0E8] text-[#0F172A] hover:bg-[#EAE2D6]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#475569]">
            <Palette className="h-3.5 w-3.5 text-[#FF6A00]" />
            <span>Цвет надписи:</span>
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {MOCKUP_INK_OPTIONS.map((ink) => {
              const selected = activeInk === ink.id;
              return (
                <button
                  key={ink.id}
                  type="button"
                  onClick={() => onChange({ ...value, inkColor: ink.id })}
                  aria-pressed={selected}
                  aria-label={`Цвет текста: ${ink.label}`}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2.5 text-[11px] font-bold transition-colors ${
                    selected
                      ? "bg-rose-50 text-[#E11D48] ring-1 ring-[#E11D48]/40"
                      : "bg-[#F5F0E8] text-[#0F172A] hover:bg-[#EAE2D6]"
                  }`}
                >
                  <span
                    className="inline-block h-3.5 w-3.5 rounded-full border border-slate-300"
                    style={{ backgroundColor: ink.swatchHex }}
                  />
                  <span>{ink.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#475569]">
            <Frame className="h-3.5 w-3.5 text-[#0F766E]" />
            <span>Оформление и рамка:</span>
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {MOCKUP_FRAME_OPTIONS.map((fr) => {
              const selected = activeFrame === fr.id;
              return (
                <button
                  key={fr.id}
                  type="button"
                  onClick={() => onChange({ ...value, framePreset: fr.id })}
                  aria-pressed={selected}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2.5 text-[11px] font-bold transition-colors ${
                    selected
                      ? "bg-emerald-50 text-[#0F766E] ring-1 ring-[#0F766E]/40"
                      : "bg-[#F5F0E8] text-[#0F172A] hover:bg-[#EAE2D6]"
                  }`}
                >
                  {fr.id !== "none" && (
                    <span
                      className="inline-block h-3 w-3 rounded-sm border border-slate-300"
                      style={{ backgroundColor: fr.borderHex }}
                    />
                  )}
                  <span>{fr.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {onApplyCaption && (
          <div className="space-y-1.5 pt-1">
            <span className="block text-[11px] font-bold text-[#475569]">
              Быстрые идеи пожелания:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {MOCKUP_OCCASION_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  disabled={disabled}
                  onClick={() => onApplyCaption(preset.text)}
                  className={`inline-flex min-h-[44px] items-center rounded-xl px-2.5 text-[11px] font-semibold transition-colors ${
                    customText.trim() === preset.text
                      ? "bg-rose-50 text-[#E11D48] ring-1 ring-[#E11D48]/40"
                      : "bg-[#F5F0E8] text-[#0F172A] hover:bg-[#EAE2D6]"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {uploadError && (
        <p
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-[#BE123C]"
        >
          {uploadError}
        </p>
      )}

      {hasPhoto && (
        <div className="space-y-2.5 border-t border-[#E7E0D6]/60 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center rounded-lg bg-[#F5F0E8] p-0.5">
              <button
                type="button"
                onClick={() => onChange({ ...value, fitMode: "cover" })}
                className={`inline-flex min-h-[44px] items-center gap-1 rounded-md px-2.5 text-[11px] font-bold transition-colors ${
                  value.fitMode === "cover"
                    ? "bg-[#0F172A] text-white"
                    : "text-[#475569] hover:text-[#0F172A]"
                }`}
              >
                <Maximize2 className="h-3 w-3" />
                <span>Заполнить</span>
              </button>
              <button
                type="button"
                onClick={() => onChange({ ...value, fitMode: "contain" })}
                className={`inline-flex min-h-[44px] items-center gap-1 rounded-md px-2.5 text-[11px] font-bold transition-colors ${
                  value.fitMode === "contain"
                    ? "bg-[#0F172A] text-white"
                    : "text-[#475569] hover:text-[#0F172A]"
                }`}
              >
                <Minimize2 className="h-3 w-3" />
                <span>Целиком</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleResetPlacement}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-[#F5F0E8] px-2.5 text-[11px] font-semibold text-[#475569] hover:bg-[#EAE2D6] hover:text-[#0F172A]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>По центру</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[11px] font-semibold text-[#475569]">
              Плашка надписи:
            </span>
            <div className="inline-flex flex-wrap items-center gap-1">
              {CAPTION_STYLE_OPTIONS.map((opt) => {
                const selected = activeCaptionStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange({ ...value, captionStyle: opt.id })}
                    className={`min-h-[44px] rounded-lg px-2.5 text-[11px] font-bold transition-colors ${
                      selected
                        ? "bg-[#0F172A] text-white"
                        : "bg-[#F5F0E8] text-[#475569] hover:bg-[#EAE2D6] hover:text-[#0F172A]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <label className="block space-y-1 text-[11px] font-semibold text-[#475569]">
              <span className="flex justify-between">
                <span>Масштаб</span>
                <span className="font-mono-num font-bold text-[#0F172A]">
                  {value.zoom}%
                </span>
              </span>
              <input
                type="range"
                min={100}
                max={200}
                step={5}
                value={value.zoom}
                onChange={(e) =>
                  onChange({ ...value, zoom: Number(e.target.value) })
                }
                className="w-full accent-[#E11D48]"
              />
            </label>

            <label className="block space-y-1 text-[11px] font-semibold text-[#475569]">
              <span className="flex justify-between">
                <span>Сдвиг ← →</span>
                <span className="font-mono-num font-bold text-[#0F172A]">
                  {value.offsetX > 0 ? `+${value.offsetX}` : value.offsetX}%
                </span>
              </span>
              <input
                type="range"
                min={-50}
                max={50}
                step={5}
                value={value.offsetX}
                onChange={(e) =>
                  onChange({ ...value, offsetX: Number(e.target.value) })
                }
                className="w-full accent-[#E11D48]"
              />
            </label>

            <label className="block space-y-1 text-[11px] font-semibold text-[#475569]">
              <span className="flex justify-between">
                <span>Сдвиг ↑ ↓</span>
                <span className="font-mono-num font-bold text-[#0F172A]">
                  {value.offsetY > 0 ? `+${value.offsetY}` : value.offsetY}%
                </span>
              </span>
              <input
                type="range"
                min={-50}
                max={50}
                step={5}
                value={value.offsetY}
                onChange={(e) =>
                  onChange({ ...value, offsetY: Number(e.target.value) })
                }
                className="w-full accent-[#E11D48]"
              />
            </label>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E0D6]/60 pt-3">
        <span className="text-[11px] text-[#475569]">
          Сохраните черновик в «Мои макеты» или скачайте карточку PNG для согласования
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={handleSaveCurrentDraft}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-colors disabled:opacity-50 ${
              draftSavedFlash
                ? "bg-[#0F766E] text-white"
                : "bg-[#F5F0E8] text-[#0F172A] hover:bg-[#EAE2D6] hover:text-[#0F766E]"
            }`}
          >
            <BookmarkPlus className="h-3.5 w-3.5 shrink-0" />
            <span>
              {draftSavedFlash ? "Сохранено!" : "Сохранить в Мои макеты"}
            </span>
          </button>

          <button
            type="button"
            disabled={disabled || downloadingPng}
            onClick={() => void handleDownloadPreview()}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#F5F0E8] px-3.5 text-xs font-bold text-[#0F172A] transition-colors hover:bg-[#EAE2D6] hover:text-[#E11D48] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            <span>{downloadingPng ? "Сохраняем…" : "Скачать превью (PNG)"}</span>
          </button>
        </div>
      </div>

      {savedDrafts.length > 0 && (
        <div className="space-y-2 border-t border-[#E7E0D6]/60 pt-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#475569]">
              Мои сохранённые макеты ({savedDrafts.length})
            </span>
            <span className="text-[11px] text-[#64748B]">
              Нажмите, чтобы загрузить
            </span>
          </div>
          <div className="flex flex-col gap-1.5">
            {savedDrafts.map((draft) => (
              <div
                key={draft.id}
                className="flex w-full max-w-full items-center justify-between gap-2 rounded-xl bg-[#FAF7F2] px-2.5 py-1.5 text-xs"
              >
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    onChange({
                      ...DEFAULT_MOCKUP_CUSTOMIZATION,
                      ...draft.customization,
                    });
                    if (onApplyCaption && draft.customText) {
                      onApplyCaption(draft.customText);
                    }
                  }}
                  className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 text-left font-bold text-[#0F172A] hover:text-[#E11D48]"
                >
                  {isSafeImageDataUrl(draft.customization.photoDataUrl) && (
                    <span
                      aria-hidden="true"
                      className="inline-block h-7 w-7 shrink-0 rounded border border-[#E7E0D6] bg-white bg-cover bg-center"
                      style={{
                        backgroundImage: `url("${draft.customization.photoDataUrl}")`,
                      }}
                    />
                  )}
                  <span className="min-w-0 flex-1 whitespace-normal break-words leading-snug">
                    {draft.serviceLabel}
                    {draft.customText ? ` · «${draft.customText}»` : ""}
                  </span>
                  <span className="shrink-0 font-mono-num text-[10px] font-semibold text-[#64748B]">
                    {formatDraftDate(draft.savedAt)}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteDraft(draft.id)}
                  aria-label="Удалить сохранённый макет"
                  className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-[#64748B] hover:bg-rose-50 hover:text-[#E11D48]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
