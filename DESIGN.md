---
name: Почта Радости — Галерейная печать и почтовая графика
description: Design system source of truth for the gallery-print editorial redesign of Почта Радости (Nalchik). Cool studio stone, pure gallery white, archival ink, single carmine stamp accent, strict 2-font system, zero decorative badge clutter, and full GOST R 52872-2019 BVI compliance.
colors:
  surface: "#FFFFFF"
  surface-stone: "#F4F5F7"
  surface-ink: "#111318"
  on-surface: "#111318"
  muted: "#525866"
  border: "#E4E7EC"
  primary: "#E11D48"
  primary-hover: "#BE123C"
  cobalt: "#1D4ED8"
  trust: "#0F766E"
typography:
  headline-display:
    fontFamily: "Unbounded"
    fontSize: "64px"
    fontWeight: 800
    lineHeight: 1.02
    letterSpacing: "-0.03em"
  headline-lg:
    fontFamily: "Unbounded"
    fontSize: "30px"
    fontWeight: 800
    lineHeight: 1.15
    letterSpacing: "-0.02em"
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
    textColor: "{colors.surface}"
    rounded: "{rounded.full}"
    padding: "12px"
  button-secondary:
    backgroundColor: "{colors.surface-stone}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.md}"
    padding: "12px"
  card-gallery:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "0px"
---

# Почта Радости — Галерейная печать и почтовая графика

## Overview
Студия фотопечати и магазин подарков в Нальчике (ул. Кирова, 1Д, ТРК «Галерея», цокольный этаж). Визуальный язык переосмыслен как **современное печатное ателье и галерея**: чистый белый лист (`#FFFFFF`), архитектурный серый камень (`#F4F5F7`), архивные глубокие чернила (`#111318`) и единственный узнаваемый акцент — карминовый почтовый штемпель (`#E11D48`). Фирменная авиапочтовая полоса с кобальтом (`#1D4ED8`) применяется точечно, без визуального шума и коробок-матрёшек.

## Colors
- **Gallery Paper White (`#FFFFFF`)**: основная поверхность витрины и фотографий.
- **Architectural Studio Stone (`#F4F5F7`)**: тональные полноширинные полосы секций (`#gift-finder`, `#socials`), рабочая поверхность превью макета и безрамочные вторичные кнопки.
- **Archival Studio Ink (`#111318`)**: типографика, активные табы, полноширинная выставочная полоса портфолио (`#portfolio`), футер и тёмная кнопка корзины.
- **Graphite Muted (`#525866`)**: подписи, описания и метаданные (контраст WCAG AA > 6.5:1 на белом и > 6:1 на `#F4F5F7`).
- **Studio Hairline (`#E4E7EC`)**: тонкие `1px` разделители между строками и секциями (заменяют обводки карточек).
- **Postal Carmine (`#E11D48` / Hover `#BE123C`)**: единственный главный акцент действия (`В корзину`, primary CTA, цены).
- **Airmail Cobalt (`#1D4ED8`)**: строго в тонкой авиапочтовой полосе над контактами и фирменной графике.
- **Trust Green (`#0F766E`)**: исключительно для семантических состояний наличия и подтверждения заказа.

## Typography
- **Strict 2-Font System (100% self-hosted `next/font/google`)**: `Unbounded` (акцидентный заголовок и логотип) и `Golos Text` с `font-variant-numeric: tabular-nums` (весь основной текст, цены в ₽, сроки, ID заказов, формы). Никаких сторонних CDN и третьих моноширинных шрифтов.
- **3-Size Body Discipline**:
  - Hero `<h1>` и логотип в шапке не ограничены (монументальный `clamp(2.1rem, 5.2vw, 4.25rem)`, `leading-[1.02]`, `tracking-[-0.03em]`).
  - Ниже hero: `30px` (`h2` секций), `16px` (основной текст, `h3`, цены), `14px` (вторичные метаданные, фильтры, кнопки — без текста `< 13px` выше сгиба).
- **Sentence case**: все подписи секций, фильтров и кнопок пишутся обычным регистром без ALL-CAPS микрозаголовков и декоративных стрелок.

## Layout
- Полноширинное чередование тональных полос: **White** (Hero + Services) → **Stone `#F4F5F7`** (Gift Finder) → **White** (Calculator Workbench) → **Archival Ink `#111318`** (Portfolio Exhibition) → **White** (Retail Catalog) → **Stone `#F4F5F7`** (Socials, Reviews, FAQ) → **Airmail Stripe + White** (Contacts) → **Archival Ink `#111318`** (Footer).
- Открывающий экран — **центрированный монументальный `<h1>` + 1 короткая строка + одна основная кнопка + широкоформатная студийная сцена Nano Banana** с переключателем 4 флагманских позиций.
- Контейнер: `max-w-7xl mx-auto px-4 sm:px-6 lg:px-8`, мобильные вьюпорты `390px` без горизонтального скролла, все интерактивные цели `min-h-[44px]`.

## Elevation & Depth
- Безрамочная галерейная подача: разделение строится за счёт контраста полноширинных полос (`#FFFFFF` / `#F4F5F7` / `#111318`), воздуха и тонких `1px` линий `#E4E7EC`.
- Тени сведены к минимуму и применяются только для всплывающих слоёв (корзина, поиск, лайтбокс, cookie-баннер).

## Shapes
- Фотографии в карточках и сцене hero: `rounded-2xl` / `rounded-3xl`, без рамок и тяжёлых градиентных плашек.
- Primary CTA в hero: `rounded-full`. Кнопки в карточках, поля ввода и табы: `rounded-xl`.

## Components
- **Header (`Header.tsx`)**: тонкая спокойная инфо-строка `#F4F5F7` (если акция активна), чистая однострочная навигация на `bg-white/92 backdrop-blur-md`, безрамочные иконки утилит с каменным hover, заметная тёмная кнопка корзины (`#111318`) и карминовая CTA (`#E11D48`).
- **Hero (`HeroSection.tsx`)**: широкоформатный визуал `/images/hero-studio-stage.png` (Nano Banana) + живой переключатель `SlidingTabs` («На заказ» / «Из наличия») и 4 флагманские позиции под сценой.
- **Frameless Gallery Cards (`ServiceCard.tsx`, `ProductCard.tsx`)**: ноль внешней рамки, ноль декоративных пилюль поверх фото (только кнопка избранного в углу), чистая типографическая подпись под фотографией и **2 большие кнопки действий** (`В корзину` + вторичное действие без обводки на `#F4F5F7`).
- **Dark Exhibition Portfolio (`PortfolioSection.tsx`)**: живые фото студии на глубоком архивном фоне `#111318` без плавающих ярлыков поверх кадров.
- **GOST R 52872-2019 BVI (`[data-a11y="true"]`)**: полная поддержка всех 5 схем (`bw`, `wb`, `blue`, `beige`, `brown`), включая селекторы `bg-[#111318]`.

## Do's and Don'ts
- **Do** поддерживать строгую 2-шрифтовую систему, sentence case и чередование полноширинных полос.
- **Do** использовать явные GPU-свойства анимаций (`transform`, `opacity`) и уважать `prefers-reduced-motion`.
- **Don't** накладывать бейджи, капсулы, проценты и тёмные градиенты поверх фотографий товаров и услуг.
- **Don't** красить одно случайное слово в `<h1>` в другой цвет или вкладывать карточки с рамками друг в друга.
- **Don't** добавлять внешние CDN-шрифты или нарушать политику безопасности CSP / 152-ФЗ.
