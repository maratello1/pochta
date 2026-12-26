"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Award,
  BarChart3,
  Bell,
  CheckCircle2,
  RefreshCw,
  Search,
  Send,
  TicketPercent,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { formatRub } from "@/lib/catalog";
import type { OutboxEventRow, StockWaitlistEntry } from "@/types/cms";

interface AdminAnalyticsReport {
  days: number;
  funnel: {
    views: number;
    addToCart: number;
    beginCheckout: number;
    orders: number;
    viewToCartPct: number;
    cartToCheckoutPct: number;
    checkoutToOrderPct: number;
    totalConversionPct: number;
  };
  dailyRevenue: Array<{
    date: string;
    label: string;
    ordersCount: number;
    revenueRub: number;
  }>;
  topViewed: Array<{
    itemKind: string;
    itemId: string;
    itemTitle: string;
    views: number;
  }>;
  topOrdered: Array<{
    itemId: string;
    title: string;
    units: number;
    revenueRub: number;
  }>;
  topSearches: Array<{
    queryText: string;
    searches: number;
    avgResults: number;
  }>;
  zeroResultSearches: Array<{
    queryText: string;
    searches: number;
    lastAt: string;
  }>;
  promoPerformance: Array<{
    code: string;
    ordersCount: number;
    discountTotalRub: number;
    revenueTotalRub: number;
  }>;
  loyaltyEconomy: {
    totalEarned: number;
    totalSpent: number;
    totalRefunded: number;
    activeLiability: number;
  };
  lowStockProducts: Array<{
    id: string;
    title: string;
    stockQty: number;
    inStock: boolean;
  }>;
  waitlist: StockWaitlistEntry[];
  outbox: OutboxEventRow[];
}

const OUTBOX_STATUS_BADGES: Record<
  OutboxEventRow["status"],
  { label: string; cls: string }
> = {
  sent: {
    label: "Отправлено",
    cls: "border-emerald-200 bg-emerald-50 text-[#0F766E]",
  },
  skipped: {
    label: "Без токена TG",
    cls: "border-amber-200 bg-amber-50 text-amber-800",
  },
  failed: {
    label: "Ошибка",
    cls: "border-rose-200 bg-rose-50 text-[#E11D48]",
  },
  pending: {
    label: "В очереди",
    cls: "border-sky-200 bg-sky-50 text-[#0369A1]",
  },
};

/**
 * Owner-only e-commerce business intelligence tab showing conversion funnel, daily revenue,
 * top demand & zero-result searches, promo ROI, loyalty liabilities, low stock, waitlist, and outbox.
 */
export function AdminAnalyticsTab() {
  const [days, setDays] = useState<7 | 14 | 30>(14);
  const [report, setReport] = useState<AdminAnalyticsReport | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadReport = useCallback(async (rangeDays: number) => {
    try {
      const res = await fetch(`/api/admin/analytics?days=${rangeDays}`, {
        cache: "no-store",
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        report?: AdminAnalyticsReport;
        error?: string;
      };
      if (!res.ok || !payload.report) {
        setError(payload.error || "Не удалось загрузить аналитику магазина.");
        return;
      }
      setError(null);
      setReport(payload.report);
    } catch {
      setError("Сетевая ошибка при загрузке отчёта аналитики.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch(`/api/admin/analytics?days=${days}`, { cache: "no-store" })
      .then((res) =>
        res.json().then((payload: {
          ok?: boolean;
          report?: AdminAnalyticsReport;
          error?: string;
        }) => ({ ok: res.ok, payload }))
      )
      .then(({ ok, payload }) => {
        if (!active) return;
        if (!ok || !payload.report) {
          setError(payload.error || "Не удалось загрузить аналитику магазина.");
          return;
        }
        setError(null);
        setReport(payload.report);
      })
      .catch(() => {
        if (active) {
          setError("Сетевая ошибка при загрузке отчёта аналитики.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [days]);

  async function handleToggleWaitlistNotified(entry: StockWaitlistEntry) {
    setBusyId(entry.id);
    setToast(null);
    try {
      const res = await fetch("/api/waitlist", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: entry.id, notified: !entry.notified }),
      });
      if (!res.ok) {
        setToast("Не удалось обновить статус заявки ожидания.");
        return;
      }
      setReport((prev) =>
        prev
          ? {
              ...prev,
              waitlist: prev.waitlist.map((w) =>
                w.id === entry.id ? { ...w, notified: !entry.notified } : w
              ),
            }
          : prev
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteWaitlist(id: string) {
    setBusyId(id);
    setToast(null);
    try {
      const res = await fetch(`/api/waitlist?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        setToast("Не удалось удалить запись листа ожидания.");
        return;
      }
      setReport((prev) =>
        prev
          ? {
              ...prev,
              waitlist: prev.waitlist.filter((w) => w.id !== id),
            }
          : prev
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleRetryOutbox(eventId: string) {
    setBusyId(eventId);
    setToast(null);
    try {
      const res = await fetch("/api/admin/analytics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "retry_outbox", eventId }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        event?: OutboxEventRow;
        error?: string;
      };
      if (!res.ok || !payload.event) {
        setToast(payload.error || "Повторная отправка не удалась.");
        return;
      }
      setReport((prev) =>
        prev
          ? {
              ...prev,
              outbox: prev.outbox.map((ev) =>
                ev.id === eventId ? payload.event! : ev
              ),
            }
          : prev
      );
      setToast(`Событие ${eventId} обновлено (${payload.event.status}).`);
    } finally {
      setBusyId(null);
    }
  }

  const maxDailyRevenue = Math.max(
    1,
    ...(report?.dailyRevenue.map((d) => d.revenueRub) ?? [1])
  );
  const totalPeriodRevenue =
    report?.dailyRevenue.reduce((sum, d) => sum + d.revenueRub, 0) ?? 0;
  const totalPeriodOrders =
    report?.dailyRevenue.reduce((sum, d) => sum + d.ordersCount, 0) ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#E7E0D6] bg-white p-5 sm:p-6 shadow-sm">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-[#E11D48]">
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Только для владельца</span>
          </span>
          <h2 className="mt-1 font-display text-xl sm:text-2xl font-extrabold text-[#0F172A]">
            Аналитика продаж, поиска и лояльности
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {([7, 14, 30] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={`min-h-[44px] rounded-xl px-3.5 text-xs font-bold transition-colors ${
                days === d
                  ? "bg-[#0F172A] text-white"
                  : "border border-[#E7E0D6] bg-[#FAF7F2] text-[#475569] hover:border-[#0F766E]"
              }`}
            >
              {d} дней
            </button>
          ))}
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadReport(days)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-white px-3.5 text-xs font-bold text-[#0F172A] hover:border-[#0F766E] disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            <span>Обновить</span>
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-2xl border border-[#0F766E]/30 bg-emerald-50 px-4 py-3 text-xs font-bold text-[#0F766E]">
          {toast}
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-[#E11D48]">
          {error}
        </div>
      )}

      {loading && !report ? (
        <div className="rounded-3xl border border-[#E7E0D6] bg-white p-8 text-center text-sm text-[#475569]">
          Собираем аналитику SQLite…
        </div>
      ) : report ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#E7E0D6] bg-white p-4 space-y-1">
              <div className="text-xs font-bold text-[#64748B]">
                Просмотры карточек
              </div>
              <div className="font-mono-num text-2xl font-extrabold text-[#0F172A]">
                {report.funnel.views}
              </div>
              <div className="text-[11px] font-semibold text-[#0F766E]">
                В корзину: {report.funnel.viewToCartPct}%
              </div>
            </div>
            <div className="rounded-2xl border border-[#E7E0D6] bg-white p-4 space-y-1">
              <div className="text-xs font-bold text-[#64748B]">
                Добавления в корзину
              </div>
              <div className="font-mono-num text-2xl font-extrabold text-[#0F172A]">
                {report.funnel.addToCart}
              </div>
              <div className="text-[11px] font-semibold text-[#0F766E]">
                К чекауту: {report.funnel.cartToCheckoutPct}%
              </div>
            </div>
            <div className="rounded-2xl border border-[#E7E0D6] bg-white p-4 space-y-1">
              <div className="text-xs font-bold text-[#64748B]">
                Переходы к оформлению
              </div>
              <div className="font-mono-num text-2xl font-extrabold text-[#0F172A]">
                {report.funnel.beginCheckout}
              </div>
              <div className="text-[11px] font-semibold text-[#0F766E]">
                В заказ: {report.funnel.checkoutToOrderPct}%
              </div>
            </div>
            <div className="rounded-2xl border border-[#E7E0D6] bg-white p-4 space-y-1">
              <div className="text-xs font-bold text-[#64748B]">
                Заказы за {report.days} дн.
              </div>
              <div className="font-mono-num text-2xl font-extrabold text-[#E11D48]">
                {report.funnel.orders}
              </div>
              <div className="text-[11px] font-semibold text-[#475569]">
                Общая конверсия: {report.funnel.totalConversionPct}%
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-[#E7E0D6] bg-white p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-display text-lg font-extrabold text-[#0F172A] inline-flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-[#E11D48]" />
                <span>Выручка по дням</span>
              </h3>
              <div className="font-mono-num text-sm font-extrabold text-[#0F172A]">
                {formatRub(totalPeriodRevenue)} · {totalPeriodOrders} заказов
              </div>
            </div>
            <div
              className="grid items-end gap-1.5 h-36 pt-4"
              style={{
                gridTemplateColumns: `repeat(${Math.max(1, report.dailyRevenue.length)}, minmax(0, 1fr))`,
              }}
            >
              {report.dailyRevenue.map((day) => {
                const heightPct =
                  day.revenueRub > 0
                    ? Math.max(10, Math.round((day.revenueRub / maxDailyRevenue) * 100))
                    : 4;
                return (
                  <div
                    key={day.date}
                    className="flex h-full flex-col items-center justify-end gap-1 min-w-0"
                    title={`${day.label}: ${formatRub(day.revenueRub)} (${day.ordersCount} шт.)`}
                  >
                    <div
                      className={`w-full rounded-t-md transition-[height,background-color] ${
                        day.revenueRub > 0 ? "bg-[#E11D48]" : "bg-[#E7E0D6]"
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                    <span className="truncate max-w-full font-mono-num text-[9px] font-semibold text-[#64748B]">
                      {day.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-3xl border border-[#E7E0D6] bg-white p-5 shadow-sm space-y-3">
              <h3 className="font-display text-base font-extrabold text-[#0F172A]">
                Топ просмотров ({report.days} дн.)
              </h3>
              {report.topViewed.length === 0 ? (
                <p className="text-xs text-[#64748B]">
                  Просмотры появятся по мере посещений карточек товаров и услуг.
                </p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {report.topViewed.map((item) => (
                    <li
                      key={`${item.itemKind}:${item.itemId}`}
                      className="flex items-center justify-between gap-2 border-b border-dashed border-[#E7E0D6] pb-1.5 last:border-b-0 last:pb-0"
                    >
                      <span className="font-semibold text-[#0F172A] break-words min-w-0">
                        {item.itemTitle}
                      </span>
                      <span className="shrink-0 font-mono-num font-bold text-[#0F766E]">
                        {item.views} просм.
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-3xl border border-[#E7E0D6] bg-white p-5 shadow-sm space-y-3">
              <h3 className="font-display text-base font-extrabold text-[#0F172A]">
                Лидеры продаж (по позициям)
              </h3>
              {report.topOrdered.length === 0 ? (
                <p className="text-xs text-[#64748B]">
                  Позиции появятся после первых оформленных заказов.
                </p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {report.topOrdered.map((item) => (
                    <li
                      key={item.itemId}
                      className="flex items-center justify-between gap-2 border-b border-dashed border-[#E7E0D6] pb-1.5 last:border-b-0 last:pb-0"
                    >
                      <span className="font-semibold text-[#0F172A] break-words min-w-0">
                        {item.title}
                      </span>
                      <span className="shrink-0 font-mono-num font-bold text-[#E11D48]">
                        {item.units} шт. · {formatRub(item.revenueRub)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-3xl border border-[#E7E0D6] bg-white p-5 shadow-sm space-y-3">
              <h3 className="font-display text-base font-extrabold text-[#0F172A] inline-flex items-center gap-2">
                <Search className="h-4 w-4 text-[#0F766E]" />
                <span>Популярные поисковые запросы</span>
              </h3>
              {report.topSearches.length === 0 ? (
                <p className="text-xs text-[#64748B]">Поисковых запросов пока нет.</p>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {report.topSearches.map((q) => (
                    <li
                      key={q.queryText}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#FAF7F2] px-3 py-2"
                    >
                      <span className="font-semibold text-[#0F172A] break-words">
                        «{q.queryText}»
                      </span>
                      <span className="shrink-0 font-mono-num text-[#475569]">
                        {q.searches}× · ~{q.avgResults} рез.
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-3xl border border-amber-200 bg-amber-50/40 p-5 shadow-sm space-y-3">
              <h3 className="font-display text-base font-extrabold text-[#0F172A] inline-flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                <span>Запросы без результатов (точки роста ассортимента)</span>
              </h3>
              {report.zeroResultSearches.length === 0 ? (
                <p className="text-xs text-[#0F766E] font-semibold">
                  Пустых поисковых запросов за период нет — каталог покрывает спрос.
                </p>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {report.zeroResultSearches.map((q) => (
                    <li
                      key={q.queryText}
                      className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-white px-3 py-2"
                    >
                      <span className="font-bold text-[#0F172A] break-words">
                        «{q.queryText}»
                      </span>
                      <span className="shrink-0 font-mono-num text-amber-800">
                        {q.searches}× · {q.lastAt.slice(0, 10)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-3xl border border-[#E7E0D6] bg-white p-5 shadow-sm space-y-3">
              <h3 className="font-display text-base font-extrabold text-[#0F172A] inline-flex items-center gap-2">
                <TicketPercent className="h-4 w-4 text-[#E11D48]" />
                <span>Эффективность промокодов</span>
              </h3>
              {report.promoPerformance.length === 0 ? (
                <p className="text-xs text-[#64748B]">
                  Промокоды в заказах ещё не применялись.
                </p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {report.promoPerformance.map((p) => (
                    <li
                      key={p.code}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FAF7F2] px-3 py-2"
                    >
                      <span className="font-mono-num font-extrabold text-[#0F172A]">
                        {p.code} ({p.ordersCount})
                      </span>
                      <span className="font-mono-num text-[#475569]">
                        Скидка −{formatRub(p.discountTotalRub)} · Выручка{" "}
                        <strong className="text-[#0F766E]">
                          {formatRub(p.revenueTotalRub)}
                        </strong>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-3xl border border-[#E7E0D6] bg-white p-5 shadow-sm space-y-3">
              <h3 className="font-display text-base font-extrabold text-[#0F172A] inline-flex items-center gap-2">
                <Award className="h-4 w-4 text-[#F59E0B]" />
                <span>Экономика бонусной программы</span>
              </h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-[#FAF7F2] p-3">
                  <div className="text-[#64748B]">Начислено</div>
                  <div className="font-mono-num text-lg font-extrabold text-[#0F766E]">
                    +{report.loyaltyEconomy.totalEarned} Б
                  </div>
                </div>
                <div className="rounded-xl bg-[#FAF7F2] p-3">
                  <div className="text-[#64748B]">Списано</div>
                  <div className="font-mono-num text-lg font-extrabold text-[#E11D48]">
                    −{report.loyaltyEconomy.totalSpent} Б
                  </div>
                </div>
                <div className="rounded-xl bg-[#FAF7F2] p-3">
                  <div className="text-[#64748B]">Возвраты отмен</div>
                  <div className="font-mono-num text-lg font-extrabold text-[#0F172A]">
                    {report.loyaltyEconomy.totalRefunded} Б
                  </div>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                  <div className="text-[#0F766E] font-bold">Активный баланс</div>
                  <div className="font-mono-num text-lg font-extrabold text-[#0F766E]">
                    {report.loyaltyEconomy.activeLiability} Б
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-[#E7E0D6] bg-white p-5 shadow-sm space-y-4">
            <h3 className="font-display text-base font-extrabold text-[#0F172A] inline-flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#E11D48]" />
              <span>Малые остатки и лист ожидания ({report.waitlist.length})</span>
            </h3>

            {report.lowStockProducts.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {report.lowStockProducts.map((p) => (
                  <span
                    key={p.id}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
                      p.stockQty <= 0 || !p.inStock
                        ? "border-rose-200 bg-rose-50 text-[#E11D48]"
                        : "border-amber-200 bg-amber-50 text-amber-800"
                    }`}
                  >
                    <span>{p.title}:</span>
                    <span className="font-mono-num">{p.stockQty} шт.</span>
                  </span>
                ))}
              </div>
            )}

            {report.waitlist.length === 0 ? (
              <p className="text-xs text-[#64748B]">
                Подписок «Сообщить о поступлении» пока нет.
              </p>
            ) : (
              <div className="space-y-2">
                {report.waitlist.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] px-4 py-2.5 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-bold text-[#0F172A] break-words">
                        {entry.productTitle} — {entry.customerName}
                      </div>
                      <div className="font-mono-num text-[#475569]">
                        {entry.contact} · {entry.createdAt.slice(0, 10)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyId === entry.id}
                        onClick={() => void handleToggleWaitlistNotified(entry)}
                        className={`inline-flex min-h-[44px] items-center gap-1 rounded-xl px-3 text-xs font-bold ${
                          entry.notified
                            ? "border border-emerald-200 bg-emerald-50 text-[#0F766E]"
                            : "bg-[#0F172A] text-white hover:bg-[#0F766E]"
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>
                          {entry.notified ? "Уведомлён" : "Отметить уведомлённым"}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === entry.id}
                        onClick={() => void handleDeleteWaitlist(entry.id)}
                        aria-label={`Удалить заявку ожидания ${entry.id}`}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-[#E11D48] hover:bg-[#E11D48] hover:text-white"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-3xl border border-[#E7E0D6] bg-white p-5 shadow-sm space-y-3">
            <h3 className="font-display text-base font-extrabold text-[#0F172A] inline-flex items-center gap-2">
              <Send className="h-4 w-4 text-[#0284C7]" />
              <span>Очередь уведомлений Telegram (Transactional Outbox)</span>
            </h3>
            {report.outbox.length === 0 ? (
              <p className="text-xs text-[#64748B]">Очередь событий пока пуста.</p>
            ) : (
              <div className="space-y-2">
                {report.outbox.map((ev) => {
                  const badge = OUTBOX_STATUS_BADGES[ev.status];
                  return (
                    <div
                      key={ev.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] px-4 py-2.5 text-xs"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-num font-extrabold text-[#0F172A]">
                            {ev.orderId || ev.id}
                          </span>
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                          <span className="font-mono-num text-[#64748B]">
                            попыток: {ev.attempts}
                          </span>
                        </div>
                        {ev.lastError && (
                          <div className="text-[11px] text-[#E11D48] break-words">
                            {ev.lastError}
                          </div>
                        )}
                      </div>
                      {ev.status !== "sent" && (
                        <button
                          type="button"
                          disabled={busyId === ev.id}
                          onClick={() => void handleRetryOutbox(ev.id)}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0284C7] px-3.5 text-xs font-bold text-white hover:bg-[#0369A1] disabled:opacity-50"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Повторить</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
