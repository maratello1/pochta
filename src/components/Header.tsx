"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Eye,
  Heart,
  Menu,
  MessageCircle,
  RotateCcw,
  Search,
  ShoppingBag,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { CartDrawer } from "@/components/CartDrawer";
import { useCart } from "@/components/CartProvider";
import { SearchDialog } from "@/components/SearchDialog";
import { resolveStorefrontLayout } from "@/data/initial-data";
import type { ShopSettings } from "@/types/cms";

interface HeaderProps {
  settings: ShopSettings;
}

type A11yFontSize = "normal" | "lg" | "xl";
type A11yColorScheme = "bw" | "wb" | "blue" | "beige" | "brown";
type A11yImagesMode = "color" | "grayscale" | "none";
type A11ySpacing = "normal" | "md" | "lg";
type A11yFontFamily = "sans" | "serif";

interface A11ySettings {
  enabled: boolean;
  fontSize: A11yFontSize;
  scheme: A11yColorScheme;
  images: A11yImagesMode;
  spacing: A11ySpacing;
  font: A11yFontFamily;
}

const A11Y_STORAGE_KEY = "pochta_a11y_gost_v1";
const A11Y_EVENT = "pochta-a11y-change";

const DEFAULT_A11Y: A11ySettings = {
  enabled: false,
  fontSize: "lg",
  scheme: "bw",
  images: "color",
  spacing: "normal",
  font: "sans",
};

const DEFAULT_A11Y_SNAPSHOT = "0|lg|bw|color|normal|sans";

const VALID_FONT_SIZES = new Set<A11yFontSize>(["normal", "lg", "xl"]);
const VALID_SCHEMES = new Set<A11yColorScheme>(["bw", "wb", "blue", "beige", "brown"]);
const VALID_IMAGES = new Set<A11yImagesMode>(["color", "grayscale", "none"]);
const VALID_SPACINGS = new Set<A11ySpacing>(["normal", "md", "lg"]);
const VALID_FONTS = new Set<A11yFontFamily>(["sans", "serif"]);

function parseA11ySnapshot(raw: string | null): A11ySettings {
  if (!raw || raw === "0") {
    return DEFAULT_A11Y;
  }
  if (raw === "1") {
    return { ...DEFAULT_A11Y, enabled: true };
  }

  const [enabledRaw, sizeRaw, schemeRaw, imagesRaw, spacingRaw, fontRaw] =
    raw.split("|");

  return {
    enabled: enabledRaw === "1",
    fontSize: VALID_FONT_SIZES.has(sizeRaw as A11yFontSize)
      ? (sizeRaw as A11yFontSize)
      : DEFAULT_A11Y.fontSize,
    scheme: VALID_SCHEMES.has(schemeRaw as A11yColorScheme)
      ? (schemeRaw as A11yColorScheme)
      : DEFAULT_A11Y.scheme,
    images: VALID_IMAGES.has(imagesRaw as A11yImagesMode)
      ? (imagesRaw as A11yImagesMode)
      : DEFAULT_A11Y.images,
    spacing: VALID_SPACINGS.has(spacingRaw as A11ySpacing)
      ? (spacingRaw as A11ySpacing)
      : DEFAULT_A11Y.spacing,
    font: VALID_FONTS.has(fontRaw as A11yFontFamily)
      ? (fontRaw as A11yFontFamily)
      : DEFAULT_A11Y.font,
  };
}

function serializeA11y(settings: A11ySettings): string {
  return [
    settings.enabled ? "1" : "0",
    settings.fontSize,
    settings.scheme,
    settings.images,
    settings.spacing,
    settings.font,
  ].join("|");
}

function subscribeA11y(callback: () => void): () => void {
  window.addEventListener(A11Y_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(A11Y_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function getClientA11ySnapshot(): string {
  try {
    const raw = window.localStorage.getItem(A11Y_STORAGE_KEY);
    return serializeA11y(parseA11ySnapshot(raw));
  } catch {
    return DEFAULT_A11Y_SNAPSHOT;
  }
}

function getServerA11ySnapshot(): string {
  return DEFAULT_A11Y_SNAPSHOT;
}

const SIZE_OPTIONS: { id: A11yFontSize; label: string; title: string }[] = [
  { id: "normal", label: "A", title: "Обычный размер шрифта" },
  { id: "lg", label: "A+", title: "Средний размер шрифта (108%)" },
  { id: "xl", label: "A++", title: "Крупный размер шрифта (116%)" },
];

const SCHEME_OPTIONS: {
  id: A11yColorScheme;
  label: string;
  bg: string;
  fg: string;
  border: string;
}[] = [
  { id: "bw", label: "Чёрным по белому", bg: "#FFFFFF", fg: "#0F172A", border: "#94A3B8" },
  { id: "wb", label: "Белым по чёрному", bg: "#09090B", fg: "#FAFAFA", border: "#3F3F46" },
  { id: "blue", label: "Тёмно-синим по голубому", bg: "#9DD1FF", fg: "#063462", border: "#063462" },
  { id: "beige", label: "Коричневым по бежевому", bg: "#F7F3D6", fg: "#4D4B43", border: "#A8A29E" },
  { id: "brown", label: "Зелёным по тёмно-коричневому", bg: "#3B2716", fg: "#A9E44D", border: "#A9E44D" },
];

const IMAGE_OPTIONS: { id: A11yImagesMode; label: string; title: string }[] = [
  { id: "color", label: "Вкл", title: "Цветные изображения" },
  { id: "grayscale", label: "Ч/Б", title: "Чёрно-белые изображения" },
  { id: "none", label: "Выкл", title: "Выключить изображения" },
];

const SPACING_OPTIONS: { id: A11ySpacing; label: string }[] = [
  { id: "normal", label: "Обычный" },
  { id: "md", label: "Средний" },
  { id: "lg", label: "Большой" },
];

const FONT_OPTIONS: { id: A11yFontFamily; label: string }[] = [
  { id: "sans", label: "Без засечек" },
  { id: "serif", label: "С засечками" },
];

const NAV_LINKS = [
  { href: "/catalog", label: "Каталог" },
  { href: "/services", label: "Услуги печати" },
  { href: "/box-builder", label: "Собрать бокс" },
  { href: "/portfolio", label: "Работы" },
  { href: "/delivery", label: "Доставка" },
  { href: "/#contacts", label: "Контакты" },
];

const MOBILE_DRAWER_LINKS = [
  { href: "/", label: "Главная витрина" },
  { href: "/catalog", label: "Каталог подарков" },
  { href: "/services", label: "Услуги фотопечати" },
  { href: "/box-builder", label: "Конструктор боксов" },
  { href: "/#calculator", label: "Онлайн-калькулятор" },
  { href: "/portfolio", label: "Примеры работ" },
  { href: "/delivery", label: "Доставка и оплата" },
  { href: "/orders", label: "Личный кабинет и заказы" },
  { href: "/cart", label: "Корзина заказов" },
  { href: "/#contacts", label: "Контакты и адрес" },
];

/**
 * Sticky storefront header with ГОСТ Р 52872-2019 accessibility control panel,
 * dynamic promo bar, ad-marking badge (erid), multi-page nav, live cart counter, and mobile drawer.
 */
export function Header({ settings }: HeaderProps) {
  const pathname = usePathname() || "/";
  const { totalCount, favoritesCount, openDrawer } = useCart();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const resolvedLayout = resolveStorefrontLayout(settings.layout);
  const calculatorVisible =
    resolvedLayout.sections.find((sec) => sec.id === "calculator")?.visible ??
    true;
  const mobileDrawerLinks = MOBILE_DRAWER_LINKS.map((item) =>
    item.href === "/#calculator" && !calculatorVisible
      ? { ...item, href: "/services" }
      : item
  );
  const a11ySnapshot = useSyncExternalStore(
    subscribeA11y,
    getClientA11ySnapshot,
    getServerA11ySnapshot
  );
  const a11y = parseA11ySnapshot(a11ySnapshot);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("a11y-gost", a11y.enabled);

    if (a11y.enabled) {
      root.setAttribute("data-a11y", "true");
      root.setAttribute("data-a11y-size", a11y.fontSize);
      root.setAttribute("data-a11y-scheme", a11y.scheme);
      root.setAttribute("data-a11y-images", a11y.images);
      root.setAttribute("data-a11y-spacing", a11y.spacing);
      root.setAttribute("data-a11y-font", a11y.font);
    } else {
      root.removeAttribute("data-a11y");
      root.removeAttribute("data-a11y-size");
      root.removeAttribute("data-a11y-scheme");
      root.removeAttribute("data-a11y-images");
      root.removeAttribute("data-a11y-spacing");
      root.removeAttribute("data-a11y-font");
    }
  }, [
    a11y.enabled,
    a11y.fontSize,
    a11y.scheme,
    a11y.images,
    a11y.spacing,
    a11y.font,
  ]);

  function updateA11y(next: A11ySettings) {
    try {
      window.localStorage.setItem(A11Y_STORAGE_KEY, serializeA11y(next));
      window.dispatchEvent(new Event(A11Y_EVENT));
    } catch {
      // Ignore storage errors
    }
  }

  function toggleAccessibilityMode() {
    updateA11y({ ...a11y, enabled: !a11y.enabled });
  }

  function resetA11ySettings() {
    updateA11y({ ...DEFAULT_A11Y, enabled: true });
  }

  useEffect(() => {
    const handleGlobalShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleGlobalShortcut);
    return () => window.removeEventListener("keydown", handleGlobalShortcut);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen]);

  return (
    <header className="sticky top-0 z-40 w-full">
      {a11y.enabled && (
        <div
          data-a11y-toolbar="true"
          role="region"
          aria-label="Панель настроек для слабовидящих (ГОСТ Р 52872-2019)"
          className="border-b border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 text-[13px] leading-tight text-[#0F172A] sm:px-6 lg:px-8"
        >
          <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <div className="flex items-center gap-1.5">
                <span className="whitespace-nowrap font-semibold text-[#475569]">
                  Размер:
                </span>
                <div className="inline-flex items-center rounded-lg border border-[#CBD5E1] bg-white p-0.5 shadow-2xs">
                  {SIZE_OPTIONS.map((opt) => {
                    const active = a11y.fontSize === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updateA11y({ ...a11y, fontSize: opt.id })}
                        aria-pressed={active}
                        title={opt.title}
                        aria-label={opt.title}
                        className={`inline-flex min-h-[44px] min-w-[44px] whitespace-nowrap items-center justify-center rounded-md px-2.5 text-[13px] font-bold transition-colors ${
                          active
                            ? "bg-[#0F172A] text-white"
                            : "text-[#334155] hover:bg-[#F1F5F9]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="whitespace-nowrap font-semibold text-[#475569]">
                  Цвет:
                </span>
                <div className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white p-0.5 shadow-2xs">
                  {SCHEME_OPTIONS.map((item) => {
                    const active = a11y.scheme === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-a11y-swatch="true"
                        onClick={() => updateA11y({ ...a11y, scheme: item.id })}
                        aria-pressed={active}
                        title={item.label}
                        aria-label={`Цветовая схема: ${item.label}`}
                        style={{
                          backgroundColor: item.bg,
                          color: item.fg,
                          borderColor: item.border,
                        }}
                        className={`inline-flex min-h-[44px] min-w-[44px] whitespace-nowrap items-center justify-center rounded-md border px-2 text-[14px] font-extrabold transition-colors ${
                          active ? "ring-2 ring-[#0F172A] ring-offset-1" : "opacity-90 hover:opacity-100"
                        }`}
                      >
                        Ц
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="whitespace-nowrap font-semibold text-[#475569]">
                  Картинки:
                </span>
                <div className="inline-flex items-center rounded-lg border border-[#CBD5E1] bg-white p-0.5 shadow-2xs">
                  {IMAGE_OPTIONS.map((opt) => {
                    const active = a11y.images === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updateA11y({ ...a11y, images: opt.id })}
                        aria-pressed={active}
                        title={opt.title}
                        className={`inline-flex min-h-[44px] min-w-[44px] whitespace-nowrap items-center justify-center rounded-md px-2.5 text-[13px] font-semibold transition-colors ${
                          active
                            ? "bg-[#0F172A] text-white"
                            : "text-[#334155] hover:bg-[#F1F5F9]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="whitespace-nowrap font-semibold text-[#475569]">
                  Интервал:
                </span>
                <div className="inline-flex items-center rounded-lg border border-[#CBD5E1] bg-white p-0.5 shadow-2xs">
                  {SPACING_OPTIONS.map((opt) => {
                    const active = a11y.spacing === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updateA11y({ ...a11y, spacing: opt.id })}
                        aria-pressed={active}
                        className={`inline-flex min-h-[44px] whitespace-nowrap items-center justify-center rounded-md px-2.5 text-[13px] font-semibold transition-colors ${
                          active
                            ? "bg-[#0F172A] text-white"
                            : "text-[#334155] hover:bg-[#F1F5F9]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="whitespace-nowrap font-semibold text-[#475569]">
                  Шрифт:
                </span>
                <div className="inline-flex items-center rounded-lg border border-[#CBD5E1] bg-white p-0.5 shadow-2xs">
                  {FONT_OPTIONS.map((opt) => {
                    const active = a11y.font === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updateA11y({ ...a11y, font: opt.id })}
                        aria-pressed={active}
                        className={`inline-flex min-h-[44px] whitespace-nowrap items-center justify-center rounded-md px-2.5 text-[13px] font-semibold transition-colors ${
                          active
                            ? "bg-[#0F172A] text-white"
                            : "text-[#334155] hover:bg-[#F1F5F9]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={resetA11ySettings}
                className="inline-flex min-h-[44px] whitespace-nowrap items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 text-[13px] font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9]"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                <span>Сбросить</span>
              </button>
              <button
                type="button"
                onClick={() => updateA11y({ ...a11y, enabled: false })}
                className="inline-flex min-h-[44px] whitespace-nowrap items-center justify-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 text-[13px] font-bold text-white transition-colors hover:bg-[#1E293B]"
              >
                <Eye className="h-3.5 w-3.5 shrink-0" />
                <span>Обычная версия</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {settings.promoActive && settings.promoBannerText.trim().length > 0 && (
        <div className="bg-[#0F172A] px-3 py-2 text-center text-xs sm:text-sm font-medium text-white">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FF6A00] px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-white">
              <Sparkles className="h-3 w-3" />
              Акция
            </span>
            <span className="whitespace-normal leading-snug text-slate-100">
              {settings.promoBannerText}
            </span>
            {settings.promoAdErid && settings.promoAdErid.trim().length > 0 && (
              <span className="rounded-md border border-slate-600 bg-slate-800 px-2 py-0.5 font-mono-num text-xs font-semibold text-slate-200">
                Реклама · erid: {settings.promoAdErid.trim()}
              </span>
            )}
          </div>
        </div>
      )}

      <div className="border-b border-[#E7E0D6] bg-[#FAF7F2]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-5 lg:px-6">
          <Link
            href="/"
            className="group inline-flex min-h-[44px] shrink-0 items-center rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E11D48]"
            aria-label="Почта Радости — на главную"
          >
            <BrandLogo variant="stamp" size="sm" />
          </Link>

          <nav
            className="hidden xl:flex shrink-0 items-center gap-0.5 min-[1360px]:gap-1"
            aria-label="Основная навигация"
          >
            {NAV_LINKS.map((item) => {
              const isHash = item.href.includes("#");
              const isActive =
                !isHash &&
                (pathname === item.href ||
                  pathname.startsWith(`${item.href}/`) ||
                  (item.href === "/catalog" && pathname.startsWith("/product/")));

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex min-h-[44px] whitespace-nowrap items-center rounded-xl px-2 min-[1360px]:px-2.5 py-2 text-[13px] min-[1360px]:text-sm font-semibold transition-colors ${
                    isActive
                      ? "bg-white text-[#E11D48] shadow-2xs ring-1 ring-[#E7E0D6]"
                      : "text-[#0F172A] hover:bg-white hover:text-[#E11D48]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Поиск по каталогу и услугам"
              title="Поиск по каталогу (Ctrl+K)"
              className="inline-flex h-11 w-11 min-[1536px]:w-auto shrink-0 whitespace-nowrap items-center justify-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-white min-[1536px]:px-3 py-2 text-xs font-bold text-[#0F172A] transition-colors hover:border-[#E11D48] hover:text-[#E11D48]"
            >
              <Search className="h-4 w-4 shrink-0" />
              <span className="hidden min-[1536px]:inline">Поиск</span>
            </button>

            <button
              type="button"
              onClick={toggleAccessibilityMode}
              aria-pressed={a11y.enabled}
              aria-label={
                a11y.enabled
                  ? "Выключить версию для слабовидящих"
                  : "Включить версию для слабовидящих (ГОСТ Р 52872-2019)"
              }
              title="Версия для слабовидящих (ГОСТ Р 52872-2019)"
              className={`relative hidden min-[430px]:inline-flex h-11 w-11 lg:w-auto shrink-0 whitespace-nowrap items-center justify-center gap-1.5 rounded-xl border lg:px-2.5 min-[1536px]:px-3 py-2 text-xs font-bold transition-colors ${
                a11y.enabled
                  ? "border-[#0F172A] bg-[#0F172A] text-white"
                  : "border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#0F172A]"
              }`}
            >
              <Eye className="h-4 w-4 shrink-0" />
              <span className="hidden lg:inline min-[1536px]:hidden">А++</span>
              <span className="hidden min-[1536px]:inline">
                {a11y.enabled ? "Обычная" : "Слабовидящим"}
              </span>
            </button>

            <Link
              href="/orders"
              aria-label="Личный кабинет и статус заказа"
              title="Личный кабинет и статус заказа"
              className={`hidden md:inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                pathname === "/orders"
                  ? "border-[#0F172A] bg-[#0F172A] text-white"
                  : "border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#E11D48] hover:text-[#E11D48]"
              }`}
            >
              <User className="h-4 w-4 shrink-0" />
            </Link>

            <button
              type="button"
              onClick={() => openDrawer("favorites")}
              aria-label={`Избранное (${favoritesCount})`}
              title="Сохранённые подарки и услуги"
              className="relative hidden md:inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E7E0D6] bg-white text-[#0F172A] transition-colors hover:border-[#E11D48] hover:text-[#E11D48]"
            >
              <Heart className={`h-4 w-4 shrink-0 ${favoritesCount > 0 ? "fill-[#E11D48] text-[#E11D48]" : ""}`} />
              {favoritesCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#0F172A] px-1 font-mono-num text-[11px] font-extrabold text-white shadow-xs">
                  {favoritesCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => openDrawer("cart")}
              aria-label={`Корзина заказов (${totalCount} шт.)`}
              className={`relative inline-flex h-11 w-11 sm:w-auto shrink-0 whitespace-nowrap items-center justify-center gap-1.5 rounded-xl border sm:px-3.5 py-2 text-xs sm:text-sm font-bold shadow-xs transition-colors ${
                pathname === "/cart" || pathname === "/checkout" || totalCount > 0
                  ? "border-[#E11D48] bg-[#E11D48] text-white hover:bg-[#BE123C]"
                  : "border-[#0F172A] bg-[#0F172A] text-white hover:border-[#E11D48] hover:bg-[#E11D48]"
              }`}
            >
              <ShoppingBag className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Корзина</span>
              {totalCount > 0 && (
                <span
                  key={totalCount}
                  className="badge-pop absolute -top-1.5 -right-1.5 sm:static inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-white px-1.5 font-mono-num text-[11px] font-extrabold text-[#E11D48] shadow-xs sm:shadow-none"
                >
                  {totalCount}
                </span>
              )}
            </button>

            <a
              href={settings.telegramManagerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex min-h-[44px] shrink-0 whitespace-nowrap items-center gap-2 rounded-xl bg-[#E11D48] px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-sm transition-[background-color,transform] duration-150 hover:bg-[#BE123C] active:scale-[0.98]"
            >
              <MessageCircle className="h-4 w-4 shrink-0" />
              <span>Написать</span>
            </a>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              className="inline-flex xl:hidden min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-white text-[#0F172A] transition-colors hover:border-[#E11D48]"
              aria-label={mobileOpen ? "Закрыть меню" : "Открыть меню"}
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </button>
          </div>
        </div>
      </div>

      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Мобильное меню сайта"
          className="fixed inset-0 z-50 xl:hidden"
        >
          <div
            className="fixed inset-0 bg-[#0F172A]/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 mx-3 mt-3 max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between border-b border-[#E7E0D6] pb-3">
              <BrandLogo variant="balloon" size="sm" />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-white text-[#0F172A]"
                aria-label="Свернуть панель меню"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex flex-col gap-1.5" aria-label="Мобильная навигация">
              {mobileDrawerLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[44px] items-center justify-between rounded-xl bg-white px-4 py-2.5 text-base font-semibold text-[#0F172A] border border-[#E7E0D6]/70"
                >
                  <span>
                    {item.label}
                    {item.href === "/cart" && totalCount > 0
                      ? ` (${totalCount})`
                      : ""}
                  </span>
                  <span className="text-[#E11D48]" aria-hidden="true">
                    →
                  </span>
                </Link>
              ))}
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  openDrawer("favorites");
                }}
                className="flex min-h-[44px] items-center justify-between rounded-xl bg-white px-4 py-2.5 text-base font-semibold text-[#0F172A] border border-[#E7E0D6]/70"
              >
                <span className="inline-flex items-center gap-2">
                  <Heart className="h-4 w-4 text-[#E11D48]" />
                  <span>Избранное ({favoritesCount})</span>
                </span>
                <span className="text-[#E11D48]" aria-hidden="true">
                  →
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  toggleAccessibilityMode();
                  setMobileOpen(false);
                }}
                aria-pressed={a11y.enabled}
                className={`mt-1 flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold ${
                  a11y.enabled
                    ? "border-[#0F172A] bg-[#0F172A] text-white"
                    : "border-[#E7E0D6] bg-white text-[#0F172A]"
                }`}
              >
                <Eye className="h-4 w-4 shrink-0" />
                <span>
                  {a11y.enabled
                    ? "Обычная версия сайта"
                    : "Версия для слабовидящих (ГОСТ)"}
                </span>
              </button>
              <a
                href={settings.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#E11D48] px-4 py-2.5 text-base font-bold text-white"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Написать в WhatsApp</span>
              </a>
            </nav>
          </div>
        </div>
      )}

      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
      <CartDrawer settings={settings} />
    </header>
  );
}
