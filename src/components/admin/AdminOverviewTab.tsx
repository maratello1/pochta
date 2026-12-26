"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Database,
  Download,
  HardDrive,
  Inbox,
  Printer,
  RotateCcw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Tag,
  Trash2,
  Upload,
} from "lucide-react";
import { AdminQrStandsSection } from "@/components/admin/AdminQrStandsSection";
import type { AdminTab } from "@/components/admin/AdminShared";
import type { AdminRole, StoreDatabase } from "@/types/cms";

interface DatabaseDiagnostics {
  engine: "sqlite-wal";
  sqliteVersion: string;
  journalMode: string;
  schemaVersion: string;
  fileName: string;
  dbBytes: number;
  walBytes: number;
  migratedFromJson: string | null;
  migratedAt: string | null;
  counts: {
    services: number;
    products: number;
    portfolio: number;
    orders: number;
    promos: number;
    auditLog: number;
  };
}

interface StorageStats {
  uploadsCount: number;
  uploadsBytes: number;
  mediaCount: number;
  mediaBytes: number;
  orphanUploadsCount: number;
  referencedUploadsCount: number;
  db?: DatabaseDiagnostics;
}

interface AdminOverviewTabProps {
  db: StoreDatabase;
  saving: boolean;
  actorRole?: AdminRole;
  onSwitchTab: (tab: AdminTab) => void;
  onExportJson: () => void;
  onImportJson?: (file: File) => Promise<void>;
  onResetDb: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
}

/**
 * Operational overview dashboard summarizing order pipeline, active catalog counts,
 * storefront settings health (152-FZ requisites), JSON backup export/import, and storage cleanup.
 */
export function AdminOverviewTab({
  db,
  saving,
  actorRole = "owner",
  onSwitchTab,
  onExportJson,
  onImportJson,
  onResetDb,
}: AdminOverviewTabProps) {
  const isOwner = actorRole === "owner";
  const canOpenServices = actorRole === "owner" || actorRole === "master";
  const canOpenProducts = actorRole === "owner" || actorRole === "cashier";
  const canOpenPortfolio = actorRole === "owner" || actorRole === "master";
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [storageStats, setStorageStats] = useState<StorageStats | null>(null);
  const [cleaningStorage, setCleaningStorage] = useState(false);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/storage", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { ok?: boolean; stats?: StorageStats } | null) => {
        if (!cancelled && payload?.ok && payload.stats) {
          setStorageStats(payload.stats);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [db.orders.length]);

  async function handleCleanupOrphans() {
    setCleaningStorage(true);
    setStorageNotice(null);
    try {
      const res = await fetch("/api/admin/storage", { method: "POST" });
      const payload = (await res.json()) as {
        ok?: boolean;
        deletedCount?: number;
        freedBytes?: number;
        stats?: StorageStats;
        error?: string;
      };
      if (!res.ok || !payload.ok) {
        setStorageNotice(payload.error || "Ошибка очистки файлов.");
        return;
      }
      if (payload.stats) setStorageStats(payload.stats);
      setStorageNotice(
        payload.deletedCount && payload.deletedCount > 0
          ? `Удалено неиспользуемых оригиналов: ${payload.deletedCount} (${formatBytes(payload.freedBytes ?? 0)})`
          : "Неиспользуемых файлов для печати не найдено."
      );
    } catch {
      setStorageNotice("Сетевая ошибка при очистке хранилища.");
    } finally {
      setCleaningStorage(false);
    }
  }
  const newOrdersCount = db.orders.filter((ord) => ord.status === "new").length;
  const printingOrdersCount = db.orders.filter(
    (ord) => ord.status === "printing"
  ).length;
  const readyOrdersCount = db.orders.filter(
    (ord) => ord.status === "ready"
  ).length;
  const totalOrdersRub = db.orders.reduce(
    (sum, ord) => sum + (Number.isFinite(ord.estimatedTotal) ? ord.estimatedTotal : 0),
    0
  );

  const activeServicesCount = db.services.filter((srv) => srv.active).length;
  const inStockCount = db.products.filter((p) => p.inStock).length;
  const outOfStockCount = db.products.length - inStockCount;

  const hasPlaceholderRequisites =
    db.settings.inn.includes("0000") ||
    db.settings.ogrn.includes("0000") ||
    db.settings.legalName.includes("Укажите");

  const analytics = useMemo(() => {
    let revenueDone = 0;
    let revenueInWork = 0;
    let promoOrdersCount = 0;
    const serviceHits = new Map<string, number>();

    for (const ord of db.orders) {
      const amount = Number.isFinite(ord.estimatedTotal) ? ord.estimatedTotal : 0;
      if (ord.status === "done") {
        revenueDone += amount;
      } else {
        revenueInWork += amount;
      }
      if (ord.promoCode) promoOrdersCount++;
      const label = ord.serviceTitle || "Заказ";
      serviceHits.set(label, (serviceHits.get(label) ?? 0) + (ord.quantity || 1));
    }

    const avgOrderRub =
      db.orders.length > 0 ? Math.round(totalOrdersRub / db.orders.length) : 0;
    const topServices = Array.from(serviceHits.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);

    return {
      revenueDone,
      revenueInWork,
      promoOrdersCount,
      avgOrderRub,
      topServices,
    };
  }, [db.orders, totalOrdersRub]);

  const recentAuditEntries = (db.auditLog ?? []).slice(0, 12);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onSwitchTab("orders")}
          className="rounded-2xl border border-[#E7E0D6] bg-white p-5 text-left shadow-xs transition-[border-color,box-shadow] hover:border-[#FF6A00] hover:shadow-md"
        >
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#64748B]">
            <span>Заявки с сайта</span>
            <Inbox className="h-4 w-4 text-[#FF6A00]" />
          </div>
          <div className="mt-2 font-mono-num text-3xl font-extrabold text-[#FF6A00]">
            {db.orders.length}{" "}
            <span className="text-sm font-bold text-[#0F172A]">
              ({newOrdersCount} новых)
            </span>
          </div>
          <p className="mt-1 text-xs text-[#475569]">
            В печати: {printingOrdersCount} · Готовы: {readyOrdersCount} · Сумма{" "}
            <strong className="text-[#0F172A]">
              {totalOrdersRub.toLocaleString("ru-RU")} ₽
            </strong>
          </p>
        </button>

        <button
          type="button"
          disabled={!canOpenServices}
          onClick={() => canOpenServices && onSwitchTab("services")}
          className="rounded-2xl border border-[#E7E0D6] bg-white p-5 text-left shadow-xs transition-[border-color,box-shadow] hover:border-[#E11D48] hover:shadow-md disabled:cursor-default disabled:hover:border-[#E7E0D6] disabled:hover:shadow-xs"
        >
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#64748B]">
            <span>Услуги печати</span>
            <Printer className="h-4 w-4 text-[#E11D48]" />
          </div>
          <div className="mt-2 font-mono-num text-3xl font-extrabold text-[#0F172A]">
            {activeServicesCount} / {db.services.length}
          </div>
          <p className="mt-1 text-xs text-[#475569]">
            Активных позиций в калькуляторе и на витрине
          </p>
        </button>

        <button
          type="button"
          disabled={!canOpenProducts}
          onClick={() => canOpenProducts && onSwitchTab("products")}
          className="rounded-2xl border border-[#E7E0D6] bg-white p-5 text-left shadow-xs transition-[border-color,box-shadow] hover:border-[#0F766E] hover:shadow-md disabled:cursor-default disabled:hover:border-[#E7E0D6] disabled:hover:shadow-xs"
        >
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#64748B]">
            <span>Товары в зале</span>
            <Tag className="h-4 w-4 text-[#0F766E]" />
          </div>
          <div className="mt-2 font-mono-num text-3xl font-extrabold text-[#0F766E]">
            {inStockCount} / {db.products.length}
          </div>
          <p className="mt-1 text-xs text-[#475569]">
            В наличии ({outOfStockCount} со статусом «Под запрос»)
          </p>
        </button>

        <button
          type="button"
          disabled={!canOpenPortfolio}
          onClick={() => canOpenPortfolio && onSwitchTab("portfolio")}
          className="rounded-2xl border border-[#E7E0D6] bg-white p-5 text-left shadow-xs transition-[border-color,box-shadow] hover:border-[#E11D48] hover:shadow-md disabled:cursor-default disabled:hover:border-[#E7E0D6] disabled:hover:shadow-xs"
        >
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#64748B]">
            <span>Портфолио работ</span>
            <ArrowRight className="h-4 w-4 text-[#E11D48]" />
          </div>
          <div className="mt-2 font-mono-num text-3xl font-extrabold text-[#E11D48]">
            {db.portfolio.length}
          </div>
          <p className="mt-1 text-xs text-[#475569]">
            Карточек в галерее выполненных заказов
          </p>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-3xl border border-[#E7E0D6] bg-white p-6 space-y-4 shadow-xs lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-extrabold text-[#0F172A]">
              Состояние витрины и 152-ФЗ
            </h2>
            {isOwner && (
              <button
                type="button"
                onClick={() => onSwitchTab("settings")}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 py-2 text-xs font-bold text-[#0F172A] hover:border-[#E11D48]"
              >
                <Settings className="h-4 w-4 text-[#E11D48]" />
                <span>Настроить реквизиты</span>
              </button>
            )}
          </div>

          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs sm:text-sm">
            <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-3.5">
              <dt className="text-xs font-semibold text-[#64748B]">
                Промо-баннер в шапке
              </dt>
              <dd className="mt-1 font-bold text-[#0F172A]">
                {db.settings.promoActive ? "Включён" : "Скрыт"} · Опт −
                {db.settings.discountPercent}%
              </dd>
            </div>
            <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-3.5">
              <dt className="text-xs font-semibold text-[#64748B]">
                Контакт и график
              </dt>
              <dd className="mt-1 font-bold text-[#0F172A]">
                {db.settings.phoneDisplay} · {db.settings.hours}
              </dd>
            </div>
          </dl>

          <div
            className={`flex items-start gap-2.5 rounded-2xl border p-3.5 text-xs sm:text-sm ${
              hasPlaceholderRequisites
                ? "border-amber-300 bg-amber-50 text-amber-950"
                : "border-emerald-300 bg-emerald-50 text-emerald-950"
            }`}
          >
            {hasPlaceholderRequisites ? (
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            ) : (
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
            )}
            <div>
              <div className="font-bold">
                {hasPlaceholderRequisites
                  ? "Проверьте ИНН / ОГРНИП в разделе «Настройки и 152-ФЗ»"
                  : "Юридические реквизиты заполнены"}
              </div>
              <p className="mt-0.5 text-xs opacity-90">
                {db.settings.legalForm} {db.settings.legalName} · ИНН{" "}
                {db.settings.inn}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-3xl border border-[#E7E0D6] bg-white p-6 space-y-4 shadow-xs lg:col-span-5">
          <h2 className="font-display text-lg font-extrabold text-[#0F172A]">
            Резервная копия и сброс
          </h2>
          {isOwner ? (
            <>
              <p className="text-xs sm:text-sm text-[#475569]">
                Скачайте горячий снимок <code className="font-mono-num">pochta.sqlite</code> или
                JSON-архив перед обновлением прайса, либо восстановите исходные данные студии.
              </p>

              <div className="flex flex-col gap-2.5">
                <a
                  href="/api/admin/backup?format=sqlite"
                  download
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#0D9488]"
                >
                  <Database className="h-4 w-4 shrink-0" />
                  <span>Скачать SQLite-бэкап (.sqlite)</span>
                </a>

                <button
                  type="button"
                  onClick={onExportJson}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#0284C7]"
                >
                  <Download className="h-4 w-4 shrink-0" />
                  <span>Экспорт базы в JSON</span>
                </button>

                {onImportJson && (
                  <>
                    <input
                      ref={importInputRef}
                      type="file"
                      accept="application/json,.json"
                      className="sr-only"
                      aria-label="Выбрать JSON файл резервной копии"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          void onImportJson(file);
                        }
                        if (importInputRef.current) {
                          importInputRef.current.value = "";
                        }
                      }}
                    />
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => importInputRef.current?.click()}
                      className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-4 py-2.5 text-sm font-bold text-[#0F172A] hover:border-[#0284C7] hover:text-[#0284C7] disabled:opacity-50"
                    >
                      <Upload className="h-4 w-4 shrink-0" />
                      <span>Импорт базы из JSON</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  disabled={saving}
                  onClick={onResetDb}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-sm font-bold text-[#E11D48] hover:bg-[#E11D48] hover:text-white disabled:opacity-50"
                >
                  <RotateCcw className="h-4 w-4 shrink-0" />
                  <span>Сбросить к исходным данным</span>
                </button>
              </div>
            </>
          ) : (
            <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 text-xs sm:text-sm text-[#475569]">
              Выгрузка SQLite/JSON бэкапов, импорт и сброс базы доступны только учётной записи владельца студии.
            </div>
          )}
        </div>
      </div>

      <section className="rounded-3xl border border-[#E7E0D6] bg-white p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-dashed border-[#E7E0D6] pb-3">
          <div className="flex items-center gap-2.5">
            <HardDrive className="h-5 w-5 shrink-0 text-[#0284C7]" />
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[#0F172A]">
                Безопасность и хранилище (300 DPI / Медиа)
              </h2>
              <p className="text-xs sm:text-sm text-[#475569]">
                Мониторинг загруженных файлов печати и очистка неиспользуемых исходников.
              </p>
            </div>
          </div>

          {isOwner && (
            <button
              type="button"
              disabled={cleaningStorage || !storageStats || storageStats.orphanUploadsCount === 0}
              onClick={() => void handleCleanupOrphans()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-4 py-2 text-xs sm:text-sm font-bold text-[#0F172A] hover:border-[#E11D48] hover:text-[#E11D48] disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4 shrink-0" />
              <span>
                {cleaningStorage
                  ? "Очистка..."
                  : `Очистить неиспользуемые исходники (${storageStats?.orphanUploadsCount ?? 0})`}
              </span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs sm:text-sm">
          <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-3.5">
            <div className="font-semibold text-[#64748B]">База данных SQLite (WAL)</div>
            {storageStats?.db ? (
              <>
                <div className="mt-1 font-mono-num text-base sm:text-lg font-extrabold text-[#0F172A]">
                  {formatBytes(storageStats.db.dbBytes + storageStats.db.walBytes)}
                </div>
                <div className="mt-1 text-[11px] font-medium leading-snug text-[#475569]">
                  SQLite {storageStats.db.sqliteVersion} · {storageStats.db.journalMode.toUpperCase()} ·{" "}
                  {storageStats.db.counts.orders} зак. · {storageStats.db.counts.services} усл. ·{" "}
                  {storageStats.db.counts.products} тов.
                </div>
              </>
            ) : (
              <div className="mt-1 font-mono-num text-lg font-extrabold text-[#0F172A]">
                Загрузка...
              </div>
            )}
          </div>
          <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-3.5">
            <div className="font-semibold text-[#64748B]">Оригиналы печати (300 DPI)</div>
            <div className="mt-1 font-mono-num text-lg font-extrabold text-[#0F172A]">
              {storageStats ? `${storageStats.uploadsCount} шт. · ${formatBytes(storageStats.uploadsBytes)}` : "Загрузка..."}
            </div>
          </div>
          <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-3.5">
            <div className="font-semibold text-[#64748B]">Фото витрины (Медиа)</div>
            <div className="mt-1 font-mono-num text-lg font-extrabold text-[#0F172A]">
              {storageStats ? `${storageStats.mediaCount} шт. · ${formatBytes(storageStats.mediaBytes)}` : "Загрузка..."}
            </div>
          </div>
          <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-3.5">
            <div className="font-semibold text-[#64748B]">Активная защита API</div>
            <div className="mt-1 flex items-center gap-1.5 font-bold text-[#0F766E]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>CSRF · HMAC jti · Magic Bytes</span>
            </div>
          </div>
        </div>

        {storageNotice && (
          <p role="status" className="text-xs sm:text-sm font-semibold text-[#0F766E]">
            {storageNotice}
          </p>
        )}
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-3xl border border-[#E7E0D6] bg-white p-6 shadow-xs space-y-4 lg:col-span-6">
          <div className="flex items-center gap-2.5 border-b border-dashed border-[#E7E0D6] pb-3">
            <BarChart3 className="h-5 w-5 shrink-0 text-[#0F766E]" />
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[#0F172A]">
                Аналитика студии (по заявкам)
              </h2>
              <p className="text-xs sm:text-sm text-[#475569]">
                Выручка по статусам, средний чек и популярные позиции заказов.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs sm:text-sm">
            <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-3.5">
              <div className="font-semibold text-[#64748B]">Выручка (Выданы)</div>
              <div className="mt-1 font-mono-num text-lg font-extrabold text-[#0F766E]">
                {analytics.revenueDone.toLocaleString("ru-RU")} ₽
              </div>
            </div>
            <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-3.5">
              <div className="font-semibold text-[#64748B]">В работе / Новые</div>
              <div className="mt-1 font-mono-num text-lg font-extrabold text-[#FF6A00]">
                {analytics.revenueInWork.toLocaleString("ru-RU")} ₽
              </div>
            </div>
            <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-3.5">
              <div className="font-semibold text-[#64748B]">Средний чек</div>
              <div className="mt-1 font-mono-num text-lg font-extrabold text-[#0F172A]">
                {analytics.avgOrderRub.toLocaleString("ru-RU")} ₽
              </div>
            </div>
            <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-3.5">
              <div className="font-semibold text-[#64748B]">Заказы с промокодом</div>
              <div className="mt-1 font-mono-num text-lg font-extrabold text-[#E11D48]">
                {analytics.promoOrdersCount} шт.
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-3.5 space-y-1.5">
            <div className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
              Топ-3 востребованных позиций
            </div>
            {analytics.topServices.length === 0 ? (
              <p className="text-xs text-[#64748B]">
                Пока нет оформленных заказов для расчёта топа.
              </p>
            ) : (
              <ul className="space-y-1 text-xs sm:text-sm">
                {analytics.topServices.map(([title, qty]) => (
                  <li
                    key={title}
                    className="flex items-center justify-between gap-2 font-medium text-[#0F172A]"
                  >
                    <span className="whitespace-normal break-words">{title}</span>
                    <span className="shrink-0 font-mono-num font-bold text-[#0F766E]">
                      {qty} шт.
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="rounded-3xl border border-[#E7E0D6] bg-white p-6 shadow-xs space-y-4 lg:col-span-6">
          <div className="flex items-center gap-2.5 border-b border-dashed border-[#E7E0D6] pb-3">
            <Activity className="h-5 w-5 shrink-0 text-[#E11D48]" />
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[#0F172A]">
                Журнал безопасности и действий
              </h2>
              <p className="text-xs sm:text-sm text-[#475569]">
                Последние события входа в /admin, сохранений CMS и очистки хранилища.
              </p>
            </div>
          </div>

          {recentAuditEntries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#E7E0D6] bg-[#FAF7F2] p-5 text-xs sm:text-sm text-[#64748B]">
              События появятся здесь после входа в админку и сохранения изменений.
            </div>
          ) : (
            <ul className="max-h-64 overflow-y-auto space-y-2 pr-1">
              {recentAuditEntries.map((ev) => {
                const isWarn = ev.action === "admin_login_fail" || ev.action === "cms_reset";
                let formattedAt = ev.at;
                try {
                  formattedAt = new Date(ev.at).toLocaleString("ru-RU", {
                    timeZone: "Europe/Moscow",
                    day: "2-digit",
                    month: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                  });
                } catch {
                  // Keep raw ISO string fallback
                }
                return (
                  <li
                    key={ev.id}
                    className="rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 py-2 text-xs space-y-0.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex rounded-md px-2 py-0.5 font-mono-num text-[11px] font-bold ${
                          isWarn
                            ? "bg-rose-100 text-[#E11D48]"
                            : "bg-emerald-50 text-[#0F766E]"
                        }`}
                      >
                        {ev.action}
                      </span>
                      <span className="font-mono-num text-[11px] text-[#64748B]">
                        {formattedAt} · {ev.ipMask}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-[#0F172A] break-words">
                      {ev.detail}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      <AdminQrStandsSection settings={db.settings} />
    </div>
  );
}
