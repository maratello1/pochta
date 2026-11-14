---
version: "1.0"
name: "Почта Радости — Red Postal Stamp & Tactile Gift Studio"
description: "Design system for Почта Радости (Nalchik gift shop, anime/k-pop retail, and fast custom print studio). Balances tactile craft-paper warmth with bold postal-red stamp identity and high-legibility Russian ecommerce cards."
colors:
  primary: "#E11D48"
  primary-hover: "#BE123C"
  brand-amber: "#FF6A00"
  secondary: "#0F172A"
  surface: "#FAF7F2"
  surface-card: "#FFFFFF"
  surface-muted: "#F1ECE3"
  on-surface: "#0F172A"
  on-dark: "#FFFFFF"
  muted: "#475569"
  border: "#E2E8F0"
  success: "#15803D"
  warning: "#B45309"
  danger: "#B91C1C"
typography:
  headline-display:
    fontFamily: "Unbounded"
    fontSize: "44px"
    fontWeight: 800
    lineHeight: 1.08
    letterSpacing: "-0.02em"
  headline-lg:
    fontFamily: "Unbounded"
    fontSize: "32px"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.015em"
  headline-md:
    fontFamily: "Unbounded"
    fontSize: "22px"
    fontWeight: 700
    lineHeight: 1.25
  brand-script:
    fontFamily: "Marck Script"
    fontSize: "28px"
    fontWeight: 400
    lineHeight: 1.1
  body-lg:
    fontFamily: "Golos Text"
    fontSize: "18px"
    fontWeight: 400
    lineHeight: 1.55
  body-md:
    fontFamily: "Golos Text"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.55
  body-sm:
    fontFamily: "Golos Text"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: 1.45
  mono-price:
    fontFamily: "JetBrains Mono"
    fontSize: "20px"
    fontWeight: 700
    lineHeight: 1.2
rounded:
  none: "0px"
  sm: "8px"
  md: "14px"
  lg: "20px"
  xl: "28px"
  full: "9999px"
spacing:
  xs: "6px"
  sm: "12px"
  md: "20px"
  lg: "32px"
  xl: "56px"
  section: "80px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-dark}"
    rounded: "{rounded.md}"
    padding: "14px"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-amber:
    backgroundColor: "{colors.brand-amber}"
    textColor: "{colors.on-dark}"
    rounded: "{rounded.md}"
    height: "48px"
  card-service:
    backgroundColor: "{colors.surface-card}"
    rounded: "{rounded.lg}"
    padding: "20px"
  stamp-badge:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.primary}"
    rounded: "{rounded.full}"
    padding: "8px"
---

# Почта Радости — Design Specification

## Overview
Visual design contract for the web storefront, interactive print calculator, and persistent `/admin` CMS of **«Почта Радости»** (Nalchik, Kirova 1D, TRK Galereya, floor -1). The brand blends an established local gift/anime landmark (active since 2010) with fast custom printing ("кружки от 30 минут, текстиль за 1 день"). The visual aesthetic evokes a tactile postal dispatch studio: warm craft-paper surfaces (`#FAF7F2`), crisp ceramic-white product cards (`#FFFFFF`), a recognizable red postal stamp (`#E11D48`) paired with a handwritten accent (`Marck Script`), and energetic amber callouts (`#FF6A00`) for urgent turnaround times and wholesale discounts.

## Colors
- **Primary (`#E11D48`)**: Signature red from the «ПОЧТА Радости» stamp logo in Telegram, TikTok, and VK. Drives main CTAs, active tabs, and brand seals.
- **Primary Hover (`#BE123C`)**: High-contrast hover and pressed state for primary red buttons.
- **Brand Amber (`#FF6A00`)**: Reserved for urgency indicators («От 30 минут», «Опт -20%», «В наличии») and highlight pills.
- **Secondary (`#0F172A`)**: Deep slate ink for typography, top promo bar, navigation headers, and high-contrast overlays.
- **Surface (`#FAF7F2`)**: Warm archival postcard paper foundation that sets «Почта Радости» apart from cold generic SaaS templates.
- **Surface Card (`#FFFFFF`)**: Crisp white card surface for printable merchandise (mugs, t-shirts, frames) with subtle hairline borders (`#E2E8F0`).
- **Muted (`#475569`)**: Secondary copy, metadata, and helper captions maintaining WCAG AA (`>= 4.5:1`) contrast on `#FFFFFF` and `#FAF7F2`.

## Typography
- **Display & Headings (`Unbounded`)**: Geometric Cyrillic-native display face for clear section anchors and hero hierarchy without generic stretched sans defaults.
- **Brand Handwriting (`Marck Script`)**: Exclusively used for the «Радости» wordmark inside the postal seal/logo and commemorative preview mockups—never for body copy or UI labels.
- **UI & Body (`Golos Text`)**: Clean modern Russian UI sans-serif engineered for dense product specs, tabs, forms, and admin tables.
- **Prices & Turnaround (`JetBrains Mono`, `tabular-nums`)**: Monospaced numeric rhythm for exact ₽ pricing (`300 ₽`, `400 ₽`, `1 500 ₽`), frame sizes (`А5`, `А4`, `10×15`), and order codes.

## Layout
- Max content width `1280px` (`max-w-7xl`) with responsive horizontal padding (`px-4 sm:px-6 lg:px-8`).
- Single sticky header (`Header`) keeping primary anchor navigation, working hours (`10:00–21:00`), phone/WhatsApp CTA, and quick `/admin` link accessible on desktop and via clean mobile menu/drawer on viewports down to `375px`.
- Zero horizontal overflow at all widths (`overflow-x-hidden` guard only as backup—grid and flex containers must wrap naturally).
- All clickable controls, category filter pills, form inputs, and icon buttons enforce `min-h-[44px]` and `min-w-[44px]` tap targets.

## Elevation & Depth
- Cards rely primarily on crisp `1px` structural borders (`#E2E8F0`) and subtle tactile lift (`shadow-sm` to `shadow-md`) rather than heavy drop-shadows or blurry glassmorphism.
- Postal airmail accents use disciplined CSS striped borders (`#E11D48` / `#FFFFFF` / `#1D4ED8`) strictly on postal parcel containers (order dispatch summary & contact card)—never plastered across unrelated sections.
- Dark modal/lightbox overlays use `bg-slate-950/85` with guaranteed `>= 7:1` contrast for controls and captions.

## Shapes
- Outer showcase containers: `20px–28px` (`rounded-2xl` / `rounded-3xl`).
- Interactive service/product cards: `16px–20px` (`rounded-2xl`).
- Buttons, inputs, and tags: `10px–14px` (`rounded-xl`) to distinguish interactive affordances from cards.
- Signature circular stamp logo (`rounded-full`) mirrors the shop's real avatar badge.

## Components
- **Interactive Hero Showcase**: Live 4-item print studio preview switcher (Wooden-handle Mug, Collage Pillow, Metallic A5 Diploma, Custom T-Shirt) toggling between *Из наличия* and *На заказ* with live ₽ prices.
- **Service Filter & Catalog Grid**: Full-title cards (zero truncation) displaying both *Из наличия* and *На заказ* prices, production time, specs table, and direct *Рассчитать и заказать* action scrolling cleanly into the order builder.
- **Live Order Calculator & Print Previewer**: Real-time pricing engine applying the store's configurable `-20%` wholesale discount at `>= 10` mugs, live inscription preview directly rendered on SVG/visual item mockups (mug, diploma, pillow, t-shirt, license plate), 152-FZ consent checkbox, honeypot anti-spam field, `/api/orders` persistence, and prefilled WhatsApp / Telegram dispatch links.
- **Portfolio Gallery + Modal Lightbox**: Filterable showcase with authentic store photography, source platform attribution (`Telegram Услуги`, `TikTok`, `YouTube Shorts`, `VK Клипы`, `Яндекс Карты`), Escape/backdrop close, and *Заказать похожий* shortcut.
- **Persistent `/admin` Workspace**: Single-click demo sign-in (`pochta2026`), CRUD management for Services/Pricing, Portfolio, Retail Inventory status, Order Leads workflow (`new` → `printing` → `ready` → `done`), Store Settings / Promo Banner editor, JSON export for WordPress migration, and reset-to-defaults action.

## Do's and Don'ts
- **Do** keep every heading, card title, spec label, and badge readable in full (`whitespace-normal`, `flex-wrap`) — NEVER apply `truncate` or naive `.split(' ')[0]` slicing.
- **Do** always preserve `shortLabel` fields in structured objects when compact tabs or tags need concise wording.
- **Do** ensure white text appears ONLY on verified dark surfaces (`#0F172A`, `#BE123C`, `#E11D48` with `>= 4.5:1` / bold large text compliance).
- **Do** enforce `min-h-[44px]` interactive tap targets on both Desktop (`1440×900`) and Mobile (`390×844`).
- **Don't** invent placeholder addresses, fake metrics, or mock reviews — use verified data from `src/data/initial-data.ts`.
