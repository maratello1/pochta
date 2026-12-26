---
name: Почта Радости — Design System Spec
description: Single source of truth for warm editorial craft, tactile marketplace surfaces, self-hosted Cyrillic typography, Emil Kowalski motion physics, and strict anti-AI-slop guardrails.
colors:
  surface: "#FAF7F2"
  surface-card: "#FFFFFF"
  surface-muted: "#F1ECE3"
  on-surface: "#0F172A"
  muted: "#475569"
  border: "#E7E0D6"
  primary: "#E11D48"
  primary-hover: "#BE123C"
  trust: "#0F766E"
  amber: "#FF6A00"
typography:
  headline-display:
    fontFamily: "Unbounded"
    fontSize: "48px"
    fontWeight: 800
    lineHeight: 1.08
    letterSpacing: "-0.02em"
  headline-lg:
    fontFamily: "Unbounded"
    fontSize: "32px"
    fontWeight: 800
    lineHeight: 1.15
  body-md:
    fontFamily: "Golos Text"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.6
  body-sm:
    fontFamily: "Golos Text"
    fontSize: "14px"
    fontWeight: 500
    fontFeature: "tnum"
rounded:
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "48px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface-card}"
    rounded: "{rounded.lg}"
    padding: "12px"
  card-editorial:
    backgroundColor: "{colors.surface-card}"
    rounded: "{rounded.xl}"
    padding: "20px"
---

# Почта Радости — Design System Spec

## Overview
Студия фотопечати и магазин подарков в Нальчике (ТРК «Галерея», -1 этаж). Визуальный язык объединяет тактильную тёплую открыточную эстетику (`#FAF7F2` бумага, диагональная почтовая марка `.postal-airmail-border`) с чёткой, честной архитектурой современного маркетплейса: быстрая навигация, прозрачные цены без звёздочек и реальные студийные фотографии без «нейросетевого» неона.

## Colors
- **Surface (`#FAF7F2`) / Card (`#FFFFFF`) / Muted (`#F1ECE3`)**: тёплая бумажная база, исключающая стерильный корпоративный белый или неоновый тёмный шаблон.
- **Primary (`#E11D48` / Hover `#BE123C`)**: ключевой акцент действий (CTA, «В корзину», расчёт тиража, скидки).
- **Trust (`#0F766E`)**: подтверждение наличия на складе в ТРК «Галерея», бонусная карта, безопасная 152-ФЗ верификация и подтверждённая покупка.
- **Amber (`#FF6A00`)**: оперативный акцент срочности/уведомлений (экспресс-готовность, лист ожидания, рейтинги).
- **Text (`#0F172A` / Muted `#475569`) & Hairline Borders (`#E7E0D6`)**: высокий контраст WCAG AA на светлом фоне и при включённом режиме ГОСТ Р 52872-2019 (`[data-a11y="true"]`).

## Typography
- **Strict 2-Font System (100% Self-Hosted Next Font Compilation)**: `Unbounded` (акцидентные заголовки и логотип) и `Golos Text` с `font-variant-numeric: tabular-nums` (основной текст, формы, цены в ₽, ID заказов, бонусы, остатки). Третий/четвёртый веб-шрифты (`Marck Script`, `JetBrains Mono`) удалены по правилам `google-gemini/demolab` (`gemini-frontend-design`).
- **Zero External CDN Leakage**: никаких `<link>` к `fonts.googleapis.com` или `fonts.gstatic.com`, подтверждено строгим `font-src 'self'` в Content-Security-Policy (соответствие требованиям 152-ФЗ о локализации и непередаче IP-адресов).

## Layout
- Контейнер витрины: `max-w-7xl mx-auto px-4 sm:px-6 lg:px-8` с поддержкой мобильных вьюпортов `375px–430px` (`0px` горизонтального скролла).
- Интерактивные цели: минимум `44×44px` (`min-h-[44px]`), модальные окна и шторки используют `100dvh` и `env(safe-area-inset-bottom)`.
- Раздел секций главной страницы управляется из `/admin` («Структура сайта») без потери отступов и единой сетки `grid` (вместо хрупких flex-расчётов).

## Elevation & Depth
- Приоритет отдаётся тонким рамкам (`border border-[#E7E0D6]` или `divide-y divide-[#E7E0D6]`), лёгким тёплым теням `shadow-xs` / `shadow-sm` и тёмным градиентным подложкам (`from-black/80 via-black/20 to-transparent`) поверх фотографий — никогда без чисто-чёрных тяжёлых теней или фиолетового неонового свечения.

## Shapes
- Согласованная шкала скруглений: пилюли статуса (`rounded-full`), поля ввода и малые кнопки (`rounded-xl`), карточки каталога (`rounded-2xl`), крупные блоки/секции/модалки (`rounded-3xl`).

## Components & Open UI References
- **Anti-Slop Section Rhythm (`google-gemini/demolab` / `gemini-frontend-design`)**: секции открываются сразу с `<h1>`/`<h2>` без декоративных eyebrow-капсул, без нумерации `01`–`06` и без нижней плашки характеристик в hero; вёрстка использует `border` / `divide-y`, типографическую иерархию и чистый текст без лишних длинных тире.
- **SlidingTabs (`src/components/SlidingTabs.tsx`, `21ar/open-ui` Ref `1382587954`)**: сегментированный переключатель с GPU-индикатором (`transform: translate3d` + `width`), навигацией стрелками (`ArrowLeft`/`ArrowRight`/`Home`/`End`), уважением `prefers-reduced-motion` и высококонтрастной поддержкой ГОСТ Р 52872-2019. Применён в `HeroSection`, `GiftFinderSection` и `CartDrawer`.
- **Add-to-Cart Thumbnail Spring Toast (`CartDrawer.tsx`, `21ar/open-ui` Refs `1661625660`, `1564132383`)**: пружинное уведомление `.toast-spring-enter` с миниатюрой товара `40×40px`, кнопками «Корзина» и «Оформить», плюс пульсация счётчика `.badge-pop` в шапке.
- **Editorial Categorized FAQ Directory (`StudioFaqDirectory.tsx`)**: чистый список `divide-y` с текстовой категорией, плавным grid-аккордеоном и `FAQPage` JSON-LD.
- **Tactile Motion Primitives (`globals.css`)**: `--ease-out-expo: cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)`, тактильное нажатие `scale(0.975)` на `:active`, плавный вход контента вкладок `.tab-content-enter`, уважение `@media (prefers-reduced-motion: reduce)`.
- **152-FZ Separate Consent Architecture**: каждая публичная форма (`/checkout`, калькулятор, «Купить в 1 клик», лист ожидания, отзывы/Q&A, корпоративный портал) ведёт на самостоятельный документ [/consent](file:///d:/Desktop/pochta/src/app/consent/page.tsx) и [/privacy](file:///d:/Desktop/pochta/src/app/privacy/page.tsx), а аналитика уважает отзыв согласия в `pochta_cookie_consent_v1`.

## Do's and Don'ts
- **Do** использовать явные GPU-дружественные CSS-свойства (`transition-colors`, `transition-transform`) и кривые `--ease-out-expo`.
- **Don't** использовать `transition: all`, фиолетово-индиговые AI-градиенты (`purple-*`/`indigo-*`), эмодзи-шум в заголовках UI или внешние шрифты Google Fonts.
- **Don't** нарушать режим доступности ГОСТ (`[data-a11y="true"]`): все новые блоки обязаны оставаться читаемыми в высококонтрастных темах (`bw`, `wb`, `blue`, `beige`, `brown`).
