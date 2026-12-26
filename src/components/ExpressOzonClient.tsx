"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  MapPin,
  Sparkles,
} from "lucide-react";
import { SafeImage } from "@/components/BrandLogo";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { CartQuantityButton } from "@/components/CartQuantityButton";
import {
  extractBasePrice,
  formatRub,
  isPriceEstimate,
} from "@/lib/catalog";
import type { ProductItem, ServiceItem, ShopSettings } from "@/types/cms";

interface ExpressOzonClientProps {
  services: ServiceItem[];
  products: ProductItem[];
  settings: ShopSettings;
}

const EXPRESS_SERVICE_IDS = [
  "srv-mug-classic",
  "srv-mug-chameleon",
  "srv-mug-wood",
  "srv-keychains",
  "srv-photo-cards-masks",
  "srv-diploma-metal",
  "srv-puzzles",
];

const EXPRESS_PRODUCT_IDS = [
  "prod-giftboxes",
  "prod-choco",
  "prod-ramen-buldak",
  "prod-stickers-50",
  "prod-badges",
  "prod-skullpanda",
];

interface NalchikReadiness {
  isOpenForSameDay: boolean;
  readyTimeLabel: string;
}

function computeNalchikReadiness(now: Date): NalchikReadiness {
  const mskTimeParts = new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Europe/Moscow",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const hour = Number(
    mskTimeParts.find((p) => p.type === "hour")?.value ?? "0"
  );
  const minute = Number(
    mskTimeParts.find((p) => p.type === "minute")?.value ?? "0"
  );
  const totalMinutes = hour * 60 + minute;

  // Working hours: 10:00 to 21:00; allow same-day express print until 20:25
  if (totalMinutes >= 10 * 60 && totalMinutes <= 20 * 60 + 25) {
    const readyAt = new Date(now.getTime() + 35 * 60 * 1000);
    const readyTimeLabel = new Intl.DateTimeFormat("ru-RU", {
      timeZone: "Europe/Moscow",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(readyAt);
    return { isOpenForSameDay: true, readyTimeLabel };
  }

  return { isOpenForSameDay: false, readyTimeLabel: "10:35" };
}

/**
 * Dedicated landing page uniting Pochta Radosti's in-store Ozon pickup counter
 * with 30-minute express custom photo printing and ready-to-grab hall gifts.
 */
export function ExpressOzonClient({
  services,
  products,
  settings,
}: ExpressOzonClientProps) {
  const [readiness, setReadiness] = useState<NalchikReadiness | null>(null);

  useEffect(() => {
    const update = () => setReadiness(computeNalchikReadiness(new Date()));
    const initTimer = window.setTimeout(update, 0);
    const interval = window.setInterval(update, 60_000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
    };
  }, []);

  const expressServices = useMemo(() => {
    const active = services.filter((s) => s.active);
    const picked = EXPRESS_SERVICE_IDS.map((id) =>
      active.find((s) => s.id === id)
    ).filter((s): s is ServiceItem => Boolean(s));
    const extras = active.filter((s) => !picked.includes(s));
    return [...picked, ...extras].slice(0, 6);
  }, [services]);

  const expressProducts = useMemo(() => {
    const inStock = products.filter((p) => p.inStock);
    const picked = EXPRESS_PRODUCT_IDS.map((id) =>
      inStock.find((p) => p.id === id)
    ).filter((p): p is ProductItem => Boolean(p));
    const extras = inStock.filter((p) => !picked.includes(p));
    return [...picked, ...extras].slice(0, 6);
  }, [products]);

  return (
    <section className="py-8 sm:py-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
        <Breadcrumbs items={[{ label: "Экспресс к ПВЗ Ozon (30 мин)" }]} />

        <div className="postal-airmail-border rounded-3xl p-2 shadow-sm">
          <div className="rounded-[20px] bg-white p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center gap-2.5">
              {readiness && (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold border ${
                    readiness.isOpenForSameDay
                      ? "bg-emerald-50 text-[#0F766E] border-emerald-200"
                      : "bg-amber-50 text-amber-900 border-amber-200"
                  }`}
                >
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {readiness.isOpenForSameDay
                      ? `Студия открыта · Оформите сейчас: заберёте примерно к ${readiness.readyTimeLabel} (+35 мин) вместе с посылкой Ozon`
                      : `Принимаем онлайн-заявки круглосуточно · Печать с 10:00, готово к ${readiness.readyTimeLabel}`}
                  </span>
                </span>
              )}
            </div>

            <div className="max-w-3xl space-y-2.5">
              <h1 className="font-display text-2xl sm:text-4xl font-extrabold leading-tight text-[#0F172A]">
                Забираете посылку в Ozon? Заберите готовый подарок попутно за 30 минут
              </h1>
              <p className="text-sm sm:text-base leading-relaxed text-[#475569]">
                Студия оперативной печати и наш пункт выдачи Ozon находятся в одном зале ({settings.address}). Загрузите фото и отправьте заявку по пути в торговый центр: кружка, брелок или фото 10×15 будут ждать вас на выдаче без очередей.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-1">
              <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4">
                <span className="font-mono-num text-xs font-extrabold text-[#E11D48]">
                  01 · ПО ПУТИ В ТРК
                </span>
                <p className="mt-1 font-display text-sm font-bold text-[#0F172A]">
                  Выберите изделие и загрузите фото
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                  Передайте заказ с телефона или в 2 клика, макет сразу попадёт мастеру.
                </p>
              </div>
              <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4">
                <span className="font-mono-num text-xs font-extrabold text-[#0284C7]">
                  02 · 20–40 МИНУТ
                </span>
                <p className="mt-1 font-display text-sm font-bold text-[#0F172A]">
                  Печатаем, пока вы в пути
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                  Готовим сублимацию, режем фотокарточки, проверяем яркость без лишнего ожидания.
                </p>
              </div>
              <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4">
                <span className="font-mono-num text-xs font-extrabold text-[#0F766E]">
                  03 · ОДНА ОСТАНОВКА
                </span>
                <p className="mt-1 font-display text-sm font-bold text-[#0F172A]">
                  Забираете с посылкой Ozon
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                  Назовите номер ORD-... на стойке, при желании добавим сладости и подарочный пакет.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href="/#calculator"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#E11D48] px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#BE123C]"
              >
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>Открыть 3D/2D конструктор макета</span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </Link>
              <Link
                href="/orders"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border-2 border-[#0F172A] bg-white px-5 py-3 text-sm font-bold text-[#0F172A] hover:bg-[#0F172A] hover:text-white"
              >
                <MapPin className="h-4 w-4 shrink-0" />
                <span>Проверить готовность заказа</span>
              </Link>
            </div>
          </div>
        </div>

        <div className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F172A]">
                Успеем напечатать к вашему приходу
              </h2>
            </div>
            <Link
              href="/services"
              className="text-sm font-bold text-[#E11D48] hover:underline"
            >
              Все 16 услуг печати →
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {expressServices.map((srv) => {
              return (
                <article
                  key={srv.id}
                  className="flex flex-col overflow-hidden rounded-3xl border border-[#E7E0D6] bg-white shadow-xs transition-shadow hover:shadow-md"
                >
                  <div className="relative aspect-[16/10] w-full bg-[#F3EDE2]">
                    <SafeImage
                      src={srv.imageUrl}
                      alt={srv.title}
                      labelFallback={srv.shortLabel}
                      className="object-cover"
                    />
                    <div
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent"
                      aria-hidden="true"
                    />
                    <div className="absolute bottom-3 left-3 flex flex-wrap gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/75 px-3 py-1 text-xs font-bold text-white">
                        <Clock className="h-3.5 w-3.5 text-[#FF6A00]" />
                        <span>{srv.turnaround}</span>
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-5 space-y-4">
                    <div>
                      <div className="font-mono-num text-xs font-extrabold text-[#E11D48]">
                        {srv.priceDisplay}
                      </div>
                      <h3 className="mt-1 font-display text-base sm:text-lg font-extrabold text-[#0F172A]">
                        {srv.title}
                      </h3>
                      <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-[#475569]">
                        {srv.description}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Link
                        href={`/services/${srv.id}`}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#E11D48]"
                      >
                        <span>Загрузить фото</span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                      </Link>
                      <CartQuantityButton
                        addInput={{
                          kind: "service",
                          itemId: srv.id,
                          title: srv.title,
                          shortLabel: srv.shortLabel,
                          imageUrl: srv.imageUrl,
                          priceDisplay: srv.priceDisplay,
                          unitPrice: srv.priceOrder,
                          priceIsEstimate: false,
                          variantMode: "order",
                          variantLabel: "Экспресс к ПВЗ Ozon",
                          wholesaleEligible: srv.wholesaleEligible,
                          customText: "Самовывоз одновременно с посылкой Ozon",
                          href: `/services/${srv.id}`,
                        }}
                        idleClassName="border border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#E11D48] hover:text-[#E11D48]"
                        className="min-w-[132px]"
                      />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        <div className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F172A]">
                Схватить готовый подарок за 1 минуту на стойке
              </h2>
            </div>
            <Link
              href="/box-builder"
              className="text-sm font-bold text-[#0F766E] hover:underline"
            >
              Собрать в подарочный бокс →
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {expressProducts.map((prod) => {
              const unitPrice = extractBasePrice(prod.priceDisplay) ?? 0;
              return (
                <article
                  key={prod.id}
                  className="flex flex-col overflow-hidden rounded-3xl border border-[#E7E0D6] bg-white shadow-xs transition-shadow hover:shadow-md"
                >
                  <div className="relative aspect-[16/10] w-full bg-[#F3EDE2]">
                    <SafeImage
                      src={prod.imageUrl}
                      alt={prod.title}
                      labelFallback={prod.shortLabel}
                      className="object-cover"
                    />
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-5 space-y-4">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-num text-sm font-extrabold text-[#0F766E]">
                          {prod.priceDisplay}
                        </span>
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-[#0F766E]">
                          В наличии сейчас
                        </span>
                      </div>
                      <h3 className="mt-1 font-display text-base font-extrabold text-[#0F172A]">
                        {prod.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                        {prod.description}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <CartQuantityButton
                        addInput={{
                          kind: "product",
                          itemId: prod.id,
                          title: prod.title,
                          shortLabel: prod.shortLabel,
                          imageUrl: prod.imageUrl,
                          priceDisplay: prod.priceDisplay,
                          unitPrice,
                          priceIsEstimate: isPriceEstimate(prod.priceDisplay),
                          variantLabel: "Забрать в зале с посылкой Ozon",
                          ...(typeof prod.stockQty === "number" &&
                          prod.stockQty > 0
                            ? { maxQty: prod.stockQty }
                            : {}),
                          href: `/product/${prod.id}`,
                        }}
                        addLabel={
                          unitPrice > 0
                            ? `Отложить (${formatRub(unitPrice)})`
                            : "Отложить в корзину"
                        }
                        idleClassName="bg-[#E11D48] text-white hover:bg-[#BE123C]"
                        className="flex-1"
                      />
                      <Link
                        href={`/product/${prod.id}`}
                        className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 py-2 text-xs font-bold text-[#0F172A] hover:border-[#0F172A]"
                      >
                        Подробнее
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
