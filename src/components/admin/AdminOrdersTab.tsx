"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  MessageCircle,
  MessageSquareText,
  Phone,
  Plus,
  Printer,
  Save,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import {
  AdminSaveBar,
  buildOrderStatusTemplate,
  buildOrderTelegramShareHref,
  buildOrderWhatsappHref,
  downloadDataUrlPhoto,
  normalizeTelHref,
  ORDER_STATUS_BADGES,
  ORDER_STATUS_LABELS,
  ORDER_TEMPLATE_PRESET_LABELS,
} from "@/components/admin/AdminShared";
import { formatRub } from "@/lib/catalog";
import { isSafeImageDataUrl } from "@/lib/mockup";
import type { OrderLead, OrderStatus } from "@/types/cms";

export interface ManualOrderInput {
  customerName: string;
  customerPhone: string;
  serviceTitle: string;
  variantLabel: string;
  quantity: number;
  estimatedTotal: number;
  customText: string;
  deliveryMethod: string;
  comment?: string;
  status: OrderStatus;
}

interface AdminOrdersTabProps {
  orders: OrderLead[];
  dirtyCommentIds?: Set<string>;
  whatsappUrl: string;
  shopName?: string;
  studioAddress?: string;
  studioHours?: string;
  saving: boolean;
  dirty: boolean;
  canDeleteOrder?: boolean;
  canDownloadOriginal?: boolean;
  onUpdateStatus: (orderId: string, status: OrderStatus) => void;
  onUpdateComment: (orderId: string, comment: string) => void;
  onSaveComment?: (orderId: string) => void;
  onCreateOrder: (input: ManualOrderInput) => Promise<boolean>;
  onDeleteOrder: (orderId: string) => void;
  onSave: () => void;
}

const STATUS_FILTER_TABS: Array<{ id: "all" | OrderStatus; label: string }> = [
  { id: "all", label: "Все заявки" },
  { id: "new", label: "Новые" },
  { id: "printing", label: "В печати" },
  { id: "ready", label: "Готовы к выдаче" },
  { id: "done", label: "Выданы" },
];

function escapeCsvCell(raw: string | number | undefined): string {
  const str = String(raw ?? "");
  const safe =
    (/^[\s\u0000-\u001F]*[=+\-@]|^[\t\r\n]/.test(str) &&
      !/^-\d+(\.\d+)?$/.test(str))
      ? `'${str}`
      : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Studio order dispatch tab with status filters, buyer contact links,
 * customer photo-mockup downloads for printing, CSV export, printable workshop tickets, and status updates.
 */
export function AdminOrdersTab({
  orders,
  dirtyCommentIds,
  whatsappUrl,
  shopName,
  studioAddress,
  studioHours,
  saving,
  dirty,
  canDeleteOrder = true,
  canDownloadOriginal = true,
  onUpdateStatus,
  onUpdateComment,
  onSaveComment,
  onCreateOrder,
  onDeleteOrder,
  onSave,
}: AdminOrdersTabProps) {
  const [statusFilter, setStatusFilter] = useState<"all" | OrderStatus>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [ticketOrderId, setTicketOrderId] = useState<string | null>(null);
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);
  const [openTemplateOrderId, setOpenTemplateOrderId] = useState<string | null>(null);
  const [templateStatusByOrder, setTemplateStatusByOrder] = useState<Record<string, OrderStatus>>({});
  const [templateDraftByOrder, setTemplateDraftByOrder] = useState<Record<string, string>>({});
  const [copiedTemplateOrderId, setCopiedTemplateOrderId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);

  const getMessageCtx = (includeOrigin = false) => ({
    shopName,
    address: studioAddress,
    hours: studioHours,
    origin: includeOrigin && typeof window !== "undefined" ? window.location.origin : undefined,
  });

  const handleToggleTemplate = (order: OrderLead) => {
    if (openTemplateOrderId === order.id) {
      setOpenTemplateOrderId(null);
      return;
    }
    const targetStatus = order.status;
    setTemplateStatusByOrder((prev) => ({ ...prev, [order.id]: targetStatus }));
    setTemplateDraftByOrder((prev) => ({
      ...prev,
      [order.id]: buildOrderStatusTemplate(order, targetStatus, getMessageCtx(true)),
    }));
    setOpenTemplateOrderId(order.id);
  };

  const handleSelectTemplatePreset = (order: OrderLead, status: OrderStatus) => {
    setTemplateStatusByOrder((prev) => ({ ...prev, [order.id]: status }));
    setTemplateDraftByOrder((prev) => ({
      ...prev,
      [order.id]: buildOrderStatusTemplate(order, status, getMessageCtx(true)),
    }));
  };

  const handleCopyTemplateText = async (orderId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTemplateOrderId(orderId);
      window.setTimeout(() => {
        setCopiedTemplateOrderId((prev) => (prev === orderId ? null : prev));
      }, 2500);
    } catch {
      window.prompt("Скопируйте сообщение для клиента:", text);
    }
  };
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [draftOrder, setDraftOrder] = useState<ManualOrderInput>({
    customerName: "",
    customerPhone: "",
    serviceTitle: "Кружка с фото на заказ",
    variantLabel: "Стандартная белая",
    quantity: 1,
    estimatedTotal: 400,
    customText: "",
    deliveryMethod: "Самовывоз: ТРК «Галерея», -1 этаж",
    comment: "",
    status: "new",
  });

  const handleCopyTrackingLink = async (orderId: string) => {
    const shareUrl = `${window.location.origin}/orders?id=${encodeURIComponent(orderId)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedOrderId(orderId);
      window.setTimeout(() => {
        setCopiedOrderId((prev) => (prev === orderId ? null : prev));
      }, 2500);
    } catch {
      window.prompt("Скопируйте ссылку для клиента:", shareUrl);
    }
  };

  const handleManualCreateSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    if (draftOrder.customerName.trim().length < 2) return;
    setCreatingOrder(true);
    try {
      const ok = await onCreateOrder(draftOrder);
      if (ok) {
        setShowCreateForm(false);
        setDraftOrder({
          customerName: "",
          customerPhone: "",
          serviceTitle: "Кружка с фото на заказ",
          variantLabel: "Стандартная белая",
          quantity: 1,
          estimatedTotal: 400,
          customText: "",
          deliveryMethod: "Самовывоз: ТРК «Галерея», -1 этаж",
          comment: "",
          status: "new",
        });
      }
    } finally {
      setCreatingOrder(false);
    }
  };

  const ticketOrder = useMemo(
    () => orders.find((o) => o.id === ticketOrderId) ?? null,
    [orders, ticketOrderId]
  );

  useEffect(() => {
    if (!ticketOrder) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setTicketOrderId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [ticketOrder]);

  const counts = useMemo(() => {
    const map: Record<"all" | OrderStatus, number> = {
      all: orders.length,
      new: 0,
      printing: 0,
      ready: 0,
      done: 0,
    };
    orders.forEach((order) => {
      map[order.status] = (map[order.status] ?? 0) + 1;
    });
    return map;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== "all" && order.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const itemsText = (order.items ?? [])
        .map((line) => `${line.title} ${line.customText ?? ""}`)
        .join(" ")
        .toLowerCase();
      return (
        order.id.toLowerCase().includes(q) ||
        order.customerName.toLowerCase().includes(q) ||
        order.customerPhone.toLowerCase().includes(q) ||
        order.serviceTitle.toLowerCase().includes(q) ||
        order.customText.toLowerCase().includes(q) ||
        itemsText.includes(q)
      );
    });
  }, [orders, statusFilter, searchQuery]);

  const handleExportCsv = () => {
    const header = [
      "ID",
      "Дата",
      "Статус",
      "Клиент",
      "Телефон",
      "Услуга / состав",
      "Вариант",
      "Кол-во",
      "Надпись / пожелание",
      "Получение",
      "Комментарий",
      "Сумма (руб.)",
      "Фото прикреплено",
    ];
    const rows = filteredOrders.map((order) => [
      order.id,
      new Date(order.createdAt).toLocaleString("ru-RU"),
      ORDER_STATUS_LABELS[order.status],
      order.customerName,
      order.customerPhone,
      order.serviceTitle,
      order.variantLabel,
      order.quantity,
      order.customText,
      order.deliveryMethod,
      order.comment ?? "",
      order.estimatedTotal,
      isSafeImageDataUrl(order.customPhotoDataUrl) ? "Да" : "Нет",
    ]);

    const csvContent =
      "\uFEFF" +
      [header, ...rows]
        .map((row) => row.map((cell) => escapeCsvCell(cell)).join(";"))
        .join("\r\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `pochta-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <div className={ticketOrder ? "no-print space-y-4" : "space-y-4"}>
        <AdminSaveBar
          title={`Заявки клиентов (${orders.length})`}
          description="Фильтруйте по статусу, скачивайте фото-макеты, открывайте наряды для печати и сохраняйте статусы."
          saving={saving}
          dirty={dirty}
          saveLabel="Сохранить статусы заявок"
          onSave={onSave}
        />

      <div className="flex flex-col gap-3 rounded-2xl border border-[#E7E0D6] bg-white p-3.5 sm:p-4">
        <div className="flex flex-wrap gap-2">
          {STATUS_FILTER_TABS.map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                  active
                    ? "bg-[#E11D48] text-white shadow-2xs"
                    : "border border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#E11D48]"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono-num text-[11px] ${
                    active
                      ? "bg-white/20 text-white"
                      : "bg-white text-[#475569]"
                  }`}
                >
                  {counts[tab.id]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full max-w-md flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Поиск по номеру ORD-, имени, телефону или надписи..."
              aria-label="Поиск по заявкам"
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] pl-10 pr-4 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#E11D48] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm((prev) => !prev)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#E11D48]"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span>{showCreateForm ? "Скрыть форму" : "Оформить заказ в зале"}</span>
            </button>

            <button
              type="button"
              disabled={filteredOrders.length === 0}
              onClick={handleExportCsv}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-4 py-2 text-xs font-bold text-[#0F172A] transition-colors hover:border-[#0F766E] hover:text-[#0F766E] disabled:opacity-50"
            >
              <FileSpreadsheet className="h-4 w-4 shrink-0 text-[#0F766E]" />
              <span>Экспорт CSV ({filteredOrders.length})</span>
            </button>
          </div>
        </div>
      </div>

      {showCreateForm && (
        <form
          onSubmit={handleManualCreateSubmit}
          className="rounded-2xl border-2 border-[#0F172A] bg-white p-4 sm:p-5 shadow-md space-y-4"
        >
          <div className="flex items-center justify-between gap-2 border-b border-dashed border-[#E7E0D6] pb-3">
            <div>
              <h3 className="font-display text-base font-extrabold text-[#0F172A]">
                Новый заказ из зала / телефона / WhatsApp
              </h3>
              <p className="text-xs text-[#475569]">
                Позиция сразу сохраняется в базе с присвоением номера ORD- и трекинг-ссылкой.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              aria-label="Закрыть форму нового заказа"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#E11D48]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#475569]">
                Имя клиента
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={draftOrder.customerName}
                onChange={(e) =>
                  setDraftOrder((p) => ({ ...p, customerName: e.target.value }))
                }
                placeholder="Имя"
                className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 text-sm text-[#0F172A]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#475569]">
                Телефон / контакт
              </label>
              <input
                type="tel"
                required
                minLength={7}
                value={draftOrder.customerPhone}
                onChange={(e) =>
                  setDraftOrder((p) => ({ ...p, customerPhone: e.target.value }))
                }
                placeholder="+7 (928) 000-00-00"
                className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 text-sm text-[#0F172A]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#475569]">
                Услуга / товар
              </label>
              <input
                type="text"
                required
                value={draftOrder.serviceTitle}
                onChange={(e) =>
                  setDraftOrder((p) => ({ ...p, serviceTitle: e.target.value }))
                }
                className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 text-sm text-[#0F172A]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#475569]">
                Формат / размер
              </label>
              <input
                type="text"
                value={draftOrder.variantLabel}
                onChange={(e) =>
                  setDraftOrder((p) => ({ ...p, variantLabel: e.target.value }))
                }
                className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 text-sm text-[#0F172A]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#475569]">
                Количество (шт.)
              </label>
              <input
                type="number"
                min={1}
                max={500}
                value={draftOrder.quantity}
                onChange={(e) =>
                  setDraftOrder((p) => ({
                    ...p,
                    quantity: Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                  }))
                }
                className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3 font-mono-num text-sm font-bold text-[#0F172A]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#475569]">
                Сумма итого (₽)
              </label>
              <input
                type="number"
                min={0}
                value={draftOrder.estimatedTotal}
                onChange={(e) =>
                  setDraftOrder((p) => ({
                    ...p,
                    estimatedTotal: Math.max(0, Number.parseInt(e.target.value, 10) || 0),
                  }))
                }
                className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3 font-mono-num text-sm font-bold text-[#E11D48]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#475569]">
                Статус сразу
              </label>
              <select
                value={draftOrder.status}
                onChange={(e) =>
                  setDraftOrder((p) => ({
                    ...p,
                    status: e.target.value as OrderStatus,
                  }))
                }
                className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 text-sm font-semibold text-[#0F172A]"
              >
                <option value="new">Новый заказ</option>
                <option value="printing">В печати</option>
                <option value="ready">Готов к выдаче</option>
                <option value="done">Выдан</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#475569]">
                Получение
              </label>
              <input
                type="text"
                value={draftOrder.deliveryMethod}
                onChange={(e) =>
                  setDraftOrder((p) => ({ ...p, deliveryMethod: e.target.value }))
                }
                className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 text-sm text-[#0F172A]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={draftOrder.customText}
              onChange={(e) =>
                setDraftOrder((p) => ({ ...p, customText: e.target.value }))
              }
              placeholder="Надпись / пожелание клиента к макету..."
              aria-label="Надпись к заказу"
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 text-sm text-[#0F172A]"
            />
            <input
              type="text"
              value={draftOrder.comment ?? ""}
              onChange={(e) =>
                setDraftOrder((p) => ({ ...p, comment: e.target.value }))
              }
              placeholder="Внутренняя заметка мастера (необязательно)..."
              aria-label="Заметка мастера"
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 text-sm text-[#0F172A]"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creatingOrder || draftOrder.customerName.trim().length < 2}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#E11D48] px-5 py-2 text-sm font-bold text-white hover:bg-[#BE123C] disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>{creatingOrder ? "Сохраняем..." : "Сохранить заявку в базу"}</span>
            </button>
          </div>
        </form>
      )}

      {filteredOrders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E7E0D6] bg-white p-8 text-center text-sm text-[#475569]">
          {orders.length === 0
            ? "Пока нет заявок. Оформите тестовую заявку через калькулятор или корзину!"
            : "По выбранному фильтру или запросу заявки не найдены."}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredOrders.map((order) => (
            <div
              key={order.id}
              className="rounded-2xl border border-[#E7E0D6] bg-white p-4 sm:p-5 shadow-xs space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-num text-sm font-extrabold text-[#E11D48]">
                      {order.id}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${ORDER_STATUS_BADGES[order.status]}`}
                    >
                      {ORDER_STATUS_LABELS[order.status]}
                    </span>
                    {order.promoCode && (
                      <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono-num text-[11px] font-bold text-[#0F766E]">
                        Промокод {order.promoCode} (−{order.promoDiscount ?? 0} ₽)
                      </span>
                    )}
                    <span className="text-xs text-[#64748B]">
                      {new Date(order.createdAt).toLocaleString("ru-RU")}
                    </span>
                  </div>

                  <h3 className="font-display text-base font-bold text-[#0F172A] break-words">
                    {order.serviceTitle} ({order.quantity} шт.) —{" "}
                    <span className="whitespace-nowrap font-mono-num text-[#E11D48]">
                      {formatRub(order.estimatedTotal)}
                    </span>
                  </h3>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-[#475569]">
                    <span>
                      Клиент:{" "}
                      <strong className="text-[#0F172A]">
                        {order.customerName}
                      </strong>
                    </span>
                    <a
                      href={normalizeTelHref(order.customerPhone)}
                      className="inline-flex items-center gap-1 font-mono-num font-bold text-[#0F172A] underline decoration-dotted hover:text-[#E11D48]"
                    >
                      <Phone className="h-3.5 w-3.5 text-[#0F766E]" />
                      <span>{order.customerPhone}</span>
                    </a>
                    <span>· {order.variantLabel}</span>
                  </div>

                  <p className="text-xs text-[#475569] break-words">
                    Надпись: «{order.customText}» · Получение:{" "}
                    {order.deliveryMethod}
                  </p>

                  <div className="pt-1 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={order.comment ?? ""}
                      onChange={(e) => onUpdateComment(order.id, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && onSaveComment) {
                          e.preventDefault();
                          onSaveComment(order.id);
                        }
                      }}
                      placeholder="Заметка мастера (цвет кружки, время визита, статус предоплаты...)"
                      aria-label={`Заметка мастера к заказу ${order.id}`}
                      className="min-h-[44px] min-w-[200px] flex-1 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 text-xs text-[#0F172A] placeholder:text-[#64748B] focus:border-[#E11D48] focus:bg-white focus:outline-none"
                    />
                    {onSaveComment && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => onSaveComment(order.id)}
                        className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-colors disabled:opacity-50 ${
                          dirtyCommentIds?.has(order.id)
                            ? "bg-[#E11D48] text-white shadow-xs hover:bg-[#BE123C]"
                            : "border border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#E11D48]"
                        }`}
                      >
                        <Save className="h-3.5 w-3.5 shrink-0" />
                        <span>Сохранить заметку</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                  <select
                    aria-label={`Статус заказа ${order.id}`}
                    value={order.status}
                    onChange={(e) =>
                      onUpdateStatus(order.id, e.target.value as OrderStatus)
                    }
                    className="min-h-[44px] rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 text-xs sm:text-sm font-bold text-[#0F172A]"
                  >
                    <option value="new">Новый заказ</option>
                    <option value="printing">В печати</option>
                    <option value="ready">Готов к выдаче</option>
                    <option value="done">Выдан</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => void handleCopyTrackingLink(order.id)}
                    title="Скопировать ссылку отслеживания готовности заказа для покупателя"
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 text-xs font-bold text-[#0F172A] hover:border-[#0284C7] hover:bg-white transition-colors"
                  >
                    {copiedOrderId === order.id ? (
                      <Check className="h-4 w-4 shrink-0 text-[#0F766E]" />
                    ) : (
                      <Copy className="h-4 w-4 shrink-0 text-[#0284C7]" />
                    )}
                    <span className="hidden sm:inline">
                      {copiedOrderId === order.id ? "Скопировано!" : "Ссылка статуса"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTicketOrderId(order.id)}
                    title="Открыть бланк наряд-заказа для печати в студии"
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3 text-xs font-bold text-[#0F172A] hover:border-[#0F172A] hover:bg-white transition-colors"
                  >
                    <Printer className="h-4 w-4 shrink-0" />
                    <span className="hidden sm:inline">Наряд</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggleTemplate(order)}
                    aria-expanded={openTemplateOrderId === order.id}
                    title="Автоподбор шаблона сообщения для WhatsApp / Telegram"
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                      openTemplateOrderId === order.id
                        ? "border-[#0F172A] bg-[#0F172A] text-white"
                        : "border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#E11D48] hover:bg-white"
                    }`}
                  >
                    <MessageSquareText className="h-4 w-4 shrink-0" />
                    <span className="hidden sm:inline">Шаблон ответа</span>
                  </button>

                  <a
                    href={buildOrderWhatsappHref(whatsappUrl, order, undefined, getMessageCtx(false))}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Отправить статус покупателю в WhatsApp"
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-[#0F766E] hover:bg-[#0F766E] hover:text-white transition-colors"
                  >
                    <MessageCircle className="h-4 w-4 shrink-0" />
                    <span className="hidden sm:inline">WhatsApp</span>
                  </a>

                  {canDeleteOrder && (
                    <button
                      type="button"
                      onClick={() => onDeleteOrder(order.id)}
                      aria-label={`Удалить заявку ${order.id}`}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-[#E11D48] hover:bg-[#E11D48] hover:text-white transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              {(isSafeImageDataUrl(order.customPhotoDataUrl) || order.originalPhotoId) && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] p-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {isSafeImageDataUrl(order.customPhotoDataUrl) && (
                      <div
                        role="img"
                        aria-label={order.customPhotoName || "Макет клиента"}
                        className="h-12 w-12 shrink-0 rounded-lg border border-[#E7E0D6] bg-white bg-cover bg-center"
                        style={{
                          backgroundImage: `url("${order.customPhotoDataUrl}")`,
                        }}
                      />
                    )}
                    <div className="min-w-0 text-xs">
                      <div className="font-bold text-[#0F766E]">
                        Фото-макет клиента для печати
                      </div>
                      <div className="truncate text-[#475569]">
                        {order.customPhotoName || "photo.jpg"}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {canDownloadOriginal && order.originalPhotoId && (
                      <a
                        href={`/api/admin/uploads/${encodeURIComponent(order.originalPhotoId)}`}
                        download
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0D9488]"
                      >
                        <Download className="h-3.5 w-3.5 shrink-0" />
                        <span>Оригинал (300 DPI)</span>
                      </a>
                    )}
                    {isSafeImageDataUrl(order.customPhotoDataUrl) && (
                      <button
                        type="button"
                        onClick={() =>
                          downloadDataUrlPhoto(
                            order.customPhotoDataUrl!,
                            `${order.id}-${order.customPhotoName || "maket.jpg"}`
                          )
                        }
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#E11D48]"
                      >
                        <Download className="h-3.5 w-3.5 shrink-0" />
                        <span>Превью макета</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {order.items && order.items.length > 0 && (
                <ul className="space-y-2 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] p-3 text-xs text-[#0F172A]">
                  {order.items.map((line, idx) => (
                    <li
                      key={`${order.id}-line-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {isSafeImageDataUrl(line.customPhotoDataUrl) && (
                          <span
                            role="img"
                            aria-label={line.customPhotoName || "Макет"}
                            className="inline-block h-8 w-8 shrink-0 rounded border border-[#E7E0D6] bg-white bg-cover bg-center"
                            style={{
                              backgroundImage: `url("${line.customPhotoDataUrl}")`,
                            }}
                          />
                        )}
                        <span className="break-words">
                          • {line.title} × {line.quantity} ({line.variantLabel})
                          {line.customText ? ` — «${line.customText}»` : ""}
                        </span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0">
                        {line.originalPhotoId && (
                          <a
                            href={`/api/admin/uploads/${encodeURIComponent(line.originalPhotoId)}`}
                            download
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-[#0F766E] hover:bg-[#0F766E] hover:text-white"
                          >
                            <Download className="h-3 w-3" />
                            <span>300 DPI</span>
                          </a>
                        )}
                        {isSafeImageDataUrl(line.customPhotoDataUrl) && (
                          <button
                            type="button"
                            onClick={() =>
                              downloadDataUrlPhoto(
                                line.customPhotoDataUrl!,
                                `${order.id}-pos${idx + 1}-${line.customPhotoName || "maket.jpg"}`
                              )
                            }
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#E7E0D6] bg-white px-3 text-xs font-bold text-[#0F172A] hover:border-[#E11D48] hover:text-[#E11D48]"
                          >
                            <Download className="h-3 w-3" />
                            <span>Макет</span>
                          </button>
                        )}
                        <span className="font-mono-num font-bold text-[#E11D48]">
                          {line.lineTotal > 0 ? `${line.lineTotal} ₽` : "по запросу"}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {openTemplateOrderId === order.id && (() => {
                const activePreset = templateStatusByOrder[order.id] ?? order.status;
                const draftText =
                  templateDraftByOrder[order.id] ??
                  buildOrderStatusTemplate(order, activePreset, getMessageCtx(false));
                const isCopied = copiedTemplateOrderId === order.id;
                return (
                  <div
                    data-template-panel="true"
                    className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0F172A]">
                        Шаблон сообщения клиенту ({order.id})
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {(["new", "printing", "ready", "done"] as OrderStatus[]).map((st) => {
                          const selected = activePreset === st;
                          return (
                            <button
                              key={st}
                              type="button"
                              onClick={() => handleSelectTemplatePreset(order, st)}
                              aria-pressed={selected}
                              className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold transition-colors ${
                                selected
                                  ? "border-[#E11D48] bg-[#E11D48] text-white"
                                  : "border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#0F172A]"
                              }`}
                            >
                              {ORDER_TEMPLATE_PRESET_LABELS[st]}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <textarea
                      rows={4}
                      value={draftText}
                      onChange={(e) =>
                        setTemplateDraftByOrder((prev) => ({
                          ...prev,
                          [order.id]: e.target.value,
                        }))
                      }
                      aria-label={`Текст сообщения для заказа ${order.id}`}
                      className="w-full rounded-xl border border-[#E7E0D6] bg-white p-3 text-xs sm:text-sm leading-relaxed text-[#0F172A] focus:border-[#E11D48] focus:outline-none"
                    />

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyTemplateText(order.id, draftText)}
                        className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-4 text-xs font-bold transition-colors ${
                          isCopied
                            ? "toast-spring-enter border-[#0F766E] bg-emerald-50 text-[#0F766E]"
                            : "border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#0F172A]"
                        }`}
                      >
                        {isCopied ? (
                          <>
                            <Check className="h-4 w-4 shrink-0" />
                            <span>Текст скопирован!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-4 w-4 shrink-0" />
                            <span>Скопировать текст</span>
                          </>
                        )}
                      </button>

                      <a
                        href={buildOrderWhatsappHref(whatsappUrl, order, draftText, getMessageCtx(false))}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-bold text-white hover:bg-[#0D9488]"
                      >
                        <MessageCircle className="h-4 w-4 shrink-0" />
                        <span>Отправить в WhatsApp</span>
                      </a>

                      <a
                        href={buildOrderTelegramShareHref(order, draftText, getMessageCtx(false))}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0284C7] px-4 text-xs font-bold text-white hover:bg-[#0369A1]"
                      >
                        <Send className="h-4 w-4 shrink-0" />
                        <span>Переслать в Telegram</span>
                      </a>
                    </div>
                  </div>
                );
              })()}
            </div>
          ))}
        </div>
      )}
    </div>

    {ticketOrder && (
      <div
        id="workshop-print-portal"
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-label={`Наряд-заказ ${ticketOrder.id}`}
      >
        <div
          className="no-print fixed inset-0 bg-[#0F172A]/65 backdrop-blur-xs"
          onClick={() => setTicketOrderId(null)}
          aria-hidden="true"
        />

        <div className="relative z-10 max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-3xl border-2 border-[#0F172A] bg-white p-6 sm:p-8 shadow-2xl space-y-5">
          <div className="no-print flex items-center justify-between gap-3 border-b border-[#E7E0D6] pb-3">
            <span className="font-mono-num text-xs font-bold uppercase tracking-wider text-[#E11D48]">
              Бланк производства · Студия «Почта Радости»
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-bold text-white hover:bg-[#E11D48]"
              >
                <Printer className="h-4 w-4 shrink-0" />
                <span>Распечатать</span>
              </button>
              <button
                type="button"
                onClick={() => setTicketOrderId(null)}
                aria-label="Закрыть наряд"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#E11D48]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-dashed border-[#E7E0D6] pb-4">
              <div>
                <h3 className="font-display text-xl font-extrabold text-[#0F172A]">
                  Наряд-заказ {ticketOrder.id}
                </h3>
                <p className="text-xs text-[#475569]">
                  Создан: {new Date(ticketOrder.createdAt).toLocaleString("ru-RU")} ·
                  ТРК «Галерея», −1 этаж
                </p>
              </div>
              <span
                className={`rounded-full border px-3 py-1 text-xs font-bold ${ORDER_STATUS_BADGES[ticketOrder.status]}`}
              >
                {ORDER_STATUS_LABELS[ticketOrder.status]}
              </span>
            </div>

            <dl className="grid grid-cols-1 gap-3 rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-[#475569]">Клиент</dt>
                <dd className="font-bold text-[#0F172A]">
                  {ticketOrder.customerName} · {ticketOrder.customerPhone}
                </dd>
              </div>
              <div>
                <dt className="text-[#475569]">Получение</dt>
                <dd className="font-bold text-[#0F172A]">
                  {ticketOrder.deliveryMethod}
                </dd>
              </div>
              <div>
                <dt className="text-[#475569]">Основа / формат</dt>
                <dd className="font-bold text-[#0F172A]">
                  {ticketOrder.serviceTitle} ({ticketOrder.quantity} шт.) ·{" "}
                  {ticketOrder.variantLabel}
                </dd>
              </div>
              <div>
                <dt className="text-[#475569]">Сумма расчёта</dt>
                <dd className="whitespace-nowrap font-mono-num text-base font-extrabold text-[#E11D48]">
                  {formatRub(ticketOrder.estimatedTotal)}
                </dd>
              </div>
            </dl>

            <div className="rounded-2xl border border-[#E7E0D6] p-4 text-sm space-y-1">
              <div className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                Надпись и пожелания к макету
              </div>
              <p className="font-bold text-[#0F172A] break-words">
                {ticketOrder.customText || "Без надписи"}
              </p>
              {ticketOrder.promoCode && (
                <p className="text-xs font-bold text-[#0F766E]">
                  Применён промокод {ticketOrder.promoCode}: скидка −
                  {ticketOrder.promoDiscount ?? 0} ₽
                </p>
              )}
              {ticketOrder.comment && (
                <p className="text-xs text-[#475569]">
                  Комментарий: {ticketOrder.comment}
                </p>
              )}
            </div>

            {ticketOrder.items && ticketOrder.items.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                  Состав позиций
                </div>
                <ul className="space-y-1.5 rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 text-xs">
                  {ticketOrder.items.map((line, i) => (
                    <li
                      key={`${ticketOrder.id}-tk-${i}`}
                      className="flex flex-wrap justify-between gap-2 border-b border-dashed border-[#E7E0D6] pb-1.5 last:border-b-0 last:pb-0"
                    >
                      <span className="font-semibold text-[#0F172A]">
                        {i + 1}. {line.title} × {line.quantity} ({line.variantLabel})
                        {line.customText ? ` — «${line.customText}»` : ""}
                      </span>
                      <span className="font-mono-num font-bold text-[#E11D48]">
                        {line.lineTotal > 0 ? `${line.lineTotal} ₽` : "по запросу"}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {isSafeImageDataUrl(ticketOrder.customPhotoDataUrl) && (
              <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                  Прикреплённое фото клиента ({ticketOrder.customPhotoName || "photo.jpg"})
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={ticketOrder.customPhotoDataUrl}
                  alt={ticketOrder.customPhotoName || "Фото клиента"}
                  className="max-h-56 w-auto rounded-xl border border-[#E7E0D6] bg-white object-contain"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 rounded-2xl border border-dashed border-[#CBD5E1] p-3 text-xs text-[#475569]">
              <span>☐ Фото проверено мастером</span>
              <span>☐ Надпись и шрифт сверены</span>
              <span>☐ Изделие готово и проверено</span>
              <span>☐ Упаковано и выдано клиенту</span>
            </div>
          </div>
        </div>
      </div>
    )}
    </>
  );
}
