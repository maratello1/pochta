"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  LayoutTemplate,
  MessageSquareQuote,
  RotateCcw,
  Save,
  Share2,
  Sparkles,
  Trash2,
  Type,
} from "lucide-react";
import { AdminSaveBar } from "@/components/admin/AdminShared";
import {
  DEFAULT_STOREFRONT_LAYOUT,
  resolveStorefrontLayout,
} from "@/data/initial-data";
import type {
  CustomerReview,
  HeroLayoutConfig,
  HomepageSectionConfig,
  HomepageSectionId,
  ServiceItem,
  ShopSettings,
  SocialChannel,
  StorefrontLayoutConfig,
} from "@/types/cms";

interface AdminStructureTabProps {
  settings: ShopSettings;
  services: ServiceItem[];
  reviews: CustomerReview[];
  socials: SocialChannel[];
  saving: boolean;
  dirty: boolean;
  dirtyReviews: boolean;
  dirtySocials: boolean;
  onUpdateLayout: (nextLayout: StorefrontLayoutConfig) => void;
  onSave: () => void;
  onAddReview: () => void;
  onUpdateReview: <K extends keyof CustomerReview>(
    index: number,
    key: K,
    value: CustomerReview[K]
  ) => void;
  onMoveReview: (index: number, direction: "up" | "down") => void;
  onDeleteReview: (id: string) => void;
  onSaveReviews: () => void;
  onUpdateSocial: <K extends keyof SocialChannel>(
    index: number,
    key: K,
    value: SocialChannel[K]
  ) => void;
  onMoveSocial: (index: number, direction: "up" | "down") => void;
  onSaveSocials: () => void;
}

const SECTION_LABELS: Record<
  HomepageSectionId,
  { name: string; anchor: string; hint: string }
> = {
  services: {
    name: "Услуги студии печати",
    anchor: "#services",
    hint: "Каталог фотопечати с фильтрами, ценами и быстрым переходом в макет",
  },
  gift_finder: {
    name: "Подбор подарка и сертификаты",
    anchor: "#gift-finder",
    hint: "Умный помощник «Кому / Повод / Бюджет» и генератор подарочного сертификата",
  },
  calculator: {
    name: "Калькулятор и 3D-превью макета",
    anchor: "#calculator",
    hint: "Конструктор фото/надписи на кружке, футболке, дипломе + форма заказа",
  },
  portfolio: {
    name: "Портфолио выполненных работ",
    anchor: "#portfolio",
    hint: "Живые фотографии готовых заказов и фото витрины в ТРК «Галерея»",
  },
  catalog: {
    name: "Витрина готовых подарков в зале",
    anchor: "#catalog",
    hint: "Аниме, K-pop, блайндбоксы Skullpanda, канцелярия и азиатские сладости",
  },
  socials: {
    name: "Соцсети и отзывы покупателей",
    anchor: "#socials",
    hint: "YouTube Shorts, Telegram, карточки отзывов из Яндекс Карт и 2ГИС",
  },
};

/**
 * Owner-only visual structure & homepage layout builder:
 * controls section visibility, ordering, custom titles/badges, and Hero showcase copy/services.
 */
export function AdminStructureTab({
  settings,
  services,
  reviews,
  socials,
  saving,
  dirty,
  dirtyReviews,
  dirtySocials,
  onUpdateLayout,
  onSave,
  onAddReview,
  onUpdateReview,
  onMoveReview,
  onDeleteReview,
  onSaveReviews,
  onUpdateSocial,
  onMoveSocial,
  onSaveSocials,
}: AdminStructureTabProps) {
  const layout = useMemo(
    () => resolveStorefrontLayout(settings.layout),
    [settings.layout]
  );

  const [expandedId, setExpandedId] = useState<HomepageSectionId | null>(null);

  const activeServices = useMemo(
    () => services.filter((srv) => srv.active),
    [services]
  );

  function updateSections(nextSections: HomepageSectionConfig[]) {
    onUpdateLayout({ ...layout, sections: nextSections });
  }

  function updateHero(patch: Partial<HeroLayoutConfig>) {
    onUpdateLayout({
      ...layout,
      hero: { ...layout.hero, ...patch },
    });
  }

  function moveSection(index: number, direction: "up" | "down") {
    const target = direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= layout.sections.length) return;
    const next = [...layout.sections];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    updateSections(next);
  }

  function toggleSectionVisibility(id: HomepageSectionId) {
    updateSections(
      layout.sections.map((sec) =>
        sec.id === id ? { ...sec, visible: !sec.visible } : sec
      )
    );
  }

  function updateSectionField(
    id: HomepageSectionId,
    field: "badgeText" | "title" | "subtitle",
    value: string
  ) {
    updateSections(
      layout.sections.map((sec) =>
        sec.id === id ? { ...sec, [field]: value } : sec
      )
    );
  }

  function toggleHeroShowcaseService(serviceId: string) {
    const current = layout.hero.showcaseServiceIds;
    if (current.includes(serviceId)) {
      if (current.length <= 1) return;
      updateHero({
        showcaseServiceIds: current.filter((id) => id !== serviceId),
      });
      return;
    }
    if (current.length >= 4) {
      updateHero({
        showcaseServiceIds: [...current.slice(1), serviceId],
      });
      return;
    }
    updateHero({
      showcaseServiceIds: [...current, serviceId],
    });
  }

  const visibleCount = layout.sections.filter((sec) => sec.visible).length;

  return (
    <div className="space-y-6">
      <AdminSaveBar
        title={`Структура и блоки главной страницы (${visibleCount}/${layout.sections.length} показано)`}
        description="Включайте и отключайте разделы, меняйте их порядок стрелками ↑ / ↓, редактируйте заголовки и настройки первого экрана без единой строчки кода."
        saving={saving}
        dirty={dirty}
        saveLabel="Сохранить структуру на сайт"
        onSave={onSave}
      />

      <section className="rounded-3xl border border-[#E7E0D6] bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-dashed border-[#E7E0D6] pb-4">
          <div className="flex items-center gap-2.5">
            <LayoutTemplate className="h-5 w-5 shrink-0 text-[#E11D48]" />
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[#0F172A]">
                Порядок и видимость блоков главной страницы
              </h2>
              <p className="text-xs sm:text-sm text-[#475569]">
                Передвигайте блоки вверх/вниз или временно скрывайте сезонные разделы. Юридические реквизиты и контакты внизу (152-ФЗ) защищены и всегда остаются на месте.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              onUpdateLayout({
                hero: {
                  ...DEFAULT_STOREFRONT_LAYOUT.hero,
                  showcaseServiceIds: [
                    ...DEFAULT_STOREFRONT_LAYOUT.hero.showcaseServiceIds,
                  ],
                },
                sections: DEFAULT_STOREFRONT_LAYOUT.sections.map((s) => ({
                  ...s,
                })),
              })
            }
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 py-2 text-xs font-bold text-[#0F172A] hover:border-[#E11D48] hover:text-[#E11D48]"
          >
            <RotateCcw className="h-4 w-4 shrink-0" />
            <span>Стандартная структура</span>
          </button>
        </div>

        <div className="space-y-3">
          {layout.sections.map((sec, idx) => {
            const meta = SECTION_LABELS[sec.id];
            const isExpanded = expandedId === sec.id;
            return (
              <div
                key={sec.id}
                className={`rounded-2xl border p-4 transition-colors ${
                  sec.visible
                    ? "border-[#E7E0D6] bg-[#FAF7F2]"
                    : "border-slate-200 bg-slate-100/80 opacity-85"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white border border-[#E7E0D6] font-mono-num text-sm font-extrabold text-[#0F172A]">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-sm sm:text-base font-extrabold text-[#0F172A] break-words">
                          {meta.name}
                        </span>
                        <span className="rounded-md bg-white border border-[#E7E0D6] px-2 py-0.5 font-mono-num text-[11px] font-semibold text-[#64748B]">
                          {meta.anchor}
                        </span>
                      </div>
                      <p className="text-xs text-[#475569] break-words">
                        Заголовок на сайте: «{sec.title}»
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      id={`move-sec-up-${sec.id}`}
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveSection(idx, "up")}
                      aria-label={`Поднять блок «${meta.name}» выше`}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#E11D48] disabled:opacity-40"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>

                    <button
                      id={`move-sec-down-${sec.id}`}
                      type="button"
                      disabled={idx === layout.sections.length - 1}
                      onClick={() => moveSection(idx, "down")}
                      aria-label={`Опустить блок «${meta.name}» ниже`}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#E11D48] disabled:opacity-40"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>

                    <button
                      id={`toggle-sec-${sec.id}`}
                      type="button"
                      onClick={() => toggleSectionVisibility(sec.id)}
                      className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors ${
                        sec.visible
                          ? "border-emerald-300 bg-emerald-50 text-[#0F766E] hover:bg-emerald-100"
                          : "border-slate-300 bg-white text-[#475569] hover:border-[#0F172A]"
                      }`}
                    >
                      {sec.visible ? (
                        <>
                          <Eye className="h-4 w-4 shrink-0" />
                          <span>Показан</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-4 w-4 shrink-0" />
                          <span>Скрыт</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedId(isExpanded ? null : sec.id)
                      }
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] hover:border-[#0284C7] hover:text-[#0284C7]"
                    >
                      <Type className="h-4 w-4 shrink-0" />
                      <span>Тексты</span>
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4 shrink-0" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0" />
                      )}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="mt-4 grid grid-cols-1 gap-3 border-t border-dashed border-[#E7E0D6] pt-4 md:grid-cols-12">
                    <div className="md:col-span-4">
                      <label className="mb-1 block text-xs font-bold text-[#0F172A]">
                        Надзаголовок-бейдж
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={sec.badgeText}
                        onChange={(e) =>
                          updateSectionField(sec.id, "badgeText", e.target.value)
                        }
                        className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3 text-xs sm:text-sm font-semibold text-[#0F172A]"
                      />
                    </div>

                    <div className="md:col-span-8">
                      <label className="mb-1 block text-xs font-bold text-[#0F172A]">
                        Главный заголовок блока (H2)
                      </label>
                      <input
                        type="text"
                        maxLength={140}
                        value={sec.title}
                        onChange={(e) =>
                          updateSectionField(sec.id, "title", e.target.value)
                        }
                        className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3 text-xs sm:text-sm font-bold text-[#0F172A]"
                      />
                    </div>

                    <div className="md:col-span-12">
                      <label className="mb-1 block text-xs font-bold text-[#0F172A]">
                        Описание под заголовком ({meta.hint})
                      </label>
                      <textarea
                        rows={2}
                        maxLength={340}
                        value={sec.subtitle}
                        onChange={(e) =>
                          updateSectionField(sec.id, "subtitle", e.target.value)
                        }
                        className="w-full rounded-xl border border-[#E7E0D6] bg-white p-3 text-xs sm:text-sm text-[#0F172A]"
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="rounded-3xl border border-[#E7E0D6] bg-white p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex items-center gap-2.5 border-b border-dashed border-[#E7E0D6] pb-3">
          <Sparkles className="h-5 w-5 shrink-0 text-[#FF6A00]" />
          <div>
            <h2 className="font-display text-base sm:text-lg font-extrabold text-[#0F172A]">
              Настройка первого экрана (Hero-витрина)
            </h2>
            <p className="text-xs sm:text-sm text-[#475569]">
              Тексты главного экрана, кнопки действий и 4 флагманские услуги в декоративной почтовой рамке.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-4">
            <label
              htmlFor="hero-badge-top"
              className="mb-1 block text-xs font-bold text-[#0F172A]"
            >
              Почтовый индекс-бейдж
            </label>
            <input
              id="hero-badge-top"
              type="text"
              maxLength={60}
              value={layout.hero.badgeTop}
              onChange={(e) => updateHero({ badgeTop: e.target.value })}
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 font-mono-num text-xs sm:text-sm font-bold text-[#0F172A]"
            />
          </div>

          <div className="md:col-span-5">
            <label
              htmlFor="hero-title-main"
              className="mb-1 block text-xs font-bold text-[#0F172A]"
            >
              Главный заголовок H1 (основная часть)
            </label>
            <input
              id="hero-title-main"
              type="text"
              maxLength={120}
              value={layout.hero.titleMain}
              onChange={(e) => updateHero({ titleMain: e.target.value })}
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 text-xs sm:text-sm font-bold text-[#0F172A]"
            />
          </div>

          <div className="md:col-span-3">
            <label
              htmlFor="hero-title-accent"
              className="mb-1 block text-xs font-bold text-[#E11D48]"
            >
              Акцент цветом в конце H1
            </label>
            <input
              id="hero-title-accent"
              type="text"
              maxLength={60}
              value={layout.hero.titleAccent}
              onChange={(e) => updateHero({ titleAccent: e.target.value })}
              className="min-h-[44px] w-full rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs sm:text-sm font-extrabold text-[#E11D48]"
            />
          </div>

          <div className="md:col-span-8">
            <label
              htmlFor="hero-subtitle"
              className="mb-1 block text-xs font-bold text-[#0F172A]"
            >
              Описание под главным заголовком
            </label>
            <textarea
              id="hero-subtitle"
              rows={2}
              maxLength={320}
              value={layout.hero.subtitle}
              onChange={(e) => updateHero({ subtitle: e.target.value })}
              className="w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] p-3 text-xs sm:text-sm text-[#0F172A]"
            />
          </div>

          <div className="md:col-span-4 space-y-3">
            <div>
              <label
                htmlFor="hero-primary-cta"
                className="mb-1 block text-xs font-bold text-[#0F172A]"
              >
                Текст главной красной кнопки
              </label>
              <input
                id="hero-primary-cta"
                type="text"
                maxLength={60}
                value={layout.hero.primaryCtaText}
                onChange={(e) => updateHero({ primaryCtaText: e.target.value })}
                className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 text-xs sm:text-sm font-bold text-[#0F172A]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-xs font-bold text-[#0F172A]">
                <input
                  type="checkbox"
                  checked={layout.hero.secondaryCtaVisible}
                  onChange={(e) =>
                    updateHero({ secondaryCtaVisible: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#0F172A]"
                />
                <span>Показывать кнопку «Менеджер {settings.telegramManagerHandle}»</span>
              </label>
              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-xs font-bold text-[#0369A1]">
                <input
                  type="checkbox"
                  checked={layout.hero.expressCtaVisible}
                  onChange={(e) =>
                    updateHero({ expressCtaVisible: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#0284C7]"
                />
                <span>Показывать кнопку «Экспресс к ПВЗ Ozon»</span>
              </label>
            </div>
          </div>
        </div>

        <div className="space-y-2.5 border-t border-dashed border-[#E7E0D6] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-bold text-[#0F172A]">
              Услуги в интерактивной рамке первого экрана (выбрано{" "}
              {layout.hero.showcaseServiceIds.length} из 4)
            </span>
            <span className="text-xs text-[#64748B]">
              Можно выбрать от 1 до 4 активных услуг
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {activeServices.map((srv) => {
              const selected = layout.hero.showcaseServiceIds.includes(srv.id);
              return (
                <button
                  key={srv.id}
                  type="button"
                  onClick={() => toggleHeroShowcaseService(srv.id)}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors ${
                    selected
                      ? "border-[#E11D48] bg-[#E11D48] text-white"
                      : "border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#E11D48]"
                  }`}
                >
                  <span>{srv.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <AdminSaveBar
        title="Готовы применить новую структуру?"
        description="Изменения порядка, видимости блоков и Hero сразу вступят в силу на главной странице."
        saving={saving}
        dirty={dirty}
        saveLabel="Сохранить структуру на сайт"
        onSave={onSave}
      />

      <section className="rounded-3xl border border-[#E7E0D6] bg-white p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex items-center gap-2.5 border-b border-dashed border-[#E7E0D6] pb-3">
          <MessageSquareQuote className="h-5 w-5 shrink-0 text-[#0F766E]" />
          <div>
            <h2 className="font-display text-base sm:text-lg font-extrabold text-[#0F172A]">
              Отзывы покупателей на главной ({reviews.length})
            </h2>
            <p className="text-xs sm:text-sm text-[#475569]">
              Добавляйте свежие отзывы из Яндекс Карт, 2ГИС или Telegram и меняйте их порядок стрелками.
            </p>
          </div>
        </div>

        <AdminSaveBar
          title={`Карточки отзывов (${reviews.length})`}
          description="Отображаются в блоке «Соцсети и отзывы» на главной странице."
          saving={saving}
          dirty={dirtyReviews}
          saveLabel="Сохранить отзывы"
          onSave={onSaveReviews}
          addLabel="Добавить отзыв"
          onAdd={onAddReview}
        />

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {reviews.map((rev, idx) => (
            <div
              key={rev.id}
              className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-lg border border-[#E7E0D6] bg-white px-2.5 py-1 font-mono-num text-xs font-extrabold text-[#0F172A]">
                  #{idx + 1} · {rev.rating}★
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMoveReview(idx, "up")}
                    aria-label={`Поднять отзыв ${rev.author} выше`}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#E11D48] disabled:opacity-40"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === reviews.length - 1}
                    onClick={() => onMoveReview(idx, "down")}
                    aria-label={`Опустить отзыв ${rev.author} ниже`}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#E11D48] disabled:opacity-40"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteReview(rev.id)}
                    aria-label={`Удалить отзыв ${rev.author}`}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-rose-200 bg-white px-3 text-xs font-bold text-[#E11D48] hover:bg-[#E11D48] hover:text-white transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Удалить</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                <input
                  type="text"
                  value={rev.author}
                  placeholder="Имя покупателя"
                  aria-label={`Автор отзыва ${rev.id}`}
                  onChange={(e) => onUpdateReview(idx, "author", e.target.value)}
                  className="min-h-[44px] rounded-xl border border-[#E7E0D6] bg-white px-3 text-sm font-bold text-[#0F172A] sm:col-span-6"
                />
                <input
                  type="text"
                  value={rev.source}
                  placeholder="Площадка (Яндекс Карты / 2ГИС)"
                  aria-label={`Площадка отзыва ${rev.author}`}
                  onChange={(e) => onUpdateReview(idx, "source", e.target.value)}
                  className="min-h-[44px] rounded-xl border border-[#E7E0D6] bg-white px-3 text-xs font-semibold text-[#0F766E] sm:col-span-4"
                />
                <select
                  value={rev.rating}
                  aria-label={`Оценка отзыва ${rev.author}`}
                  onChange={(e) =>
                    onUpdateReview(
                      idx,
                      "rating",
                      Math.max(1, Math.min(5, Number.parseInt(e.target.value, 10) || 5))
                    )
                  }
                  className="min-h-[44px] rounded-xl border border-[#E7E0D6] bg-white px-2.5 font-mono-num text-xs font-bold text-[#0F172A] sm:col-span-2"
                >
                  <option value={5}>5 ★</option>
                  <option value={4}>4 ★</option>
                  <option value={3}>3 ★</option>
                  <option value={2}>2 ★</option>
                  <option value={1}>1 ★</option>
                </select>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <input
                  type="text"
                  value={rev.badge}
                  placeholder="Статус (Знаток города)"
                  aria-label={`Бейдж автора ${rev.author}`}
                  onChange={(e) => onUpdateReview(idx, "badge", e.target.value)}
                  className="min-h-[44px] rounded-xl border border-[#E7E0D6] bg-white px-3 text-xs text-[#0F172A]"
                />
                <input
                  type="text"
                  value={rev.date}
                  placeholder="Дата (10 нояб. 2025)"
                  aria-label={`Дата отзыва ${rev.author}`}
                  onChange={(e) => onUpdateReview(idx, "date", e.target.value)}
                  className="min-h-[44px] rounded-xl border border-[#E7E0D6] bg-white px-3 text-xs text-[#475569]"
                />
                <input
                  type="text"
                  value={rev.serviceTag}
                  placeholder="Тег товара / услуги"
                  aria-label={`Тег услуги отзыва ${rev.author}`}
                  onChange={(e) =>
                    onUpdateReview(idx, "serviceTag", e.target.value)
                  }
                  className="min-h-[44px] rounded-xl border border-[#E7E0D6] bg-white px-3 text-xs font-semibold text-[#E11D48]"
                />
              </div>

              <textarea
                rows={2}
                value={rev.text}
                placeholder="Текст отзыва..."
                aria-label={`Текст отзыва ${rev.author}`}
                onChange={(e) => onUpdateReview(idx, "text", e.target.value)}
                className="w-full rounded-xl border border-[#E7E0D6] bg-white p-3 text-xs text-[#0F172A]"
              />
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-3xl border border-[#E7E0D6] bg-white p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-dashed border-[#E7E0D6] pb-3">
          <div className="flex items-center gap-2.5">
            <Share2 className="h-5 w-5 shrink-0 text-[#0284C7]" />
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[#0F172A]">
                Карточки соцсетей и каналов ({socials.length})
              </h2>
              <p className="text-xs sm:text-sm text-[#475569]">
                Редактируйте ссылки, счётчики подписчиков, описания и порядок отображения площадок.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={onSaveSocials}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-sm disabled:opacity-50 ${
              dirtySocials
                ? "bg-[#E11D48] hover:bg-[#BE123C]"
                : "bg-[#0F172A] hover:bg-[#E11D48]"
            }`}
          >
            <Save className="h-4 w-4" />
            <span>{saving ? "Сохраняем..." : "Сохранить соцсети"}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {socials.map((chan, idx) => (
            <div
              key={chan.id}
              className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-lg bg-[#0F172A] px-2.5 py-1 text-xs font-bold text-white">
                  #{idx + 1} · {chan.platform}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMoveSocial(idx, "up")}
                    aria-label={`Поднять площадку ${chan.title} выше`}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#E11D48] disabled:opacity-40"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === socials.length - 1}
                    onClick={() => onMoveSocial(idx, "down")}
                    aria-label={`Опустить площадку ${chan.title} ниже`}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#E11D48] disabled:opacity-40"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  value={chan.title}
                  placeholder="Заголовок карточки"
                  aria-label={`Название площадки ${chan.id}`}
                  onChange={(e) => onUpdateSocial(idx, "title", e.target.value)}
                  className="min-h-[44px] rounded-xl border border-[#E7E0D6] bg-white px-3 text-sm font-bold text-[#0F172A]"
                />
                <input
                  type="text"
                  value={chan.handle}
                  placeholder="@pochtaradosti"
                  aria-label={`Handle площадки ${chan.id}`}
                  onChange={(e) => onUpdateSocial(idx, "handle", e.target.value)}
                  className="min-h-[44px] rounded-xl border border-[#E7E0D6] bg-white px-3 font-mono-num text-xs font-semibold text-[#E11D48]"
                />
                <input
                  type="text"
                  value={chan.subscribers}
                  placeholder="Аудитория / рейтинг"
                  aria-label={`Подписчики ${chan.id}`}
                  onChange={(e) =>
                    onUpdateSocial(idx, "subscribers", e.target.value)
                  }
                  className="min-h-[44px] rounded-xl border border-[#E7E0D6] bg-white px-3 text-xs font-bold text-[#0F172A]"
                />
                <input
                  type="text"
                  value={chan.metricsText}
                  placeholder="Подпись справа"
                  aria-label={`Метрика ${chan.id}`}
                  onChange={(e) =>
                    onUpdateSocial(idx, "metricsText", e.target.value)
                  }
                  className="min-h-[44px] rounded-xl border border-[#E7E0D6] bg-white px-3 text-xs text-[#475569]"
                />
              </div>

              <input
                type="url"
                value={chan.url}
                placeholder="https://..."
                aria-label={`Ссылка на площадку ${chan.id}`}
                onChange={(e) => onUpdateSocial(idx, "url", e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3 font-mono-num text-xs text-[#0284C7]"
              />

              <textarea
                rows={2}
                value={chan.description}
                aria-label={`Описание площадки ${chan.id}`}
                onChange={(e) =>
                  onUpdateSocial(idx, "description", e.target.value)
                }
                className="w-full rounded-xl border border-[#E7E0D6] bg-white p-3 text-xs text-[#0F172A]"
              />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
