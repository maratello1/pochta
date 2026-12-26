"use client";

import React, { useState } from "react";
import { ChevronDown } from "lucide-react";

interface FaqItem {
  num: string;
  category: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    num: "01",
    category: "Сроки",
    question: "Сколько времени занимает печать на кружках, дипломах и футболках?",
    answer:
      "Кружки с фото, брелки, значки и пазлы мы делаем от 30 до 60 минут прямо в студии (ТРК «Галерея», -1 этаж). Полноцветная печать на футболках, шопперах и подушках обычно готова в течение 1 рабочего дня. Срочные подарки можно забрать в тот же день при заказе до 18:00.",
  },
  {
    num: "02",
    category: "Макеты",
    question: "Какое фото подойдёт и поможет ли дизайнер с фоном или надписью?",
    answer:
      "Подойдёт даже фото с телефона (JPG, PNG, HEIC или WEBP до 15 МБ): мастер перед печатью проверяет резкость, баланс белого и безопасные поля. В калькуляторе можно сразу примерить надпись и добавить помощь дизайнера: очистку фона или подарочную рамку.",
  },
  {
    num: "03",
    category: "Качество",
    question: "Насколько стойкий принт на кружках-хамелеонах и хлопковых футболках?",
    answer:
      "На керамических кружках и металлических дипломах мы используем термосублимацию: краска впекается в полимерный слой и не стирается годами. Для текстиля применяем плотную DTF-печать, которая выдерживает более 50 бережных стирок при температуре 30–40 °C.",
  },
  {
    num: "04",
    category: "Опт и B2B",
    question: "Когда действует оптовая скидка −20% и работаете ли вы с компаниями?",
    answer:
      "Скидка −20% автоматически включается в калькуляторе и корзине при заказе от 5 одинаковых позиций или сумме тиража от 1 500 ₽. Корпоративным клиентам, школам и мероприятиям доступно оформление брендированных наборов на странице /corporate с закрывающими документами.",
  },
  {
    num: "05",
    category: "Доставка",
    question: "Как получить заказ: самовывоз в Нальчике, курьер или ПВЗ Ozon?",
    answer:
      "Самовывоз из ТРК «Галерея» (ул. Кирова, 1Д, цокольный этаж) бесплатный ежедневно с 10:00 до 21:00. По Нальчику доставляем от 1 500 ₽ с бесплатной доставкой при корзине от 3 000 ₽. В другие города России отправляем посылки через ПВЗ Ozon (от 99 ₽, 2–5 дней).",
  },
  {
    num: "06",
    category: "Бонусы и 152-ФЗ",
    question: "Как работает бонусная карта и как защищены мои фото и контакты?",
    answer:
      "После перехода заказа в статус «Выдан» начисляется кешбэк 5%, 7% или 10% (1 балл = 1 ₽); баллами можно оплатить до 30% следующего заказа в кабинете /orders. Персональные данные и исходники макетов обрабатываются в РФ по 152-ФЗ с отдельным согласием (/consent).",
  },
];

const FAQ_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ_ITEMS.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.answer,
    },
  })),
};

/**
 * Editorial categorized FAQ directory with monospace index badges,
 * accessible accordion expanders, and FAQPage JSON-LD structured data.
 */
export function StudioFaqDirectory() {
  const [openNum, setOpenNum] = useState<string | null>("01");

  return (
    <div className="space-y-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(FAQ_JSON_LD).replace(/</g, "\\u003c"),
        }}
      />

      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl space-y-2">
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
            Частые вопросы о печати, доставке и бонусах
          </h2>
        </div>
        <p className="text-xs sm:text-sm text-[#475569]">
          Короткие и честные ответы без мелкого шрифта
        </p>
      </div>

      <div className="overflow-hidden rounded-3xl border border-[#E7E0D6] bg-white divide-y divide-[#E7E0D6] shadow-xs">
        {FAQ_ITEMS.map((item) => {
          const isOpen = openNum === item.num;
          return (
            <div key={item.num} className="bg-white">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenNum(isOpen ? null : item.num)}
                className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[#FAF7F2] sm:px-6"
              >
                <span className="flex flex-col gap-0.5 min-w-0 sm:flex-row sm:items-baseline sm:gap-3">
                  <span className="shrink-0 text-xs font-semibold text-[#0F766E]">
                    {item.category}
                  </span>
                  <span className="font-display text-sm sm:text-base font-bold text-[#0F172A] break-words">
                    {item.question}
                  </span>
                </span>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-[#475569] transition-transform duration-200 ${
                    isOpen ? "rotate-180 text-[#E11D48]" : ""
                  }`}
                />
              </button>

              <div
                data-open={isOpen ? "true" : "false"}
                className="faq-accordion-content"
              >
                <div className="overflow-hidden">
                  <div className="px-4 pb-4 pt-0 sm:px-6">
                    <p className="text-xs sm:text-sm leading-relaxed text-[#475569]">
                      {item.answer}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
