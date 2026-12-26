"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  CreditCard,
  Gift,
  MapPin,
  MessageCircle,
  Truck,
} from "lucide-react";
import type { ShopSettings } from "@/types/cms";

interface DeliveryEstimatorClientProps {
  settings: ShopSettings;
}

type OrderKindId = "stock" | "mug_souvenir" | "textile" | "wholesale";
type DeliveryModeId = "pickup" | "courier" | "ozon" | "cdek_post";

const ORDER_KINDS: Array<{
  id: OrderKindId;
  label: string;
  prepTime: string;
  note: string;
}> = [
  {
    id: "stock",
    label: "Готовые подарки из зала",
    prepTime: "Сразу / за 15 мин упакуем в бокс",
    note: "Фигурки, блайндбоксы, азиатские сладости, значки и открытки уже на полках.",
  },
  {
    id: "mug_souvenir",
    label: "Кружка, пазл, диплом или брелок",
    prepTime: "От 20–40 минут",
    note: "Оперативная печать вашего фото и надписи прямо при вас в ТРК «Галерея».",
  },
  {
    id: "textile",
    label: "Футболка, шоппер или подушка",
    prepTime: "От 1 часа до 1 рабочего дня",
    note: "Печать DTF / термоперенос на ваш или наш текстиль, проверим стойкость и цвета.",
  },
  {
    id: "wholesale",
    label: "Тираж от 10 штук / для команды",
    prepTime: "1–3 рабочих дня (зависит от тиража)",
    note: "Оптовая скидка применяется автоматически, можно оплатить по счёту.",
  },
];

const DELIVERY_MODES: Array<{
  id: DeliveryModeId;
  label: string;
  costLabel: string;
  timingHint: string;
  paymentHint: string;
}> = [
  {
    id: "pickup",
    label: "Самовывоз в ТРК «Галерея»",
    costLabel: "0 ₽ (бесплатно)",
    timingHint: "Выдача ежедневно с 10:00 до 21:00 на −1 этаже (цоколь).",
    paymentHint: "Карта, СБП / QR-код, наличные на месте.",
  },
  {
    id: "courier",
    label: "Курьер по Нальчику",
    costLabel: "По тарифу Яндекс Доставки",
    timingHint: "Передадим курьеру в день готовности заказа после фотоотчёта.",
    paymentHint: "Перевод по СБП / QR или по ссылке после согласования макета.",
  },
  {
    id: "ozon",
    label: "Отправка через ПВЗ Ozon",
    costLabel: "По тарифу доставки Ozon",
    timingHint: "Отправка из нашей точки ПВЗ Ozon прямо внутри магазина (обычно 2–5 дней).",
    paymentHint: "Предоплата после фото-проверки готового изделия перед отправкой.",
  },
  {
    id: "cdek_post",
    label: "СДЭК или Почта России",
    costLabel: "По тарифу ТК / Почты РФ",
    timingHint: "Надёжная пупырчатая упаковка для кружек и рамок, трек-номер сразу в мессенджер.",
    paymentHint: "СБП / QR или безналичный расчёт для организаций.",
  },
];

/**
 * Interactive readiness, pickup, and shipping estimator on /delivery helping
 * shoppers check production speed and payment details before ordering.
 */
export function DeliveryEstimatorClient({
  settings,
}: DeliveryEstimatorClientProps) {
  const [orderKind, setOrderKind] = useState<OrderKindId>("mug_souvenir");
  const [deliveryMode, setDeliveryMode] = useState<DeliveryModeId>("pickup");

  const activeOrder = useMemo(
    () => ORDER_KINDS.find((k) => k.id === orderKind) ?? ORDER_KINDS[0],
    [orderKind]
  );
  const activeMode = useMemo(
    () => DELIVERY_MODES.find((m) => m.id === deliveryMode) ?? DELIVERY_MODES[0],
    [deliveryMode]
  );

  const whatsappHref = useMemo(() => {
    const lines = [
      "Здравствуйте, Почта Радости! Подскажите, пожалуйста, по срокам доставки/выдачи:",
      `• Что планирую заказать: ${activeOrder.label}`,
      `• Способ получения: ${activeMode.label}`,
    ];
    return `${settings.whatsappUrl}?text=${encodeURIComponent(lines.join("\n"))}`;
  }, [activeOrder, activeMode, settings.whatsappUrl]);

  return (
    <div className="rounded-3xl border border-[#E4E7EC] bg-white p-6 sm:p-8 shadow-xs space-y-6">
      <div className="space-y-1.5">
        <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#111318]">
          Когда можно забрать или получить заказ?
        </h2>
        <p className="text-sm text-[#525866]">
          Отметьте категорию подарка и удобный способ доставки: покажем
          ориентировочное время готовности в студии.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-5">
          <div className="space-y-2">
            <span className="block text-xs sm:text-sm font-bold text-[#111318]">
              1. Что заказываете?
            </span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ORDER_KINDS.map((kind) => {
                const selected = orderKind === kind.id;
                return (
                  <button
                    key={kind.id}
                    type="button"
                    onClick={() => setOrderKind(kind.id)}
                    aria-pressed={selected}
                    className={`min-h-[48px] rounded-2xl border px-4 py-2.5 text-left text-xs sm:text-sm font-bold transition-colors ${
                      selected
                        ? "border-[#E11D48] bg-rose-50 text-[#E11D48]"
                        : "border-[#E4E7EC] bg-[#F4F5F7] text-[#111318] hover:border-[#111318]/40"
                    }`}
                  >
                    {kind.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs sm:text-sm font-bold text-[#111318]">
              2. Как хотите получить заказ?
            </span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {DELIVERY_MODES.map((mode) => {
                const selected = deliveryMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setDeliveryMode(mode.id)}
                    aria-pressed={selected}
                    className={`min-h-[48px] rounded-2xl border px-4 py-2.5 text-left text-xs sm:text-sm font-bold transition-colors ${
                      selected
                        ? "border-[#111318] bg-[#111318] text-white"
                        : "border-[#E4E7EC] bg-[#F4F5F7] text-[#111318] hover:border-[#111318]/40"
                    }`}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-[#E4E7EC] bg-[#F4F5F7] p-5 space-y-4">
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#E11D48]">
              <Clock className="h-4 w-4 shrink-0" />
              <span>Изготовление и сборка</span>
            </div>
            <div className="font-display text-lg font-extrabold text-[#111318]">
              {activeOrder.prepTime}
            </div>
            <p className="text-xs leading-relaxed text-[#525866]">
              {activeOrder.note}
              {orderKind === "wholesale"
                ? ` Действует скидка −${settings.discountPercent}%.`
                : ""}
            </p>
          </div>

          <div className="space-y-1.5 border-t border-dashed border-[#E4E7EC] pt-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1 font-bold text-[#0F766E]">
                <Truck className="h-3.5 w-3.5 shrink-0" />
                <span>Доставка / выдача:</span>
              </span>
              <span className="font-mono-num font-extrabold text-[#111318]">
                {activeMode.costLabel}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[#525866]">
              {activeMode.timingHint}
            </p>
          </div>

          <div className="space-y-1 border-t border-dashed border-[#E4E7EC] pt-3 text-xs">
            <div className="inline-flex items-center gap-1 font-bold text-[#0284C7]">
              <CreditCard className="h-3.5 w-3.5 shrink-0" />
              <span>Оплата:</span>
            </div>
            <p className="text-[#525866]">
              {orderKind === "wholesale"
                ? "Для организаций от 10 шт.: счёт без НДС или карта/СБП."
                : activeMode.paymentHint}
            </p>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <Link
              href={orderKind === "stock" ? "/box-builder" : "/#calculator"}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#E11D48] px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#BE123C]"
            >
              {orderKind === "stock" ? (
                <Gift className="h-4 w-4 shrink-0" />
              ) : (
                <MapPin className="h-4 w-4 shrink-0" />
              )}
              <span>
                {orderKind === "stock"
                  ? "Собрать подарочный бокс"
                  : "Рассчитать макет в калькуляторе"}
              </span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </Link>

            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#0F766E] bg-white px-4 py-2 text-xs sm:text-sm font-bold text-[#0F766E] hover:bg-[#0F766E] hover:text-white transition-colors"
            >
              <MessageCircle className="h-4 w-4 shrink-0" />
              <span>Уточнить отправку в WhatsApp</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
