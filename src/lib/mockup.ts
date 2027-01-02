import { withBasePath } from "@/lib/asset-path";

export type MockupSurfaceColor = "white" | "cream" | "pink" | "black";
export type MockupCaptionStyle = "light" | "dark" | "hidden";
export type MockupFontPreset = "sans" | "display" | "script";
export type MockupInkColor = "auto" | "slate" | "rose" | "amber" | "white";
export type MockupPrintZone = "front-a4" | "back-a4" | "large-a3";
export type MockupTextileSize = "XS" | "S" | "M" | "L" | "XL" | "XXL";
export const MOCKUP_TEXTILE_SIZES: MockupTextileSize[] = [
  "XS",
  "S",
  "M",
  "L",
  "XL",
  "XXL",
];
export type MockupFramePreset =
  | "none"
  | "polaroid"
  | "postal-stamp"
  | "gold-award"
  | "heart-badge";
export type DesignerAssistMode = "none" | "basic-free" | "remove-bg" | "collage";

export interface MockupCustomization {
  photoDataUrl?: string;
  photoName?: string;
  photoWidth?: number;
  photoHeight?: number;
  originalPhotoId?: string;
  zoom: number;
  offsetX: number;
  offsetY: number;
  fitMode: "cover" | "contain";
  surfaceColor?: MockupSurfaceColor;
  captionStyle?: MockupCaptionStyle;
  fontStyle?: MockupFontPreset;
  inkColor?: MockupInkColor;
  printZone?: MockupPrintZone;
  textileSize?: MockupTextileSize;
  framePreset?: MockupFramePreset;
  designerAssist?: DesignerAssistMode;
}

export function resolveTextileSize(size?: unknown): MockupTextileSize | undefined {
  if (
    size === "XS" ||
    size === "S" ||
    size === "M" ||
    size === "L" ||
    size === "XL" ||
    size === "XXL"
  ) {
    return size;
  }
  return undefined;
}

export const DEFAULT_MOCKUP_CUSTOMIZATION: MockupCustomization = {
  photoDataUrl: undefined,
  photoName: undefined,
  photoWidth: undefined,
  photoHeight: undefined,
  originalPhotoId: undefined,
  zoom: 100,
  offsetX: 0,
  offsetY: 0,
  fitMode: "cover",
  surfaceColor: "white",
  captionStyle: "light",
  fontStyle: "sans",
  inkColor: "auto",
  printZone: "front-a4",
  framePreset: "none",
  designerAssist: "none",
};

export interface MockupFrameOption {
  id: MockupFramePreset;
  label: string;
  badgeText?: string;
  borderHex: string;
}

export const MOCKUP_FRAME_OPTIONS: MockupFrameOption[] = [
  { id: "none", label: "Без рамки", borderHex: "transparent" },
  {
    id: "polaroid",
    label: "Полароид",
    badgeText: "НА ПАМЯТЬ · 2026",
    borderHex: "#FFFFFF",
  },
  {
    id: "postal-stamp",
    label: "Марка Нальчик",
    badgeText: "ПОЧТА РАДОСТИ · 360000",
    borderHex: "#E11D48",
  },
  {
    id: "gold-award",
    label: "Золотая рамка",
    badgeText: "ПРЕМИУМ СУВЕНИР",
    borderHex: "#D97706",
  },
  {
    id: "heart-badge",
    label: "С любовью ♥",
    badgeText: "С ЛЮБОВЬЮ ♥",
    borderHex: "#EC4899",
  },
];

export interface DesignerAssistOption {
  id: DesignerAssistMode;
  label: string;
  tag: string;
  hint: string;
}

export const DESIGNER_ASSIST_OPTIONS: DesignerAssistOption[] = [
  {
    id: "none",
    label: "Печать сразу по моему макету",
    tag: "0 ₽",
    hint: "Напечатаем в точности как на превью",
  },
  {
    id: "basic-free",
    label: "Проверка фото и аккуратная вёрстка подписи",
    tag: "0 ₽ · Бесплатно",
    hint: "Мастер выровняет горизонт и подберёт размер текста перед печатью",
  },
  {
    id: "remove-bg",
    label: "Удалить фон / улучшить свет и резкость",
    tag: "Бесплатно от 1 500 ₽ (иначе +150 ₽)",
    hint: "Пришлём готовый макет на согласование в WhatsApp/Telegram",
  },
  {
    id: "collage",
    label: "Собрать фотоколлаж из 2–5 фото или дизайн с нуля",
    tag: "Бесплатно от 2 500 ₽ (иначе +300 ₽)",
    hint: "Дизайнер соберёт композицию и пришлёт превью перед печатью",
  },
];

export function resolveDesignerAssistMode(mode?: unknown): DesignerAssistMode {
  if (mode === "basic-free" || mode === "remove-bg" || mode === "collage") {
    return mode;
  }
  return "none";
}

/**
 * Computes studio designer assistance surcharge based on server-validated subtotal.
 */
export function computeDesignerAssistFee(
  mode: DesignerAssistMode | undefined,
  subtotal: number
): number {
  const resolved = resolveDesignerAssistMode(mode);
  const safeSubtotal = Number.isFinite(subtotal) ? Math.max(0, subtotal) : 0;
  if (resolved === "remove-bg") {
    return safeSubtotal >= 1500 ? 0 : 150;
  }
  if (resolved === "collage") {
    return safeSubtotal >= 2500 ? 0 : 300;
  }
  return 0;
}

export function resolveFrameOption(
  preset?: MockupFramePreset
): MockupFrameOption {
  return (
    MOCKUP_FRAME_OPTIONS.find((item) => item.id === preset) ??
    MOCKUP_FRAME_OPTIONS[0]
  );
}

export const MOCKUP_PRINT_ZONE_OPTIONS: Array<{
  id: MockupPrintZone;
  label: string;
}> = [
  { id: "front-a4", label: "Спереди (А4)" },
  { id: "back-a4", label: "На спине (А4)" },
  { id: "large-a3", label: "Крупно (А3)" },
];

export interface MockupFontOption {
  id: MockupFontPreset;
  label: string;
  note: string;
  cssFamily: string;
}

export const MOCKUP_FONT_OPTIONS: MockupFontOption[] = [
  {
    id: "sans",
    label: "Обычный",
    note: "Чёткий",
    cssFamily: "var(--font-golos-text), system-ui, sans-serif",
  },
  {
    id: "display",
    label: "Эффектный",
    note: "Крупный",
    cssFamily: "var(--font-unbounded), system-ui, sans-serif",
  },
  {
    id: "script",
    label: "Рукописный",
    note: "От руки",
    cssFamily: '"Segoe Script", Georgia, cursive',
  },
];

export interface MockupInkOption {
  id: MockupInkColor;
  label: string;
  hex: string | null;
  swatchHex: string;
}

export const MOCKUP_INK_OPTIONS: MockupInkOption[] = [
  { id: "auto", label: "Авто", hex: null, swatchHex: "#64748B" },
  { id: "slate", label: "Графит", hex: "#0F172A", swatchHex: "#0F172A" },
  { id: "rose", label: "Алый", hex: "#E11D48", swatchHex: "#E11D48" },
  { id: "amber", label: "Золотой", hex: "#D97706", swatchHex: "#D97706" },
  { id: "white", label: "Белый", hex: "#FFFFFF", swatchHex: "#FFFFFF" },
];

export const MOCKUP_OCCASION_PRESETS: Array<{ label: string; text: string }> = [
  { label: "День рождения", text: "С днём рождения! Пусть сбудется всё!" },
  { label: "Маме", text: "Любимой маме с теплом и заботой" },
  { label: "Другу", text: "Ты лучший! Заряжай улыбкой каждый день" },
  { label: "Авто-брелок", text: "Нальчик · 07 · Удачи в пути" },
  { label: "Памятный год", text: "Самый тёплый момент · 2026" },
];

export function resolveFontOption(preset?: MockupFontPreset): MockupFontOption {
  return (
    MOCKUP_FONT_OPTIONS.find((item) => item.id === preset) ??
    MOCKUP_FONT_OPTIONS[0]
  );
}

export function resolveCanvasFontFamily(preset?: MockupFontPreset): string {
  if (typeof window !== "undefined") {
    if (preset === "script") {
      return '"Segoe Script", Georgia, cursive';
    }
    const varName =
      preset === "display"
        ? "--font-unbounded"
        : "--font-golos-text";
    const resolved =
      window
        .getComputedStyle(document.body)
        .getPropertyValue(varName)
        .trim() ||
      window
        .getComputedStyle(document.documentElement)
        .getPropertyValue(varName)
        .trim();
    if (resolved) return resolved;
  }
  if (preset === "script") return '"Segoe Script", Georgia, cursive';
  if (preset === "display") return "'Unbounded', system-ui, sans-serif";
  return "'Golos Text', system-ui, sans-serif";
}

export function resolveInkHex(
  inkColor: MockupInkColor | undefined,
  fallbackHex: string
): string {
  const found = MOCKUP_INK_OPTIONS.find((item) => item.id === inkColor);
  return found?.hex ?? fallbackHex;
}

export interface MockupSurfaceOption {
  id: MockupSurfaceColor;
  label: string;
  fillHex: string;
  strokeHex: string;
  isDark: boolean;
}

export const MOCKUP_SURFACE_OPTIONS: MockupSurfaceOption[] = [
  {
    id: "white",
    label: "Белая",
    fillHex: "#FFFFFF",
    strokeHex: "#CBD5E1",
    isDark: false,
  },
  {
    id: "cream",
    label: "Кремовая",
    fillHex: "#FEF3C7",
    strokeHex: "#D97706",
    isDark: false,
  },
  {
    id: "pink",
    label: "Розовая",
    fillHex: "#FCE7F3",
    strokeHex: "#EC4899",
    isDark: false,
  },
  {
    id: "black",
    label: "Чёрная",
    fillHex: "#1E293B",
    strokeHex: "#0F172A",
    isDark: true,
  },
];

export function resolveSurfacePalette(
  color?: MockupSurfaceColor
): MockupSurfaceOption {
  return (
    MOCKUP_SURFACE_OPTIONS.find((item) => item.id === color) ??
    MOCKUP_SURFACE_OPTIONS[0]
  );
}

const SAFE_IMAGE_DATA_URL_REGEX =
  /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export const MAX_UPLOADED_PHOTO_DATA_URL_LENGTH = 90_000;

/**
 * Verifies that an uploaded photo data URI is strictly a compressed raster image
 * (JPEG/PNG/WebP) with no SVG or script payload.
 */
export function isSafeImageDataUrl(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= MAX_UPLOADED_PHOTO_DATA_URL_LENGTH &&
    SAFE_IMAGE_DATA_URL_REGEX.test(value)
  );
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Не удалось прочитать изображение."));
    img.src = src;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Некорректный формат файла."));
      }
    };
    reader.onerror = () => reject(new Error("Ошибка чтения выбранного файла."));
    reader.readAsDataURL(file);
  });
}

function renderScaledJpeg(
  img: HTMLImageElement,
  maxEdge: number,
  quality: number
): string {
  const ratio = Math.min(1, maxEdge / Math.max(img.width || 1, img.height || 1));
  const width = Math.max(1, Math.round(img.width * ratio));
  const height = Math.max(1, Math.round(img.height * ratio));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Браузер не поддерживает обработку изображения.");
  }

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  return canvas.toDataURL("image/jpeg", quality);
}

function compressLoadedImage(img: HTMLImageElement): string {
  let compressed = renderScaledJpeg(img, 480, 0.84);
  if (compressed.length > MAX_UPLOADED_PHOTO_DATA_URL_LENGTH) {
    compressed = renderScaledJpeg(img, 360, 0.72);
  }
  if (compressed.length > MAX_UPLOADED_PHOTO_DATA_URL_LENGTH) {
    compressed = renderScaledJpeg(img, 260, 0.65);
  }
  if (!isSafeImageDataUrl(compressed)) {
    throw new Error("Не удалось подготовить миниатюру изображения.");
  }
  return compressed;
}

/**
 * Compresses and normalizes a client-selected photo into a safe JPEG data URL
 * suitable for live SVG mockup preview, cart persistence, and order lead submission.
 */
export async function compressUploadedPhoto(
  file: File
): Promise<{ dataUrl: string; name: string; width: number; height: number }> {
  if (
    !file.type.startsWith("image/") &&
    !/\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(file.name)
  ) {
    throw new Error("Пожалуйста, выберите изображение (JPG, PNG или WebP).");
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error("Файл слишком большой (максимум 20 МБ).");
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(rawDataUrl);
  const compressed = compressLoadedImage(img);
  const cleanName =
    file.name.replace(/[<>"'\0]/g, "").trim().slice(0, 80) || "photo.jpg";

  return {
    dataUrl: compressed,
    name: cleanName,
    width: img.naturalWidth || img.width || 0,
    height: img.naturalHeight || img.height || 0,
  };
}

/**
 * Loads a local studio sample image URL through canvas compression so visitors
 * can test live mockup cropping and surface colors in one click before uploading.
 */
export async function compressImageFromUrl(
  imageUrl: string,
  displayName = "sample-photo.jpg"
): Promise<{ dataUrl: string; name: string; width: number; height: number }> {
  const img = await loadImageElement(withBasePath(imageUrl));
  const compressed = compressLoadedImage(img);
  return {
    dataUrl: compressed,
    name: displayName,
    width: img.naturalWidth || img.width || 0,
    height: img.naturalHeight || img.height || 0,
  };
}

/**
 * Evaluates uploaded raster image dimensions for print crispness feedback in the studio UI.
 */
export function assessPrintQuality(
  width?: number,
  height?: number
): { level: "high" | "good" | "low"; label: string; hint: string } | null {
  if (!width || !height || width <= 0 || height <= 0) return null;
  const maxSide = Math.max(width, height);
  const minSide = Math.min(width, height);
  if (maxSide >= 1600 && minSide >= 1000) {
    return {
      level: "high",
      label: `Чёткое фото (${width}×${height} px)`,
      hint: "Отлично для футболок А4/А3, подушек и пазлов",
    };
  }
  if (maxSide >= 750 && minSide >= 500) {
    return {
      level: "good",
      label: `Хорошо для сувениров (${width}×${height} px)`,
      hint: "Чётко напечатается на кружке, брелоке и фото 10×15",
    };
  }
  return {
    level: "low",
    label: `Низкое разрешение (${width}×${height} px)`,
    hint: "Для крупного принта лучше прикрепить оригинал без сжатия мессенджера",
  };
}

/**
 * Appends selected non-default base surface color to custom gift instructions.
 */
export function appendSurfaceColorNote(
  customText: string,
  surfaceColor?: MockupSurfaceColor
): string | undefined {
  const base = customText.trim();
  const palette = resolveSurfacePalette(surfaceColor);
  if (!surfaceColor || surfaceColor === "white") {
    return base || undefined;
  }
  const colorTag = `Основа: ${palette.label}`;
  if (base.toLowerCase().includes(palette.label.toLowerCase())) {
    return base;
  }
  return base ? `${base} (${colorTag})` : colorTag;
}

/**
 * Formats complete studio production notes including surface color, font style, and ink tint.
 */
export function formatMockupOrderNote(
  customText: string,
  customization?: MockupCustomization
): string | undefined {
  const base = customText.trim();
  if (!customization) {
    return base || undefined;
  }

  const tags: string[] = [];
  const palette = resolveSurfacePalette(customization.surfaceColor);
  if (customization.surfaceColor && customization.surfaceColor !== "white") {
    tags.push(`Основа: ${palette.label}`);
  }
  if (customization.fontStyle && customization.fontStyle !== "sans") {
    tags.push(`Шрифт: ${resolveFontOption(customization.fontStyle).label}`);
  }
  if (customization.inkColor && customization.inkColor !== "auto") {
    const inkLabel =
      MOCKUP_INK_OPTIONS.find((opt) => opt.id === customization.inkColor)
        ?.label ?? "";
    if (inkLabel) tags.push(`Текст: ${inkLabel}`);
  }
  if (customization.printZone && customization.printZone !== "front-a4") {
    const zoneLabel =
      MOCKUP_PRINT_ZONE_OPTIONS.find(
        (opt) => opt.id === customization.printZone
      )?.label ?? "";
    if (zoneLabel) tags.push(`Зона: ${zoneLabel}`);
  }
  const safeTextileSize = resolveTextileSize(customization.textileSize);
  if (safeTextileSize) {
    tags.push(`Размер: ${safeTextileSize}`);
  }
  if (customization.framePreset && customization.framePreset !== "none") {
    const frameOpt = resolveFrameOption(customization.framePreset);
    tags.push(`Рамка: ${frameOpt.label}`);
  }
  if (customization.designerAssist && customization.designerAssist !== "none") {
    const designerOpt = DESIGNER_ASSIST_OPTIONS.find(
      (opt) => opt.id === customization.designerAssist
    );
    if (designerOpt) tags.push(`Дизайнер: ${designerOpt.label}`);
  }

  if (tags.length === 0) {
    return base || undefined;
  }

  const summary = tags.join(", ");
  return base ? `${base} (${summary})` : summary;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split("\n");
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines.slice(0, 4);
}

export function triggerDataUrlDownload(dataUrl: string, filename: string) {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Renders a crisp studio mockup card PNG (surface color, uploaded photo crop, styled typography)
 * directly on canvas without CORS/foreignObject restrictions and starts browser download.
 */
export async function downloadStudioMockupPng(options: {
  serviceLabel?: string;
  customText?: string;
  customization: MockupCustomization;
}): Promise<void> {
  const { serviceLabel = "Подарок на заказ", customText = "", customization } = options;
  const W = 960;
  const H = 680;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Браузер не поддерживает экспорт макета.");
  }

  // Craft-paper backdrop
  ctx.fillStyle = "#FAF7F2";
  ctx.fillRect(0, 0, W, H);

  // Subtle postal border
  ctx.strokeStyle = "#E7E0D6";
  ctx.lineWidth = 4;
  drawRoundedRectPath(ctx, 20, 20, W - 40, H - 40, 28);
  ctx.stroke();

  // Header strip
  ctx.fillStyle = "#0F172A";
  ctx.font = "800 22px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(`ПОЧТА РАДОСТИ · МАКЕТ ДЛЯ ПЕЧАТИ`, 52, 62);

  const surface = resolveSurfacePalette(customization.surfaceColor);
  ctx.fillStyle = "#E11D48";
  ctx.font = "700 18px system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(`${serviceLabel} · Основа: ${surface.label}`, W - 52, 62);

  // Printable product zone
  const zoneX = 110;
  const zoneY = 104;
  const zoneW = W - 220;
  const zoneH = 470;

  ctx.save();
  ctx.shadowColor = "rgba(15, 23, 42, 0.14)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = surface.fillHex;
  drawRoundedRectPath(ctx, zoneX, zoneY, zoneW, zoneH, 24);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = surface.strokeHex;
  ctx.lineWidth = 3;
  drawRoundedRectPath(ctx, zoneX, zoneY, zoneW, zoneH, 24);
  ctx.stroke();

  // Inner safe print window
  const innerX = zoneX + 36;
  const innerY = zoneY + 32;
  const innerW = zoneW - 72;
  const innerH = zoneH - 64;

  ctx.save();
  drawRoundedRectPath(ctx, innerX, innerY, innerW, innerH, 16);
  ctx.clip();

  const fontCss = resolveCanvasFontFamily(customization.fontStyle);
  const cleanText = customText.trim();
  const captionStyle = customization.captionStyle ?? "light";

  if (isSafeImageDataUrl(customization.photoDataUrl)) {
    const img = await loadImageElement(customization.photoDataUrl);
    ctx.fillStyle = surface.isDark ? "#1E293B" : "#FFFFFF";
    ctx.fillRect(innerX, innerY, innerW, innerH);

    const imgAspect = img.width / (img.height || 1);
    const zoneAspect = innerW / innerH;
    let baseW = innerW;
    let baseH = innerH;
    if (customization.fitMode === "contain") {
      if (imgAspect > zoneAspect) {
        baseW = innerW;
        baseH = innerW / imgAspect;
      } else {
        baseH = innerH;
        baseW = innerH * imgAspect;
      }
    } else if (imgAspect > zoneAspect) {
      baseH = innerH;
      baseW = innerH * imgAspect;
    } else {
      baseW = innerW;
      baseH = innerW / imgAspect;
    }

    const scale = (customization.zoom ?? 100) / 100;
    const drawW = baseW * scale;
    const drawH = baseH * scale;
    const drawX =
      innerX +
      (innerW - drawW) / 2 +
      ((customization.offsetX ?? 0) * 0.45 * innerW) / 100;
    const drawY =
      innerY +
      (innerH - drawH) / 2 +
      ((customization.offsetY ?? 0) * 0.45 * innerH) / 100;
    ctx.drawImage(img, drawX, drawY, drawW, drawH);

    if (captionStyle !== "hidden" && cleanText.length > 0) {
      const fontSize = customization.fontStyle === "script" ? 34 : 26;
      ctx.font = `700 ${fontSize}px ${fontCss}`;
      const lines = wrapCanvasLines(ctx, cleanText, innerW * 0.78);
      if (lines.length > 0) {
        const lh = fontSize + 8;
        const maxW = Math.max(...lines.map((l) => ctx.measureText(l).width));
        const pillW = Math.min(innerW - 36, maxW + 44);
        const pillH = lines.length * lh + 20;
        const pillX = innerX + (innerW - pillW) / 2;
        const pillY = innerY + innerH - pillH - 18;

        ctx.fillStyle =
          captionStyle === "dark"
            ? "rgba(15, 23, 42, 0.88)"
            : "rgba(255, 255, 255, 0.92)";
        drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 14);
        ctx.fill();

        const fallbackInk = captionStyle === "dark" ? "#FFFFFF" : "#0F172A";
        ctx.fillStyle = resolveInkHex(customization.inkColor, fallbackInk);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        lines.forEach((line, idx) => {
          ctx.fillText(line, W / 2, pillY + 10 + lh * (idx + 0.5));
        });
      }
    }
  } else {
    ctx.fillStyle = surface.isDark ? "#273549" : "#FFF5F6";
    ctx.fillRect(innerX, innerY, innerW, innerH);
    ctx.save();
    ctx.setLineDash([12, 8]);
    ctx.strokeStyle = surface.isDark ? "#FDA4AF" : "#E11D48";
    ctx.lineWidth = 3;
    drawRoundedRectPath(ctx, innerX + 6, innerY + 6, innerW - 12, innerH - 12, 14);
    ctx.stroke();
    ctx.restore();

    const fontSize = customization.fontStyle === "script" ? 44 : 34;
    ctx.font = `800 ${fontSize}px ${fontCss}`;
    const previewStr = cleanText || "Ваше фото или тёплая надпись";
    const lines = wrapCanvasLines(ctx, previewStr, innerW * 0.8);
    const lh = fontSize + 12;
    const startY = innerY + innerH / 2 - ((lines.length - 1) * lh) / 2;
    const fallbackInk = surface.isDark ? "#F8FAFC" : "#0F172A";
    ctx.fillStyle = resolveInkHex(customization.inkColor, fallbackInk);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    lines.forEach((line, idx) => {
      ctx.fillText(line, W / 2, startY + idx * lh);
    });
  }

  const framePreset = customization.framePreset ?? "none";
  if (framePreset !== "none") {
    drawCanvasFrameOverlay(ctx, innerX, innerY, innerW, innerH, framePreset);
  }

  ctx.restore();

  // Footer info
  ctx.fillStyle = "#475569";
  ctx.font = "600 16px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(
    "ТРК «Галерея», -1 этаж · ул. Кирова, 1Д · Нальчик",
    52,
    H - 46
  );

  ctx.textAlign = "right";
  ctx.fillText(
    `Шрифт: ${resolveFontOption(customization.fontStyle).label}`,
    W - 52,
    H - 46
  );

  const pngUrl = canvas.toDataURL("image/png");
  const slug = serviceLabel
    .toLowerCase()
    .replace(/[^a-zа-я0-9]+/gi, "-")
    .replace(/^-|-$/g, "");
  triggerDataUrlDownload(pngUrl, `maket-${slug || "pochta-radosti"}.png`);
}

/**
 * Draws a decorative frame border and corner stamp pill onto an active 2D canvas zone.
 */
export function drawCanvasFrameOverlay(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  framePreset: MockupFramePreset
): void {
  if (framePreset === "none") return;
  const opt = resolveFrameOption(framePreset);
  ctx.save();
  if (framePreset === "polaroid") {
    ctx.strokeStyle = "rgba(255, 255, 255, 0.96)";
    ctx.lineWidth = Math.max(8, Math.round(w * 0.03));
    drawRoundedRectPath(ctx, x + 4, y + 4, w - 8, h - 8, 12);
    ctx.stroke();
    ctx.strokeStyle = "rgba(15, 23, 42, 0.16)";
    ctx.lineWidth = 1.5;
    drawRoundedRectPath(ctx, x + 6, y + 6, w - 12, h - 12, 10);
    ctx.stroke();
  } else if (framePreset === "postal-stamp") {
    ctx.strokeStyle = "#E11D48";
    ctx.lineWidth = 4;
    ctx.setLineDash([10, 6]);
    drawRoundedRectPath(ctx, x + 5, y + 5, w - 10, h - 10, 12);
    ctx.stroke();
  } else if (framePreset === "gold-award") {
    ctx.strokeStyle = "#D97706";
    ctx.lineWidth = 4;
    drawRoundedRectPath(ctx, x + 5, y + 5, w - 10, h - 10, 12);
    ctx.stroke();
    ctx.strokeStyle = "#F59E0B";
    ctx.lineWidth = 1.5;
    drawRoundedRectPath(ctx, x + 11, y + 11, w - 22, h - 22, 8);
    ctx.stroke();
  } else if (framePreset === "heart-badge") {
    ctx.strokeStyle = "#EC4899";
    ctx.lineWidth = 4;
    drawRoundedRectPath(ctx, x + 5, y + 5, w - 10, h - 10, 14);
    ctx.stroke();
  }

  if (opt.badgeText) {
    ctx.setLineDash([]);
    const fontSize = Math.max(10, Math.min(14, Math.round(w * 0.024)));
    ctx.font = `800 ${fontSize}px system-ui, sans-serif`;
    const badgeW = Math.min(w - 28, ctx.measureText(opt.badgeText).width + 20);
    const badgeH = fontSize + 10;
    const badgeX = x + w - badgeW - 12;
    const badgeY = y + 12;
    ctx.fillStyle =
      framePreset === "polaroid" ? "rgba(15, 23, 42, 0.85)" : opt.borderHex;
    drawRoundedRectPath(ctx, badgeX, badgeY, badgeW, badgeH, 8);
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(opt.badgeText, badgeX + badgeW / 2, badgeY + badgeH / 2);
  }
  ctx.restore();
}

export interface SavedMockupDraft {
  id: string;
  savedAt: string;
  serviceLabel: string;
  customText: string;
  customization: MockupCustomization;
}

export const MOCKUP_DRAFTS_STORAGE_KEY = "pochta_saved_mockups_v1";

export function readSavedMockupDrafts(): SavedMockupDraft[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(MOCKUP_DRAFTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (d): d is SavedMockupDraft =>
          typeof d === "object" &&
          d !== null &&
          typeof (d as SavedMockupDraft).id === "string" &&
          typeof (d as SavedMockupDraft).customization === "object" &&
          (d as SavedMockupDraft).customization !== null
      )
      .slice(0, 6)
      .map((d) => ({
        ...d,
        customization: {
          ...d.customization,
          photoDataUrl: isSafeImageDataUrl(d.customization.photoDataUrl)
            ? d.customization.photoDataUrl
            : undefined,
          textileSize: resolveTextileSize(d.customization.textileSize),
        },
      }));
  } catch {
    return [];
  }
}

export function saveMockupDraft(
  draft: Omit<SavedMockupDraft, "id" | "savedAt">
): SavedMockupDraft[] {
  if (typeof window === "undefined") return [];
  const existing = readSavedMockupDrafts();
  const nextItem: SavedMockupDraft = {
    id: `draft-${Date.now()}`,
    savedAt: new Date().toISOString(),
    serviceLabel: draft.serviceLabel.trim().slice(0, 60) || "Макет студии",
    customText: draft.customText.trim().slice(0, 180),
    customization: {
      ...draft.customization,
      photoDataUrl: isSafeImageDataUrl(draft.customization.photoDataUrl)
        ? draft.customization.photoDataUrl
        : undefined,
      textileSize: resolveTextileSize(draft.customization.textileSize),
    },
  };
  const updated = [nextItem, ...existing].slice(0, 6);
  try {
    window.localStorage.setItem(MOCKUP_DRAFTS_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Retry without photo data URI if storage quota is tight
    try {
      const liteItem: SavedMockupDraft = {
        ...nextItem,
        customization: { ...nextItem.customization, photoDataUrl: undefined },
      };
      const liteList = [liteItem, ...existing].slice(0, 4);
      window.localStorage.setItem(MOCKUP_DRAFTS_STORAGE_KEY, JSON.stringify(liteList));
      return liteList;
    } catch {
      return existing;
    }
  }
  return updated;
}

export function deleteSavedMockupDraft(id: string): SavedMockupDraft[] {
  if (typeof window === "undefined") return [];
  const next = readSavedMockupDrafts().filter((item) => item.id !== id);
  try {
    window.localStorage.setItem(MOCKUP_DRAFTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage error
  }
  return next;
}

export type GiftCertificateThemeId = "postal" | "birthday" | "kpop" | "warm";

export interface GiftCertificateTheme {
  id: GiftCertificateThemeId;
  label: string;
  tagline: string;
  canvasBg: string;
  cardBg: string;
  accent: string;
  secondary: string;
  textPrimary: string;
  textMuted: string;
  border: string;
  badgeBg: string;
}

export const GIFT_CERTIFICATE_THEMES: GiftCertificateTheme[] = [
  {
    id: "postal",
    label: "Почтовый классик",
    tagline: "Фирменная авиапочта студии",
    canvasBg: "#FAF7F2",
    cardBg: "#FFFFFF",
    accent: "#E11D48",
    secondary: "#0284C7",
    textPrimary: "#0F172A",
    textMuted: "#475569",
    border: "#E7E0D6",
    badgeBg: "#FFF1F2",
  },
  {
    id: "birthday",
    label: "День рождения",
    tagline: "Праздничный тёплый акцент",
    canvasBg: "#FFF7ED",
    cardBg: "#FFFFFF",
    accent: "#EA580C",
    secondary: "#E11D48",
    textPrimary: "#0F172A",
    textMuted: "#7C2D12",
    border: "#FED7AA",
    badgeBg: "#FFEDD5",
  },
  {
    id: "kpop",
    label: "Аниме / K-pop",
    tagline: "Графичный тёмный постер",
    canvasBg: "#0F172A",
    cardBg: "#1E293B",
    accent: "#F43F5E",
    secondary: "#38BDF8",
    textPrimary: "#F8FAFC",
    textMuted: "#CBD5E1",
    border: "#334155",
    badgeBg: "#334155",
  },
  {
    id: "warm",
    label: "С любовью",
    tagline: "Спокойный хвойно-кремовый",
    canvasBg: "#F0FDF4",
    cardBg: "#FFFFFF",
    accent: "#0F766E",
    secondary: "#E11D48",
    textPrimary: "#0F172A",
    textMuted: "#334155",
    border: "#BBF7D0",
    badgeBg: "#CCFBF1",
  },
];

export function resolveGiftCertificateTheme(
  id?: GiftCertificateThemeId
): GiftCertificateTheme {
  return (
    GIFT_CERTIFICATE_THEMES.find((t) => t.id === id) ?? GIFT_CERTIFICATE_THEMES[0]
  );
}

/**
 * Generates and downloads a branded 960x540 gift certificate card PNG in one of 4 studio themes.
 */
export async function downloadGiftCertificatePng(options: {
  amount: number;
  recipientName: string;
  senderNote: string;
  senderName?: string;
  theme?: GiftCertificateThemeId;
  validUntilLabel?: string;
  codePreview?: string;
}): Promise<void> {
  const {
    amount,
    recipientName,
    senderNote,
    senderName = "",
    theme: themeId = "postal",
    validUntilLabel = "Действует 6 месяцев",
    codePreview = "GIFT-NALCHIK",
  } = options;
  const theme = resolveGiftCertificateTheme(themeId);
  const W = 960;
  const H = 540;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Браузер не поддерживает генерацию сертификата.");
  }

  ctx.fillStyle = theme.canvasBg;
  ctx.fillRect(0, 0, W, H);

  // Diagonal theme stripe accents
  const stripeColors = [theme.accent, theme.cardBg, theme.secondary, theme.cardBg];
  for (let x = -40; x < W + 40; x += 48) {
    const color = stripeColors[Math.floor((x + 40) / 48) % stripeColors.length];
    ctx.fillStyle = color;
    ctx.fillRect(x, 0, 24, 14);
    ctx.fillRect(x, H - 14, 24, 14);
  }

  ctx.fillStyle = theme.cardBg;
  drawRoundedRectPath(ctx, 32, 32, W - 64, H - 64, 24);
  ctx.fill();
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Circular stamp badge top-right
  ctx.save();
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(W - 108, 108, 42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(W - 108, 108, 35, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = theme.accent;
  ctx.font = "800 12px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("ПОЧТА", W - 108, 101);
  ctx.fillStyle = theme.textPrimary;
  ctx.font = "700 11px system-ui, sans-serif";
  ctx.fillText("Радости", W - 108, 117);
  ctx.restore();

  ctx.fillStyle = theme.accent;
  ctx.font = "800 18px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("ПОЧТА РАДОСТИ · ПОДАРОЧНЫЙ СЕРТИФИКАТ", 64, 82);

  ctx.fillStyle = theme.textPrimary;
  ctx.font = "800 58px system-ui, sans-serif";
  ctx.fillText(`${amount.toLocaleString("ru-RU")} ₽`, 64, 165);

  ctx.fillStyle = theme.secondary;
  ctx.font = "700 20px system-ui, sans-serif";
  ctx.fillText("На фотопечать, кружки, футболки, боксы и подарки в зале", 64, 218);

  const recipient = recipientName.trim() || "Дорогому получателю";
  ctx.fillStyle = theme.textMuted;
  ctx.font = "600 18px system-ui, sans-serif";
  ctx.fillText(`Кому: ${recipient}`, 64, 282);

  const note = senderNote.trim() || "Тёплый подарок с любовью из Нальчика!";
  ctx.fillStyle = theme.textPrimary;
  ctx.font = "700 25px system-ui, sans-serif";
  const lines = wrapCanvasLines(ctx, `«${note}»`, W - 140);
  lines.slice(0, 2).forEach((line, idx) => {
    ctx.fillText(line, 64, 330 + idx * 34);
  });

  if (senderName.trim()) {
    ctx.fillStyle = theme.accent;
    ctx.font = "700 17px system-ui, sans-serif";
    ctx.fillText(`От кого: ${senderName.trim()}`, 64, 412);
  }

  ctx.fillStyle = theme.textMuted;
  ctx.font = "600 15px system-ui, sans-serif";
  ctx.fillText(
    `${validUntilLabel} · ТРК «Галерея», -1 этаж · ул. Кирова, 1Д · 10:00–21:00`,
    64,
    H - 68
  );

  ctx.textAlign = "right";
  ctx.fillStyle = theme.textPrimary;
  ctx.font = "700 16px monospace";
  ctx.fillText(codePreview, W - 64, H - 68);

  const pngUrl = canvas.toDataURL("image/png");
  triggerDataUrlDownload(pngUrl, `certificate-pochta-${theme.id}-${amount}.png`);
}
