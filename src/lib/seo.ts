import type { Metadata } from "next";
import { IS_STATIC_EXPORT, withBasePath } from "@/lib/asset-path";
import {
  extractBasePrice,
  getProductCategoryLabel,
  getServiceCategoryLabel,
} from "@/lib/catalog";
import type {
  ItemRatingStats,
  ProductItem,
  ServiceItem,
  ShopSettings,
  SocialChannel,
} from "@/types/cms";

export const DEFAULT_SITE_NAME = "Почта Радости";
export const DEFAULT_SITE_TITLE =
  "Почта Радости: студия печати и магазин подарков в Нальчике | ТРК Галерея";
export const DEFAULT_SITE_DESCRIPTION =
  "Студия фотопечати на кружках, футболках, подушках, пазлах и дипломах на металле в Нальчике (ул. Кирова, 1Д, ТРК «Галерея», цокольный этаж). Аниме-магазин, K-pop мерч, блайндбоксы, подарки и доставка через ПВЗ Ozon.";
export const DEFAULT_OG_IMAGE_PATH = "/images/srv-mug-classic.jpg";

export const STORE_GEO = {
  latitude: 43.476252,
  longitude: 43.573268,
} as const;

export const STORE_SAME_AS: readonly string[] = [
  "https://t.me/pochtaradosti",
  "https://t.me/pochtaradosti_uslugi",
  "https://www.tiktok.com/@pochtaradosti",
  "https://www.youtube.com/@pochtaradosti",
  "https://vk.ru/pochtaradosti",
  "https://www.instagram.com/pochta_radosti/",
];

const DEFAULT_STATIC_SITE_URL = "https://maratello1.github.io/pochta";
const FALLBACK_LOCAL_ORIGIN = "http://localhost:3000";

function isSafeHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function normalizeBasePath(): string {
  const raw = (process.env.NEXT_PUBLIC_BASE_PATH || "").trim();
  if (!raw || raw === "/") return "";
  const withLeading = raw.startsWith("/") ? raw : `/${raw}`;
  return withLeading.replace(/\/+$/, "");
}

function resolveRawSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit && isSafeHttpUrl(explicit)) {
    return explicit.replace(/\/+$/, "");
  }
  const railway = process.env.RAILWAY_PUBLIC_DOMAIN?.trim();
  if (railway) {
    const candidate = railway.startsWith("http") ? railway : `https://${railway}`;
    if (isSafeHttpUrl(candidate)) {
      return candidate.replace(/\/+$/, "");
    }
  }
  if (
    IS_STATIC_EXPORT ||
    process.env.GITHUB_PAGES === "1" ||
    process.env.NODE_ENV === "production"
  ) {
    return DEFAULT_STATIC_SITE_URL;
  }
  return FALLBACK_LOCAL_ORIGIN;
}

function isLocalFallback(): boolean {
  return resolveRawSiteUrl() === FALLBACK_LOCAL_ORIGIN;
}

/**
 * Returns the deployment origin (scheme + host + optional port) without path or trailing slash.
 */
export function getSiteOrigin(): string {
  try {
    return new URL(resolveRawSiteUrl()).origin;
  } catch {
    return isLocalFallback() ? FALLBACK_LOCAL_ORIGIN : new URL(DEFAULT_STATIC_SITE_URL).origin;
  }
}

/**
 * Returns the canonical public base URL including NEXT_PUBLIC_BASE_PATH when applicable,
 * with no trailing slash (e.g. `https://maratello1.github.io/pochta` or `https://pochtaradosti.ru`).
 */
export function getSiteUrl(): string {
  const raw = resolveRawSiteUrl();
  const basePath = normalizeBasePath();
  if (!basePath) return raw;

  try {
    const parsed = new URL(raw);
    const currentPath = parsed.pathname.replace(/\/+$/, "");
    if (!currentPath || currentPath === "/") {
      return `${parsed.origin}${basePath}`;
    }
    if (currentPath === basePath || currentPath.startsWith(`${basePath}/`)) {
      return `${parsed.origin}${currentPath}`;
    }
    return `${parsed.origin}${currentPath}`;
  } catch {
    return raw;
  }
}

/**
 * Builds an absolute canonical URL respecting NEXT_PUBLIC_SITE_URL, NEXT_PUBLIC_BASE_PATH,
 * and static export trailingSlash semantics.
 */
export function canonicalUrl(pathname: string): string {
  const siteUrl = getSiteUrl();
  const basePath = normalizeBasePath();
  const raw = (pathname || "/").trim();

  if (isSafeHttpUrl(raw)) {
    return raw;
  }

  let normalized = raw.startsWith("/") ? raw : `/${raw}`;
  // Strip duplicated basePath if caller already passed a basePath-prefixed path.
  if (basePath && (normalized === basePath || normalized.startsWith(`${basePath}/`))) {
    normalized = normalized.slice(basePath.length) || "/";
  }

  if (normalized === "/") {
    return `${siteUrl}/`;
  }

  const trimmed = normalized.replace(/\/+$/, "");
  // Keep file paths (e.g. /sitemap.xml, /robots.txt) without trailing slash.
  const isFilePath = /\.[a-z0-9]{2,5}$/i.test(trimmed);
  if (IS_STATIC_EXPORT && !isFilePath) {
    return `${siteUrl}${trimmed}/`;
  }
  return `${siteUrl}${trimmed}`;
}

/**
 * Resolves a media path to an OpenGraph-safe URL using `withBasePath` for local assets.
 * Rejects `data:`, `blob:`, and unsafe schemes so crawlers never receive unusable image URLs.
 */
export function resolveOgImageUrl(src?: string | null): string | undefined {
  if (!src) return undefined;
  const trimmed = src.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith("data:") || trimmed.startsWith("blob:")) return undefined;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return withBasePath(trimmed);
  }
  if (isSafeHttpUrl(trimmed)) {
    return trimmed;
  }
  return undefined;
}

/**
 * Resolves an image/asset path to a full absolute URL for JSON-LD structured data.
 */
export function resolveSeoAssetUrl(src?: string | null): string | undefined {
  const resolved = resolveOgImageUrl(src);
  if (!resolved) return undefined;
  if (isSafeHttpUrl(resolved)) {
    return resolved;
  }
  return `${getSiteOrigin()}${resolved}`;
}

/**
 * Safely serializes structured data for embedding inside `<script type="application/ld+json">`.
 * Escapes `<`, `>`, `&`, U+2028, and U+2029 to prevent script-tag breakout and parser XSS.
 */
export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export interface PageMetadataOptions {
  title: string;
  description: string;
  path: string;
  image?: string | null;
  imageAlt?: string;
  type?: "website" | "article";
  noIndex?: boolean;
  keywords?: string[];
}

/**
 * Builds consistent Next.js Metadata with Russian locale, canonical URL, OpenGraph,
 * Twitter summary_large_image cards, and optional `noindex, nofollow` robots directives.
 */
export function buildPageMetadata(options: PageMetadataOptions): Metadata {
  const url = canonicalUrl(options.path);
  const ogImage = resolveOgImageUrl(options.image ?? DEFAULT_OG_IMAGE_PATH);
  const alt = options.imageAlt || options.title;

  return {
    title: options.title,
    description: options.description,
    ...(options.keywords && options.keywords.length > 0
      ? { keywords: options.keywords }
      : {}),
    alternates: {
      canonical: url,
    },
    ...(options.noIndex
      ? {
          robots: {
            index: false,
            follow: false,
          },
        }
      : {}),
    openGraph: {
      title: options.title,
      description: options.description,
      url,
      siteName: DEFAULT_SITE_NAME,
      locale: "ru_RU",
      type: options.type ?? "website",
      ...(ogImage
        ? {
            images: [
              {
                url: ogImage,
                alt,
              },
            ],
          }
        : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: options.title,
      description: options.description,
      ...(ogImage ? { images: [ogImage] } : {}),
    },
  };
}

export interface JsonLdAggregateRating {
  "@type": "AggregateRating";
  ratingValue: number;
  reviewCount: number;
  bestRating: number;
  worstRating: number;
}

export interface JsonLdOffer {
  "@type": "Offer";
  name?: string;
  priceCurrency: "RUB";
  price: number;
  availability?: "https://schema.org/InStock" | "https://schema.org/OutOfStock";
  url: string;
  priceSpecification?: {
    "@type": "PriceSpecification";
    priceCurrency: "RUB";
    price: number;
  };
  seller?: {
    "@type": "Organization";
    name: string;
  };
}

export interface JsonLdAggregateOffer {
  "@type": "AggregateOffer";
  priceCurrency: "RUB";
  lowPrice: number;
  highPrice: number;
  offerCount: number;
  availability?: "https://schema.org/InStock" | "https://schema.org/OutOfStock";
  url?: string;
  offers?: JsonLdOffer[];
}

export interface JsonLdLocalBusiness {
  "@context"?: "https://schema.org";
  "@type": "LocalBusiness";
  "@id": string;
  name: string;
  description: string;
  url: string;
  image?: string;
  telephone: string;
  email: string;
  priceRange: string;
  address: {
    "@type": "PostalAddress";
    streetAddress: string;
    addressLocality: string;
    addressRegion: string;
    postalCode: string;
    addressCountry: string;
  };
  geo: {
    "@type": "GeoCoordinates";
    latitude: number;
    longitude: number;
  };
  openingHoursSpecification: Array<{
    "@type": "OpeningHoursSpecification";
    dayOfWeek: string[];
    opens: string;
    closes: string;
  }>;
  sameAs: string[];
}

export interface JsonLdWebSite {
  "@context"?: "https://schema.org";
  "@type": "WebSite";
  "@id": string;
  name: string;
  url: string;
  inLanguage: "ru-RU";
  publisher: {
    "@id": string;
  };
  potentialAction: {
    "@type": "SearchAction";
    target: {
      "@type": "EntryPoint";
      urlTemplate: string;
    };
    "query-input": string;
  };
}

export interface JsonLdProduct {
  "@context"?: "https://schema.org";
  "@type": "Product";
  name: string;
  description: string;
  category: string;
  image?: string[];
  sku: string;
  brand: {
    "@type": "Brand";
    name: string;
  };
  aggregateRating?: JsonLdAggregateRating;
  offers?: JsonLdOffer | JsonLdAggregateOffer;
}

export interface JsonLdService {
  "@context"?: "https://schema.org";
  "@type": "Service";
  name: string;
  description: string;
  serviceType: string;
  image?: string[];
  areaServed: string;
  provider: {
    "@type": "LocalBusiness";
    name: string;
    url: string;
    telephone: string;
    address: string;
  };
  aggregateRating?: JsonLdAggregateRating;
  offers: JsonLdOffer | JsonLdAggregateOffer;
}

export interface BreadcrumbEntry {
  name: string;
  path: string;
}

export interface JsonLdBreadcrumbList {
  "@context"?: "https://schema.org";
  "@type": "BreadcrumbList";
  itemListElement: Array<{
    "@type": "ListItem";
    position: number;
    name: string;
    item: string;
  }>;
}

export interface FaqEntry {
  question: string;
  answer: string;
}

export interface JsonLdFaqPage {
  "@context"?: "https://schema.org";
  "@type": "FAQPage";
  mainEntity: Array<{
    "@type": "Question";
    name: string;
    acceptedAnswer: {
      "@type": "Answer";
      text: string;
    };
  }>;
}

function buildAggregateRating(
  ratingStats?: ItemRatingStats | null
): JsonLdAggregateRating | undefined {
  if (!ratingStats || ratingStats.count <= 0 || !Number.isFinite(ratingStats.average)) {
    return undefined;
  }
  return {
    "@type": "AggregateRating",
    ratingValue: Number(ratingStats.average.toFixed(1)),
    reviewCount: Math.round(ratingStats.count),
    bestRating: 5,
    worstRating: 1,
  };
}

function formatTelephone(settings?: Pick<ShopSettings, "phoneRaw" | "phoneDisplay">): string {
  const digits = (settings?.phoneRaw || "").replace(/\D/g, "");
  if (digits.length >= 10) {
    return `+${digits}`;
  }
  return settings?.phoneDisplay || "+7-928-724-09-35";
}

function collectSameAs(socials?: SocialChannel[]): string[] {
  const unique = new Set<string>(STORE_SAME_AS);
  if (Array.isArray(socials)) {
    for (const item of socials) {
      if (item?.url && isSafeHttpUrl(item.url)) {
        unique.add(item.url);
      }
    }
  }
  return Array.from(unique);
}

/**
 * Builds schema.org LocalBusiness JSON-LD with geo coordinates, daily opening hours,
 * postal address, and validated sameAs social profiles.
 */
export function buildLocalBusinessJsonLd(
  settings?: Partial<ShopSettings>,
  socials?: SocialChannel[],
  includeContext = false
): JsonLdLocalBusiness {
  const siteUrl = canonicalUrl("/");
  const image = resolveSeoAssetUrl(DEFAULT_OG_IMAGE_PATH);

  return {
    ...(includeContext ? { "@context": "https://schema.org" as const } : {}),
    "@type": "LocalBusiness",
    "@id": `${siteUrl}#localbusiness`,
    name: settings?.shopName || DEFAULT_SITE_NAME,
    description:
      settings?.tagline ||
      "Магазин подарков, аниме-атрибутики и студия печати на кружках, футболках, подушках, пазлах и сувенирах в Нальчике.",
    url: siteUrl,
    ...(image ? { image } : {}),
    telephone: formatTelephone({
      phoneRaw: settings?.phoneRaw || "79287240935",
      phoneDisplay: settings?.phoneDisplay || "+7 (928) 724-09-35",
    }),
    email: settings?.email || "pochta.radosti@mail.ru",
    priceRange: "₽₽",
    address: {
      "@type": "PostalAddress",
      streetAddress: "ул. Кирова, 1Д, ТРК «Галерея», цокольный этаж (-1)",
      addressLocality: "Нальчик",
      addressRegion: "Кабардино-Балкарская Республика",
      postalCode: settings?.postalCode || "360003",
      addressCountry: "RU",
    },
    geo: {
      "@type": "GeoCoordinates",
      latitude: STORE_GEO.latitude,
      longitude: STORE_GEO.longitude,
    },
    openingHoursSpecification: [
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: [
          "Monday",
          "Tuesday",
          "Wednesday",
          "Thursday",
          "Friday",
          "Saturday",
          "Sunday",
        ],
        opens: "10:00",
        closes: "21:00",
      },
    ],
    sameAs: collectSameAs(socials),
  };
}

/**
 * Builds schema.org WebSite JSON-LD with SearchAction pointing to `/catalog/?q={search_term_string}`.
 */
export function buildWebSiteJsonLd(
  settings?: Partial<ShopSettings>,
  includeContext = false
): JsonLdWebSite {
  const siteUrl = canonicalUrl("/");
  const catalogBase = `${getSiteUrl()}/catalog/`;

  return {
    ...(includeContext ? { "@context": "https://schema.org" as const } : {}),
    "@type": "WebSite",
    "@id": `${siteUrl}#website`,
    name: settings?.shopName || DEFAULT_SITE_NAME,
    url: siteUrl,
    inLanguage: "ru-RU",
    publisher: {
      "@id": `${siteUrl}#localbusiness`,
    },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${catalogBase}?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

/**
 * Builds schema.org Product JSON-LD with RUB Offer / AggregateOffer, availability,
 * and AggregateRating when published reviews exist.
 */
export function buildProductJsonLd(params: {
  product: ProductItem;
  settings: ShopSettings;
  ratingStats?: ItemRatingStats | null;
  includeContext?: boolean;
}): JsonLdProduct {
  const { product, settings, ratingStats, includeContext = false } = params;
  const pageUrl = canonicalUrl(`/product/${product.id}`);
  const imageUrl = resolveSeoAssetUrl(product.imageUrl);
  const availability = product.inStock
    ? ("https://schema.org/InStock" as const)
    : ("https://schema.org/OutOfStock" as const);
  const numericPrice = extractBasePrice(product.priceDisplay);
  const aggregateRating = buildAggregateRating(ratingStats);

  let offers: JsonLdOffer | JsonLdAggregateOffer | undefined;
  if (product.variants && product.variants.length > 0) {
    const prices = product.variants.map((v) => v.price);
    offers = {
      "@type": "AggregateOffer",
      priceCurrency: "RUB",
      lowPrice: Math.min(...prices),
      highPrice: Math.max(...prices),
      offerCount: product.variants.length,
      availability,
      url: pageUrl,
      offers: product.variants.map((variant) => ({
        "@type": "Offer",
        name: variant.label,
        priceCurrency: "RUB",
        price: variant.price,
        availability,
        url: pageUrl,
        seller: {
          "@type": "Organization",
          name: settings.shopName,
        },
      })),
    };
  } else if (numericPrice !== null) {
    offers = {
      "@type": "Offer",
      priceCurrency: "RUB",
      price: numericPrice,
      availability,
      url: pageUrl,
      seller: {
        "@type": "Organization",
        name: settings.shopName,
      },
    };
  }

  return {
    ...(includeContext ? { "@context": "https://schema.org" as const } : {}),
    "@type": "Product",
    name: product.title,
    description: product.description,
    category: getProductCategoryLabel(product.category),
    ...(imageUrl ? { image: [imageUrl] } : {}),
    sku: product.id,
    brand: {
      "@type": "Brand",
      name: settings.shopName,
    },
    ...(aggregateRating ? { aggregateRating } : {}),
    ...(offers ? { offers } : {}),
  };
}

/**
 * Builds schema.org Service JSON-LD with Offer/PriceSpecification, LocalBusiness provider,
 * and AggregateRating when published reviews exist.
 */
export function buildServiceJsonLd(params: {
  service: ServiceItem;
  settings: ShopSettings;
  ratingStats?: ItemRatingStats | null;
  includeContext?: boolean;
}): JsonLdService {
  const { service, settings, ratingStats, includeContext = false } = params;
  const pageUrl = canonicalUrl(`/services/${service.id}`);
  const imageUrl = resolveSeoAssetUrl(service.imageUrl);
  const fallbackPrice = extractBasePrice(service.priceDisplay) ?? service.priceOrder;
  const aggregateRating = buildAggregateRating(ratingStats);

  const offers: JsonLdOffer | JsonLdAggregateOffer =
    service.variants && service.variants.length > 0
      ? {
          "@type": "AggregateOffer",
          priceCurrency: "RUB",
          lowPrice: Math.min(...service.variants.map((v) => v.price)),
          highPrice: Math.max(...service.variants.map((v) => v.price)),
          offerCount: service.variants.length,
          url: pageUrl,
          offers: service.variants.map((variant) => ({
            "@type": "Offer",
            name: variant.label,
            priceCurrency: "RUB",
            price: variant.price,
            url: pageUrl,
            priceSpecification: {
              "@type": "PriceSpecification",
              priceCurrency: "RUB",
              price: variant.price,
            },
          })),
        }
      : {
          "@type": "Offer",
          priceCurrency: "RUB",
          price: fallbackPrice,
          url: pageUrl,
          priceSpecification: {
            "@type": "PriceSpecification",
            priceCurrency: "RUB",
            price: fallbackPrice,
          },
        };

  return {
    ...(includeContext ? { "@context": "https://schema.org" as const } : {}),
    "@type": "Service",
    name: service.title,
    description: service.description,
    serviceType: getServiceCategoryLabel(service.category),
    ...(imageUrl ? { image: [imageUrl] } : {}),
    areaServed: "Нальчик, Кабардино-Балкарская Республика",
    provider: {
      "@type": "LocalBusiness",
      name: settings.shopName,
      url: canonicalUrl("/"),
      telephone: formatTelephone(settings),
      address: settings.address,
    },
    ...(aggregateRating ? { aggregateRating } : {}),
    offers,
  };
}

/**
 * Builds schema.org BreadcrumbList JSON-LD with canonical absolute URLs.
 */
export function buildBreadcrumbListJsonLd(
  items: BreadcrumbEntry[],
  includeContext = false
): JsonLdBreadcrumbList {
  return {
    ...(includeContext ? { "@context": "https://schema.org" as const } : {}),
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: canonicalUrl(item.path),
    })),
  };
}

/**
 * Builds schema.org FAQPage JSON-LD.
 */
export function buildFaqPageJsonLd(
  items: FaqEntry[],
  includeContext = false
): JsonLdFaqPage {
  return {
    ...(includeContext ? { "@context": "https://schema.org" as const } : {}),
    "@type": "FAQPage",
    mainEntity: items.map((entry) => ({
      "@type": "Question",
      name: entry.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: entry.answer,
      },
    })),
  };
}
