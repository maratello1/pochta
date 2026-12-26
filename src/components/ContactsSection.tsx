"use client";

import React from "react";
import Link from "next/link";
import {
  Car,
  Clock,
  Cookie,
  CreditCard,
  ExternalLink,
  FileText,
  Mail,
  MessageCircle,
  Package,
  Phone,
  Send,
  ShieldCheck,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import type { ShopSettings } from "@/types/cms";

interface ContactsSectionProps {
  settings: ShopSettings;
}

const YANDEX_MAPS_URL =
  "https://yandex.ru/maps/org/pochta_radosti/87964786675/?ll=43.573268%2C43.476252&z=17";
const TWOGIS_URL = "https://2gis.ru/nalchik/firm/70000001053023996";

/**
 * Location guide, TRK Galereya floor -1 wayfinding, payment options, Ozon pickup info, and footer.
 */
export function ContactsSection({ settings }: ContactsSectionProps) {
  return (
    <>
      <section
        id="contacts"
        className="bg-[#FAF7F2] py-12 sm:py-16"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="postal-airmail-border rounded-3xl p-2 shadow-lg">
            <div className="grid grid-cols-1 gap-8 rounded-[20px] bg-white p-6 sm:p-8 lg:grid-cols-12">
              <div className="lg:col-span-7 space-y-6">
                <div className="space-y-2">
                  <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
                    Ждём вас на цокольном этаже (−1) ТРК «Галерея»
                  </h2>
                  <p className="text-sm sm:text-base text-[#475569]">
                    {settings.address} · индекс {settings.postalCode}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#E11D48]">
                      <Clock className="h-4 w-4 shrink-0" />
                      <span>Режим работы</span>
                    </div>
                    <p className="mt-1.5 text-sm font-bold text-[#0F172A]">
                      {settings.hours}
                    </p>
                    <p className="mt-0.5 text-xs text-[#475569]">
                      Без перерывов и выходных
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                      <Car className="h-4 w-4 shrink-0" />
                      <span>Транспорт и парковка</span>
                    </div>
                    <p className="mt-1.5 text-sm font-bold text-[#0F172A]">
                      {settings.landmark}
                    </p>
                    <p className="mt-0.5 text-xs text-[#475569]">
                      {settings.parkingText}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0284C7]">
                      <CreditCard className="h-4 w-4 shrink-0" />
                      <span>Способы оплаты</span>
                    </div>
                    <p className="mt-1.5 text-sm font-bold text-[#0F172A]">
                      Карта, СБП / QR, наличные
                    </p>
                    <p className="mt-0.5 text-xs text-[#475569]">
                      Выставляем счёт для корпоративных заказов
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#FF6A00]">
                      <Package className="h-4 w-4 shrink-0" />
                      <span>Пункт выдачи и доставка</span>
                    </div>
                    <p className="mt-1.5 text-xs sm:text-sm font-medium leading-snug text-[#0F172A]">
                      {settings.ozonNote}
                    </p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-5 sm:p-6 space-y-5">
                <div className="space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                    Прямая связь с мастером печати
                  </div>

                  <a
                    href={`tel:+${settings.phoneRaw.replace(/^\+/, "")}`}
                    className="flex min-h-[48px] items-center gap-3 rounded-xl border border-[#E7E0D6] bg-white px-4 py-3 text-base font-extrabold text-[#0F172A] transition-colors hover:border-[#E11D48] hover:text-[#E11D48]"
                  >
                    <Phone className="h-5 w-5 shrink-0 text-[#E11D48]" />
                    <span className="font-mono-num">{settings.phoneDisplay}</span>
                  </a>

                  <a
                    href={`mailto:${settings.email}`}
                    className="flex min-h-[44px] items-center gap-3 rounded-xl border border-[#E7E0D6] bg-white px-4 py-2.5 text-sm font-semibold text-[#0F172A] transition-colors hover:border-[#0F172A]"
                  >
                    <Mail className="h-4 w-4 shrink-0 text-[#475569]" />
                    <span>{settings.email}</span>
                  </a>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <a
                      href={settings.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#0D9488]"
                    >
                      <MessageCircle className="h-4 w-4 shrink-0" />
                      <span>WhatsApp</span>
                    </a>
                    <a
                      href={settings.telegramManagerUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#0284C7] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#0369A1]"
                    >
                      <Send className="h-4 w-4 shrink-0" />
                      <span>{settings.telegramManagerHandle}</span>
                    </a>
                  </div>
                </div>

                <div className="border-t border-dashed border-[#E7E0D6] pt-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#475569]">
                      Координаты навигатора:
                    </span>
                    <span className="font-mono-num font-bold text-[#0F172A]">
                      43.476252, 43.573268
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <a
                      href={YANDEX_MAPS_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#E11D48] hover:text-[#E11D48]"
                    >
                      <span>Яндекс Карты</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <a
                      href={TWOGIS_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#0F766E] hover:text-[#0F766E]"
                    >
                      <span>Маршрут в 2ГИС</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#1E293B] bg-[#0F172A] py-10 text-slate-200">
        <div className="mx-auto max-w-7xl space-y-8 px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-3 rounded-2xl bg-white/95 px-3.5 py-2">
                <BrandLogo variant="balloon" size="sm" />
              </div>
              <p className="text-xs sm:text-sm text-slate-300">
                {settings.tagline} · {settings.address}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
              <Link
                href="/catalog"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-700 px-3.5 py-2 font-semibold text-white hover:border-[#E11D48]"
              >
                Каталог подарков
              </Link>
              <Link
                href="/services"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-700 px-3.5 py-2 font-semibold text-white hover:border-[#E11D48]"
              >
                Услуги печати
              </Link>
              <Link
                href="/box-builder"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-700 px-3.5 py-2 font-semibold text-white hover:border-[#E11D48]"
              >
                Собрать бокс
              </Link>
              <Link
                href="/gift-certificate"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-700 px-3.5 py-2 font-semibold text-white hover:border-[#E11D48]"
              >
                Сертификат
              </Link>
              <Link
                href="/portfolio"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-700 px-3.5 py-2 font-semibold text-white hover:border-[#E11D48]"
              >
                Работы
              </Link>
              <Link
                href="/delivery"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-700 px-3.5 py-2 font-semibold text-white hover:border-[#E11D48]"
              >
                Доставка и оплата
              </Link>
              <Link
                href="/corporate"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-700 px-3.5 py-2 font-semibold text-white hover:border-[#E11D48]"
              >
                Корпоративным клиентам
              </Link>
              <Link
                href="/orders"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-700 px-3.5 py-2 font-semibold text-white hover:border-[#E11D48]"
              >
                Личный кабинет и заказы
              </Link>
              <Link
                href="/cart"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-700 px-3.5 py-2 font-semibold text-white hover:border-[#E11D48]"
              >
                Корзина
              </Link>
              <a
                href={settings.telegramMainUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-700 px-3.5 py-2 font-semibold text-white hover:border-[#E11D48]"
              >
                Telegram-канал
              </a>
              <a
                href={settings.telegramServicesUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-700 px-3.5 py-2 font-semibold text-white hover:border-[#E11D48]"
              >
                Прайс услуг в TG
              </a>
            </div>
          </div>

          <div
            id="legal-requisites"
            className="grid grid-cols-1 gap-6 rounded-2xl border border-slate-700/80 bg-slate-900/80 p-5 lg:grid-cols-12"
          >
            <div className="lg:col-span-6 space-y-2 text-xs sm:text-sm leading-relaxed">
              <div className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-rose-300 text-xs">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>Реквизиты владельца сайта и продавца</span>
              </div>
              <p className="font-bold text-white">
                {settings.legalForm} · {settings.legalName}
              </p>
              <p className="font-mono-num text-slate-200">
                ИНН: {settings.inn} · ОГРНИП/ОГРН: {settings.ogrn}
              </p>
              <p className="text-slate-300">
                Юридический и фактический адрес: {settings.legalAddress}
              </p>
              <p className="text-slate-300">
                Тел.: {settings.phoneDisplay} · Email: {settings.email} · Режим работы:{" "}
                {settings.hours}
              </p>
            </div>

            <div className="lg:col-span-6 space-y-2 text-xs sm:text-sm leading-relaxed text-slate-300">
              <div className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-amber-300 text-xs">
                <FileText className="h-4 w-4 shrink-0" />
                <span>Информация для потребителей (ст. 494 ГК РФ, ЗоЗПП, 54-ФЗ, 152-ФЗ)</span>
              </div>
              <p>{settings.kktInfo}.</p>
              <p>{settings.returnPolicySummary}</p>
              <p className="text-slate-200 font-medium">{settings.rknNoticeStatus}.</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-5 text-xs sm:text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/privacy"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-700 px-3.5 py-2 font-semibold text-slate-100 hover:border-rose-400 hover:text-white"
              >
                Политика конфиденциальности
              </Link>
              <Link
                href="/consent"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-700 px-3.5 py-2 font-semibold text-slate-100 hover:border-rose-400 hover:text-white"
              >
                Согласие на обработку ПДн
              </Link>
              <Link
                href="/offer"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-700 px-3.5 py-2 font-semibold text-slate-100 hover:border-rose-400 hover:text-white"
              >
                Публичная оферта и возврат
              </Link>
              <button
                type="button"
                onClick={() =>
                  window.dispatchEvent(new Event("open-cookie-settings"))
                }
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-700 px-3.5 py-2 font-semibold text-slate-100 hover:border-amber-400 hover:text-white"
              >
                <Cookie className="h-4 w-4 shrink-0" />
                <span>Настройки Cookie</span>
              </button>
            </div>

            <p className="text-xs text-slate-300">
              Доступность сайта: ГОСТ Р 52872-2019 · Передача данных по HTTPS/SSL
            </p>
          </div>
        </div>
      </footer>
    </>
  );
}
