import type {
  CatalogVariant,
  PortfolioCategory,
  ProductCategory,
  ProductItem,
  PromoCode,
  ServiceCategory,
  ServiceItem,
  StoreDatabase,
} from "@/types/cms";

export const PRODUCT_CATEGORIES: Array<{
  id: ProductCategory;
  label: string;
  shortDesc: string;
}> = [
  {
    id: "anime_kpop",
    label: "Аниме и K-pop",
    shortDesc:
      "Фигурки Funko Pop, наборы «Атака Титанов», кошельки Genshin Impact, закатные значки и стикерпаки.",
  },
  {
    id: "blindboxes_toys",
    label: "Боксы и игрушки",
    shortDesc:
      "Коллекционные блайндбоксы Skullpanda, Лабубу, плюшевые мишки-брелоки, Корги и мини-конструкторы.",
  },
  {
    id: "games_antistress",
    label: "Игры и антистресс",
    shortDesc:
      "Настольные игры для компании, антистресс-клавиатуры, слаймы и коллекционные модели авто.",
  },
  {
    id: "packaging_sweets",
    label: "Упаковка и сладости",
    shortDesc:
      "Корейский рамен Buldak, наборы шоколада, открытки, подарочные коробки, пакеты и сезонный декор.",
  },
  {
    id: "stationery",
    label: "Канцелярия",
    shortDesc:
      "Тетради на кольцах, плотные блокноты Notebook, творческие смсбуки и необычные ручки.",
  },
];

export const SERVICE_CATEGORIES: Array<{
  id: ServiceCategory;
  label: string;
  shortDesc: string;
}> = [
  {
    id: "mugs",
    label: "Кружки с фото",
    shortDesc:
      "Классические белые, кружки-хамелеон и деревянные эко-кружки с сублимационной печатью от 30 минут.",
  },
  {
    id: "textile",
    label: "Футболки и текстиль",
    shortDesc:
      "Хлопковые футболки с принтом, подарочные подушки с пайетками и шопперы с нанесением за 1 день.",
  },
  {
    id: "frames_diplomas",
    label: "Дипломы и рамки",
    shortDesc:
      "Металлические дипломы и плакетки формата А5/А4, популярные рамки «Глаза на авто/рабочий стол».",
  },
  {
    id: "souvenirs_puzzles",
    label: "Сувениры и пазлы",
    shortDesc:
      "Фотопазлы А5/А3, брелоки-госномера, металлические жетоны и обложки на документы с фото.",
  },
  {
    id: "photo_print",
    label: "Фотопечать и полиграфия",
    shortDesc:
      "Срочная печать фотографий 10×15 / А4 / Polaroid, визиток и сувенирных масок от 15 минут.",
  },
];

export const PORTFOLIO_CATEGORIES: Array<{
  id: "all" | PortfolioCategory;
  label: string;
}> = [
  { id: "all", label: "Все работы" },
  { id: "mugs", label: "Кружки" },
  { id: "textile", label: "Футболки и текстиль" },
  { id: "frames_diplomas", label: "Дипломы и рамки" },
  { id: "souvenirs", label: "Сувениры" },
  { id: "store", label: "Зал в ТРК «Галерея»" },
];

export const DELIVERY_OPTIONS: string[] = [
  "Самовывоз: ТРК «Галерея», -1 этаж (Нальчик, ул. Кирова, 1Д)",
  "Доставка по Нальчику (курьер / такси по тарифу)",
  "По России через ПВЗ Ozon (по тарифам площадки)",
  "Отправка СДЭК или Почтой России по РФ",
];

/**
 * Formats integer ruble values cleanly in Russian locale spacing (e.g. `1 950 ₽`).
 */
export function formatRub(amount: number): string {
  return `${Math.round(amount).toLocaleString("ru-RU").replace(/\s/g, "\u00A0")}\u00A0₽`;
}

/**
 * Extracts starting numeric price in rubles from display strings like `"1 950 ₽"` or `"от 300–400 ₽"`.
 * Returns `null` when price must be confirmed in-store (e.g. `"уточняйте в зале"`).
 */
export function extractBasePrice(priceDisplay: string): number | null {
  const normalized = priceDisplay.replace(/\u00A0/g, " ").trim();
  const match = normalized.match(/(\d[\d ]*)/);
  if (!match) return null;
  const parsed = Number.parseInt(match[1].replace(/\s+/g, ""), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Indicates whether a price string represents a range/estimate rather than a single fixed unit SKU price.
 */
export function isPriceEstimate(priceDisplay: string): boolean {
  const lower = priceDisplay.toLowerCase();
  return (
    lower.includes("от") ||
    lower.includes("–") ||
    lower.includes("-") ||
    lower.includes("уточня")
  );
}

export function resolveCatalogVariant(
  variants: CatalogVariant[] | undefined,
  variantId?: string | null
): CatalogVariant | undefined {
  if (!Array.isArray(variants) || variants.length === 0) return undefined;
  if (variantId) {
    const matched = variants.find((item) => item.id === variantId);
    if (matched) return matched;
  }
  return variants[0];
}

/**
 * Shared client/server pricing calculation for print studio services including optional
 * SKU variant selection and 10+ wholesale discount.
 */
export function computeServicePricing(
  service: Pick<ServiceItem, "priceOrder" | "priceStock" | "wholesaleEligible" | "variants">,
  variantMode: "order" | "stock",
  quantity: number,
  discountPercent: number,
  selectedVariantId?: string | null
): {
  effectiveVariantMode: "order" | "stock";
  variantId?: string;
  variantLabel: string;
  unitPrice: number;
  baseTotal: number;
  wholesaleApplied: boolean;
  finalTotal: number;
} {
  const matchedVariant = selectedVariantId
    ? resolveCatalogVariant(service.variants, selectedVariantId)
    : undefined;

  const effectiveVariantMode: "order" | "stock" = matchedVariant?.mode
    ? matchedVariant.mode
    : variantMode === "stock" && service.priceStock !== null
      ? "stock"
      : "order";

  const unitPrice = matchedVariant
    ? matchedVariant.price
    : effectiveVariantMode === "stock" && service.priceStock !== null
      ? service.priceStock
      : service.priceOrder;

  const safeQty = Math.max(1, Math.min(500, Math.round(quantity)));
  const baseTotal = Math.max(0, Math.round(unitPrice * safeQty));
  const wholesaleApplied = Boolean(service.wholesaleEligible) && safeQty >= 10;
  const multiplier = wholesaleApplied ? (100 - discountPercent) / 100 : 1;
  const finalTotal = Math.max(0, Math.round(baseTotal * multiplier));

  return {
    effectiveVariantMode,
    variantId: matchedVariant?.id,
    variantLabel: matchedVariant
      ? matchedVariant.label
      : effectiveVariantMode === "stock"
        ? "Из наличия в зале"
        : "На заказ с вашим фото/текстом",
    unitPrice,
    baseTotal,
    wholesaleApplied,
    finalTotal,
  };
}

export function normalizePromoCode(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-ZА-ЯЁ0-9_-]/g, "")
    .slice(0, 24);
}

/**
 * Computes discount and final subtotal for a given promo code candidate.
 */
export function computePromoDiscount(
  subtotal: number,
  promo: PromoCode | null | undefined
): {
  valid: boolean;
  discountAmount: number;
  finalTotal: number;
  reason?: string;
} {
  const safeSubtotal = Math.max(0, Math.round(subtotal));
  if (!promo || !promo.active) {
    return {
      valid: false,
      discountAmount: 0,
      finalTotal: safeSubtotal,
      reason: "Промокод не найден или неактивен.",
    };
  }

  const minTotal = promo.minOrderTotal ?? 0;
  if (safeSubtotal < minTotal) {
    return {
      valid: false,
      discountAmount: 0,
      finalTotal: safeSubtotal,
      reason: `Промокод ${promo.code} действует от суммы заказа ${formatRub(minTotal)}.`,
    };
  }

  let discountAmount = 0;
  if (promo.discountType === "percent") {
    const pct = Math.max(1, Math.min(80, Math.round(promo.value)));
    discountAmount = Math.round(safeSubtotal * (pct / 100));
  } else {
    discountAmount = Math.max(0, Math.round(promo.value));
  }

  discountAmount = Math.min(safeSubtotal, discountAmount);
  return {
    valid: true,
    discountAmount,
    finalTotal: Math.max(0, safeSubtotal - discountAmount),
  };
}

/**
 * Returns true if the service turnaround qualifies for same-day / 1-day production.
 */
export function isSameDayReady(service: Pick<ServiceItem, "turnaround">): boolean {
  const lower = service.turnaround.toLowerCase();
  if (lower.includes("1-2") || lower.includes("2-3") || lower.includes("до 3")) {
    return false;
  }
  return (
    lower.includes("минут") ||
    lower.includes("час") ||
    lower.includes("1 день") ||
    lower.includes("сразу") ||
    lower.includes("налич")
  );
}

export function getProductCategoryLabel(category: ProductCategory): string {
  return (
    PRODUCT_CATEGORIES.find((item) => item.id === category)?.label ?? "Подарки"
  );
}

export function getServiceCategoryLabel(category: ServiceCategory): string {
  return (
    SERVICE_CATEGORIES.find((item) => item.id === category)?.label ??
    "Услуги печати"
  );
}

export function isValidProductCategory(value: string): value is ProductCategory {
  return PRODUCT_CATEGORIES.some((item) => item.id === value);
}

/**
 * Resolves comparable numeric sort key for products.
 */
export function getProductSortPrice(product: ProductItem): number {
  return extractBasePrice(product.priceDisplay) ?? Number.MAX_SAFE_INTEGER;
}

/**
 * Maps current service and product IDs to their authoritative image paths
 * so cached browser carts automatically display updated local storefront photography.
 */
export function buildImageByItemId(
  db: Pick<StoreDatabase, "services" | "products">
): Record<string, string> {
  const map: Record<string, string> = {};
  for (const srv of db.services) {
    map[srv.id] = srv.imageUrl;
  }
  for (const prod of db.products) {
    map[prod.id] = prod.imageUrl;
  }
  return map;
}
