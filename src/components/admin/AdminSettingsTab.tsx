"use client";

import React from "react";
import Link from "next/link";
import {
  Bell,
  Plus,
  Save,
  ShieldCheck,
  Store,
  TicketPercent,
  Trash2,
} from "lucide-react";
import { AdminSaveBar } from "@/components/admin/AdminShared";
import type { PromoCode, ShopSettings } from "@/types/cms";

interface AdminSettingsTabProps {
  settings: ShopSettings;
  promos: PromoCode[];
  saving: boolean;
  dirty: boolean;
  promosDirty: boolean;
  telegramConfigured: boolean;
  onUpdateField: <K extends keyof ShopSettings>(
    key: K,
    value: ShopSettings[K]
  ) => void;
  onSave: () => void;
  onAddPromo: () => void;
  onUpdatePromo: <K extends keyof PromoCode>(
    id: string,
    key: K,
    value: PromoCode[K]
  ) => void;
  onDeletePromo: (id: string) => void;
  onSavePromos: () => void;
}

/**
 * Dedicated storefront configuration, promo codes editor, Telegram hook status,
 * and Russian legal compliance (152-FZ / ЗоЗПП / KKT / erid) tab.
 */
export function AdminSettingsTab({
  settings,
  promos,
  saving,
  dirty,
  promosDirty,
  telegramConfigured,
  onUpdateField,
  onSave,
  onAddPromo,
  onUpdatePromo,
  onDeletePromo,
  onSavePromos,
}: AdminSettingsTabProps) {
  return (
    <div className="space-y-6">
      <AdminSaveBar
        title="Настройки витрины, контакты и 152-ФЗ"
        description="Верхний промо-баннер, оптовая скидка, контакты ТРК «Галерея» и юридические реквизиты."
        saving={saving}
        dirty={dirty}
        saveLabel="Сохранить настройки"
        onSave={onSave}
      />

      <section className="rounded-3xl border border-[#E7E0D6] bg-white p-5 sm:p-7 shadow-xs space-y-5">
        <div className="flex items-center gap-2 border-b border-dashed border-[#E7E0D6] pb-3">
          <Store className="h-5 w-5 text-[#E11D48]" />
          <h3 className="font-display text-base sm:text-lg font-extrabold text-[#0F172A]">
            Витрина, промо-баннер и контакты
          </h3>
        </div>

        <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-bold text-[#0F172A]">
          <input
            type="checkbox"
            checked={settings.promoActive}
            onChange={(e) => onUpdateField("promoActive", e.target.checked)}
            className="h-5 w-5 accent-[#E11D48]"
          />
          <span>Показывать верхний промо-баннер на сайте</span>
        </label>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-9">
            <label className="mb-1 block text-xs font-bold text-[#475569]">
              Текст промо-баннера в шапке
            </label>
            <input
              type="text"
              value={settings.promoBannerText}
              onChange={(e) =>
                onUpdateField("promoBannerText", e.target.value)
              }
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm font-semibold text-[#0F172A]"
            />
          </div>
          <div className="md:col-span-3">
            <label className="mb-1 block text-xs font-bold text-[#475569]">
              Оптовая скидка (%) от 10 шт.
            </label>
            <input
              type="number"
              min={0}
              max={80}
              value={settings.discountPercent}
              onChange={(e) =>
                onUpdateField(
                  "discountPercent",
                  Math.max(
                    0,
                    Math.min(80, Number.parseInt(e.target.value, 10) || 0)
                  )
                )
              }
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3.5 font-mono-num text-sm font-bold text-[#E11D48]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#475569]">
              Название студии / бренда
            </label>
            <input
              type="text"
              value={settings.shopName}
              onChange={(e) => onUpdateField("shopName", e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm font-bold text-[#0F172A]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#475569]">
              Короткий слоган (подвал и описание)
            </label>
            <input
              type="text"
              value={settings.tagline}
              onChange={(e) => onUpdateField("tagline", e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm text-[#0F172A]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#475569]">
              Адрес магазина
            </label>
            <input
              type="text"
              value={settings.address}
              onChange={(e) => onUpdateField("address", e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm text-[#0F172A]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#475569]">
              График работы
            </label>
            <input
              type="text"
              value={settings.hours}
              onChange={(e) => onUpdateField("hours", e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm text-[#0F172A]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#475569]">
              Ориентир / маршрут
            </label>
            <input
              type="text"
              value={settings.landmark}
              onChange={(e) => onUpdateField("landmark", e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm text-[#0F172A]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#475569]">
              Парковка и транспорт
            </label>
            <input
              type="text"
              value={settings.parkingText}
              onChange={(e) => onUpdateField("parkingText", e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm text-[#0F172A]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#475569]">
              Телефон (отображение на сайте)
            </label>
            <input
              type="text"
              value={settings.phoneDisplay}
              onChange={(e) => {
                const nextDisplay = e.target.value;
                onUpdateField("phoneDisplay", nextDisplay);
                const digits = nextDisplay.replace(/\D/g, "");
                const normalized =
                  digits.length === 11 && digits.startsWith("8")
                    ? `7${digits.slice(1)}`
                    : digits.length === 10
                      ? `7${digits}`
                      : digits;
                if (normalized.length >= 10) {
                  onUpdateField("phoneRaw", normalized);
                }
              }}
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 font-mono-num text-sm text-[#0F172A]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#475569]">
              Телефон для кнопки звонка (tel:+)
            </label>
            <input
              type="text"
              value={settings.phoneRaw}
              onChange={(e) =>
                onUpdateField("phoneRaw", e.target.value.replace(/\D/g, ""))
              }
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3.5 font-mono-num text-sm text-[#0F172A]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#475569]">
              Почтовый индекс
            </label>
            <input
              type="text"
              value={settings.postalCode}
              onChange={(e) => onUpdateField("postalCode", e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 font-mono-num text-sm text-[#0F172A]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#475569]">
              Менеджер Telegram (handle)
            </label>
            <input
              type="text"
              value={settings.telegramManagerHandle}
              onChange={(e) =>
                onUpdateField("telegramManagerHandle", e.target.value)
              }
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 font-mono-num text-sm text-[#0F172A]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#475569]">
              Ссылка на WhatsApp (wa.me/...)
            </label>
            <input
              type="url"
              value={settings.whatsappUrl}
              onChange={(e) => onUpdateField("whatsappUrl", e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3.5 font-mono-num text-xs sm:text-sm text-[#0F172A]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#475569]">
              Ссылка на Telegram-менеджера
            </label>
            <input
              type="url"
              value={settings.telegramManagerUrl}
              onChange={(e) =>
                onUpdateField("telegramManagerUrl", e.target.value)
              }
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3.5 font-mono-num text-xs sm:text-sm text-[#0F172A]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#475569]">
              Основной Telegram-канал
            </label>
            <input
              type="url"
              value={settings.telegramMainUrl}
              onChange={(e) => onUpdateField("telegramMainUrl", e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3.5 font-mono-num text-xs sm:text-sm text-[#0F172A]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#475569]">
              Telegram с прайсом и услугами
            </label>
            <input
              type="url"
              value={settings.telegramServicesUrl}
              onChange={(e) =>
                onUpdateField("telegramServicesUrl", e.target.value)
              }
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3.5 font-mono-num text-xs sm:text-sm text-[#0F172A]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#475569]">
              Email студии
            </label>
            <input
              type="email"
              value={settings.email}
              onChange={(e) => onUpdateField("email", e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 font-mono-num text-sm text-[#0F172A]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#475569]">
              Примечание ПВЗ Ozon
            </label>
            <input
              type="text"
              value={settings.ozonNote}
              onChange={(e) => onUpdateField("ozonNote", e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm text-[#0F172A]"
            />
          </div>
        </div>
      </section>

      <section className="rounded-3xl border border-[#E7E0D6] bg-white p-5 sm:p-7 shadow-xs space-y-5">
        <div className="flex items-start gap-2.5 border-b border-dashed border-[#E7E0D6] pb-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#0F766E]" />
          <div>
            <h3 className="font-display text-base sm:text-lg font-extrabold text-[#0F172A]">
              Юридические реквизиты, 152-ФЗ, ЗоЗПП и маркировка рекламы (erid)
            </h3>
            <p className="text-xs sm:text-sm text-[#475569]">
              Данные отображаются в открытом футере сайта и автоматически
              подставляются в документы{" "}
              <Link href="/privacy" className="font-bold text-[#E11D48] underline">
                /privacy
              </Link>
              ,{" "}
              <Link href="/consent" className="font-bold text-[#E11D48] underline">
                /consent
              </Link>{" "}
              и{" "}
              <Link href="/offer" className="font-bold text-[#E11D48] underline">
                /offer
              </Link>
              .
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#475569]">
              Организационно-правовая форма
            </label>
            <select
              value={settings.legalForm}
              onChange={(e) => onUpdateField("legalForm", e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm font-semibold text-[#0F172A]"
            >
              <option value="ИП">ИП</option>
              <option value="ООО">ООО</option>
              <option value="Самозанятый">Самозанятый (НПД)</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-[#475569]">
              Наименование / ФИО ИП или ООО
            </label>
            <input
              type="text"
              value={settings.legalName}
              onChange={(e) => onUpdateField("legalName", e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm text-[#0F172A]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#475569]">
              ИНН
            </label>
            <input
              type="text"
              value={settings.inn}
              onChange={(e) => onUpdateField("inn", e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3.5 font-mono-num text-sm text-[#0F172A]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#475569]">
              ОГРНИП / ОГРН
            </label>
            <input
              type="text"
              value={settings.ogrn}
              onChange={(e) => onUpdateField("ogrn", e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3.5 font-mono-num text-sm text-[#0F172A]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#475569]">
              Токен маркировки рекламы (erid / ЕРИР)
            </label>
            <input
              type="text"
              value={settings.promoAdErid}
              placeholder="Оставьте пустым для обычных акций магазина"
              onChange={(e) => onUpdateField("promoAdErid", e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3.5 font-mono-num text-sm text-[#0F172A]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#475569]">
              Юридический адрес / адрес регистрации
            </label>
            <input
              type="text"
              value={settings.legalAddress}
              onChange={(e) => onUpdateField("legalAddress", e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm text-[#0F172A]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#475569]">
              Сведения об уведомлении Роскомнадзора и локализации БД (152-ФЗ)
            </label>
            <input
              type="text"
              value={settings.rknNoticeStatus}
              onChange={(e) =>
                onUpdateField("rknNoticeStatus", e.target.value)
              }
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm text-[#0F172A]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#475569]">
              Информация об онлайн-кассе (ККТ, 54-ФЗ)
            </label>
            <input
              type="text"
              value={settings.kktInfo}
              onChange={(e) => onUpdateField("kktInfo", e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm text-[#0F172A]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#475569]">
              Условия возврата товара для потребителей (ст. 26.1 ЗоЗПП / ст. 494 ГК РФ)
            </label>
            <textarea
              rows={3}
              value={settings.returnPolicySummary}
              onChange={(e) =>
                onUpdateField("returnPolicySummary", e.target.value)
              }
              className="w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] p-3 text-sm text-[#0F172A]"
            />
          </div>
        </div>

        <aside className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs sm:text-sm leading-relaxed text-amber-950 space-y-1.5">
          <div className="font-bold">
            Памятка по требованиям законодательства РФ (Роскомнадзор, 152-ФЗ, ЗоЗПП, ЕРИР):
          </div>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              Впишите реальные ИНН, ОГРНИП/ОГРН и ФИО/наименование владельца в поля выше перед публикацией в интернет.
            </li>
            <li>
              Перед запуском продакшен-домена подайте уведомление об обработке ПДн в Роскомнадзор и разместите сервер/БД на территории РФ (ч. 5 ст. 18 152-ФЗ) с SSL-сертификатом.
            </li>
            <li>
              Чекбокс согласия в калькуляторе не заполнен по умолчанию, аналитические cookie отключены до выбора пользователя, а ссылки на Политику, Согласие и Оферту доступны со всех страниц.
            </li>
          </ul>
        </aside>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={onSave}
            className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#E11D48] px-6 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#BE123C] disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? "Сохраняем..." : "Сохранить настройки"}</span>
          </button>
        </div>
      </section>

      <section className="rounded-3xl border border-[#E7E0D6] bg-white p-5 sm:p-7 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-dashed border-[#E7E0D6] pb-3">
          <div className="flex items-center gap-2">
            <TicketPercent className="h-5 w-5 text-[#0F766E]" />
            <div>
              <h3 className="font-display text-base sm:text-lg font-extrabold text-[#0F172A]">
                Промокоды для корзины (/checkout)
              </h3>
              <p className="text-xs text-[#475569]">
                Скидки по коду пересчитываются на сервере при проверке и отправке заказа.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onAddPromo}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-4 py-2 text-xs font-bold text-[#0F172A] hover:border-[#0F172A]"
            >
              <Plus className="h-4 w-4" />
              <span>Добавить промокод</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={onSavePromos}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-sm disabled:opacity-50 ${
                promosDirty
                  ? "bg-[#E11D48] hover:bg-[#BE123C]"
                  : "bg-[#0F172A] hover:bg-[#E11D48]"
              }`}
            >
              <Save className="h-4 w-4" />
              <span>{saving ? "Сохраняем..." : "Сохранить промокоды"}</span>
            </button>
          </div>
        </div>

        {promos.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-[#E7E0D6] bg-[#FAF7F2] p-4 text-xs text-[#475569]">
            Промокодов пока нет. Нажмите «Добавить промокод», чтобы создать скидку.
          </p>
        ) : (
          <div className="space-y-3">
            {promos.map((promo) => (
              <div
                key={promo.id}
                className="grid grid-cols-1 gap-3 rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 sm:grid-cols-12 sm:items-end"
              >
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-bold text-[#475569]">
                    Код (латиница/цифры)
                  </label>
                  <input
                    type="text"
                    value={promo.code}
                    onChange={(e) =>
                      onUpdatePromo(
                        promo.id,
                        "code",
                        e.target.value.toUpperCase()
                      )
                    }
                    className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3 font-mono-num text-sm font-bold uppercase text-[#0F172A]"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-bold text-[#475569]">
                    Описание акции
                  </label>
                  <input
                    type="text"
                    value={promo.label}
                    onChange={(e) =>
                      onUpdatePromo(promo.id, "label", e.target.value)
                    }
                    className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3 text-sm text-[#0F172A]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-[#475569]">
                    Тип скидки
                  </label>
                  <select
                    value={promo.discountType}
                    onChange={(e) =>
                      onUpdatePromo(
                        promo.id,
                        "discountType",
                        e.target.value === "fixed" ? "fixed" : "percent"
                      )
                    }
                    className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-2.5 text-sm font-semibold text-[#0F172A]"
                  >
                    <option value="percent">% от суммы</option>
                    <option value="fixed">Фикс. в ₽</option>
                  </select>
                </div>
                <div className="sm:col-span-1">
                  <label className="mb-1 block text-xs font-bold text-[#475569]">
                    Размер
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={promo.discountType === "percent" ? 80 : 50000}
                    value={promo.value}
                    onChange={(e) =>
                      onUpdatePromo(
                        promo.id,
                        "value",
                        Number.parseInt(e.target.value, 10) || 1
                      )
                    }
                    className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-2.5 font-mono-num text-sm font-bold text-[#E11D48]"
                  />
                </div>
                <div className="sm:col-span-1">
                  <label className="mb-1 block text-xs font-bold text-[#475569]">
                    От ₽
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={promo.minOrderTotal ?? 0}
                    onChange={(e) =>
                      onUpdatePromo(
                        promo.id,
                        "minOrderTotal",
                        Math.max(0, Number.parseInt(e.target.value, 10) || 0)
                      )
                    }
                    className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-2.5 font-mono-num text-sm text-[#0F172A]"
                  />
                </div>
                <div className="sm:col-span-2 flex items-center justify-between gap-2">
                  <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-xs font-bold text-[#0F172A]">
                    <input
                      type="checkbox"
                      checked={promo.active}
                      onChange={(e) =>
                        onUpdatePromo(promo.id, "active", e.target.checked)
                      }
                      className="h-5 w-5 accent-[#0F766E]"
                    />
                    <span>Активен</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => onDeletePromo(promo.id)}
                    aria-label={`Удалить промокод ${promo.code}`}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-rose-200 bg-white text-[#E11D48] hover:bg-[#E11D48] hover:text-white"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-3xl border border-[#E7E0D6] bg-white p-5 sm:p-6 shadow-xs flex flex-wrap items-start gap-3">
        <Bell
          className={`mt-0.5 h-5 w-5 shrink-0 ${
            telegramConfigured ? "text-[#0F766E]" : "text-[#FF6A00]"
          }`}
        />
        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="font-display text-sm sm:text-base font-extrabold text-[#0F172A]">
            Мгновенные уведомления о новых заказах в Telegram-бот:{" "}
            <span
              className={
                telegramConfigured ? "text-[#0F766E]" : "text-amber-700"
              }
            >
              {telegramConfigured ? "Подключены" : "Ожидают настройки переменных"}
            </span>
          </h3>
          <p className="text-xs sm:text-sm text-[#475569]">
            Сервер автоматически отправляет карточку нового заказа в рабочий
            чат, когда в переменных окружения Railway заданы{" "}
            <code className="rounded bg-[#FAF7F2] px-1.5 py-0.5 font-mono-num text-xs text-[#0F172A]">
              TELEGRAM_BOT_TOKEN
            </code>{" "}
            и{" "}
            <code className="rounded bg-[#FAF7F2] px-1.5 py-0.5 font-mono-num text-xs text-[#0F172A]">
              TELEGRAM_CHAT_ID
            </code>
            .
          </p>
        </div>
      </section>
    </div>
  );
}
