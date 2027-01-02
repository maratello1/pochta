"use client";

import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { IS_STATIC_EXPORT } from "@/lib/asset-path";
import { useRouter } from "next/navigation";
import {
  Award,
  CheckCircle2,
  Clock,
  Cloud,
  CloudUpload,
  ExternalLink,
  History,
  KeyRound,
  Layers,
  LogOut,
  MapPin,
  MessageCircle,
  PackageCheck,
  Printer,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  User,
} from "lucide-react";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { CUSTOMER_AUTH_EVENT, useCart } from "@/components/CartProvider";
import { formatRub } from "@/lib/catalog";
import {
  DEFAULT_MOCKUP_CUSTOMIZATION,
  isSafeImageDataUrl,
  MOCKUP_DRAFTS_STORAGE_KEY,
  type MockupCustomization,
  readSavedMockupDrafts,
  saveMockupDraft,
} from "@/lib/mockup";
import {
  getClientRecentOrdersSnapshot,
  getServerRecentOrdersSnapshot,
  parseRecentOrders,
  subscribeRecentOrders,
} from "@/lib/recent-orders";
import type {
  CustomerCloudDraft,
  LoyaltySummary,
  OrderLineItem,
  OrderStatus,
  OrderStatusHistoryEntry,
  ShopSettings,
  SocialChannel,
} from "@/types/cms";

interface CatalogAssetInfo {
  imageUrl: string;
  href: string;
  shortLabel?: string;
  wholesaleEligible?: boolean;
}

interface OrderTrackerClientProps {
  settings: ShopSettings;
  socials?: SocialChannel[];
  initialOrderId?: string;
  catalogAssets?: Record<string, CatalogAssetInfo>;
}

interface CabinetOrderSummary {
  id: string;
  createdAt: string;
  serviceId: string;
  serviceTitle: string;
  variantId?: string;
  variantLabel: string;
  quantity: number;
  customText: string;
  deliveryMethod: string;
  estimatedTotal: number;
  promoCode?: string;
  promoDiscount?: number;
  bonusSpent?: number;
  bonusEarned?: number;
  status: OrderStatus;
  statusUpdatedAt?: string;
  statusHistory?: OrderStatusHistoryEntry[];
  customPhotoName?: string;
  items?: OrderLineItem[];
}

interface CustomerCabinetSessionData {
  authenticated: true;
  customer: {
    displayName: string;
    maskedPhone: string;
    phoneLast4: string;
    hasPin: boolean;
  };
  loyalty?: LoyaltySummary;
  orders: CabinetOrderSummary[];
  drafts: CustomerCloudDraft[];
}

const DRAFTS_EVENT = "pochta-drafts-change";

function subscribeDraftsStorage(cb: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener("storage", cb);
  window.addEventListener(DRAFTS_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(DRAFTS_EVENT, cb);
  };
}

function getClientDraftsSnapshot(): string {
  if (typeof window === "undefined") return "[]";
  try {
    return window.localStorage.getItem(MOCKUP_DRAFTS_STORAGE_KEY) || "[]";
  } catch {
    return "[]";
  }
}

function getServerDraftsSnapshot(): string {
  return "[]";
}

function parseDraftCustomizationJson(raw: string): MockupCustomization {
  try {
    const parsed = JSON.parse(raw) as Partial<MockupCustomization>;
    return {
      ...DEFAULT_MOCKUP_CUSTOMIZATION,
      ...parsed,
      photoDataUrl: isSafeImageDataUrl(parsed.photoDataUrl)
        ? parsed.photoDataUrl
        : undefined,
    };
  } catch {
    return { ...DEFAULT_MOCKUP_CUSTOMIZATION };
  }
}

const CABINET_STATUS_LABELS: Record<OrderStatus, string> = {
  new: "Принята",
  printing: "В печати",
  ready: "Готов к выдаче",
  done: "Выдан",
};

const CABINET_STATUS_BADGES: Record<OrderStatus, string> = {
  new: "border-rose-200 bg-rose-50 text-[#E11D48]",
  printing: "border-amber-200 bg-amber-50 text-amber-900",
  ready: "border-emerald-200 bg-emerald-50 text-[#0F766E]",
  done: "border-slate-300 bg-slate-100 text-slate-800",
};

interface VerifiedOrderStatus {
  id: string;
  status: OrderStatus;
  createdAt: string;
  statusUpdatedAt?: string;
  statusHistory?: OrderStatusHistoryEntry[];
  promoCode?: string;
  deliveryMethod: string;
  estimatedTotal: number;
  quantity: number;
  itemsSummary: Array<{
    title: string;
    quantity: number;
    variantLabel: string;
  }>;
}

function formatShortStageTime(iso?: string): string | null {
  if (!iso) return null;
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return null;
    const dateStr = dt.toLocaleDateString("ru-RU", {
      timeZone: "Europe/Moscow",
      day: "2-digit",
      month: "2-digit",
    });
    const timeStr = dt.toLocaleTimeString("ru-RU", {
      timeZone: "Europe/Moscow",
      hour: "2-digit",
      minute: "2-digit",
    });
    return `${dateStr} · ${timeStr}`;
  } catch {
    return null;
  }
}

const STAGES: Array<{
  id: OrderStatus;
  title: string;
  subtitle: string;
  icon: "clock" | "printer" | "package" | "check";
}> = [
  {
    id: "new",
    title: "Заявка принята",
    subtitle: "Ожидает проверки макета и сборки",
    icon: "clock",
  },
  {
    id: "printing",
    title: "В печати / сборке",
    subtitle: "Мастер готовит изделие или бокс",
    icon: "printer",
  },
  {
    id: "ready",
    title: "Готов к выдаче",
    subtitle: "Ждёт в ТРК «Галерея» (-1 этаж) или на отправку",
    icon: "package",
  },
  {
    id: "done",
    title: "Выдан покупателю",
    subtitle: "Заказ вручён или передан в доставку",
    icon: "check",
  },
];

function stageIndex(status: OrderStatus): number {
  const idx = STAGES.findIndex((s) => s.id === status);
  return idx >= 0 ? idx : 0;
}

/**
 * Privacy-first order status tracker verifying Order ID + last 4 phone digits
 * with device-local recent order shortcuts and 4-step studio progress timeline.
 */
export function OrderTrackerClient({
  settings,
  socials = [],
  initialOrderId = "",
  catalogAssets = {},
}: OrderTrackerClientProps) {
  const router = useRouter();
  const { addItem, openDrawer } = useCart();

  const recentSnapshot = useSyncExternalStore(
    subscribeRecentOrders,
    getClientRecentOrdersSnapshot,
    getServerRecentOrdersSnapshot
  );
  const recentOrders = useMemo(
    () => parseRecentOrders(recentSnapshot),
    [recentSnapshot]
  );

  const localDraftsSnapshot = useSyncExternalStore(
    subscribeDraftsStorage,
    getClientDraftsSnapshot,
    getServerDraftsSnapshot
  );
  const localDrafts = useMemo(
    () => (localDraftsSnapshot === "[]" ? [] : readSavedMockupDrafts()),
    [localDraftsSnapshot]
  );

  const initialMatch = useMemo(() => {
    if (!initialOrderId) return undefined;
    const normalized = initialOrderId.trim().toUpperCase();
    return recentOrders.find((item) => item.id.toUpperCase() === normalized);
  }, [initialOrderId, recentOrders]);

  const [orderId, setOrderId] = useState(initialOrderId);
  const [phoneLast4, setPhoneLast4] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [orderResult, setOrderResult] = useState<VerifiedOrderStatus | null>(
    null
  );

  const [cabinet, setCabinet] = useState<CustomerCabinetSessionData | null>(null);
  const [cabinetChecked, setCabinetChecked] = useState(false);
  const [cabinetMode, setCabinetMode] = useState<"order" | "pin">("order");
  const [cabPhone, setCabPhone] = useState("");
  const [cabOrderId, setCabOrderId] = useState(initialOrderId);
  const [cabPin, setCabPin] = useState("");
  const [cabName, setCabName] = useState("");
  const [cabLoading, setCabLoading] = useState(false);
  const [cabError, setCabError] = useState<string | null>(null);
  const [cabNotice, setCabNotice] = useState<string | null>(null);
  const [currentPinInput, setCurrentPinInput] = useState("");
  const [newPinInput, setNewPinInput] = useState("");
  const [savingPin, setSavingPin] = useState(false);
  const [syncingDrafts, setSyncingDrafts] = useState(false);

  useEffect(() => {
    if (IS_STATIC_EXPORT) {
      const t = window.setTimeout(() => setCabinetChecked(true), 0);
      return () => window.clearTimeout(t);
    }
    let cancelled = false;
    fetch("/api/customer/session", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          payload:
            | CustomerCabinetSessionData
            | { authenticated?: false }
            | null
        ) => {
          if (cancelled) return;
          if (payload && payload.authenticated === true) {
            setCabinet(payload);
          } else {
            setCabinet(null);
          }
        }
      )
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setCabinetChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleCabinetLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCabError(null);
    setCabNotice(null);
    setCabLoading(true);
    try {
      const res = await fetch("/api/customer/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          cabinetMode === "order"
            ? { mode: "order", phone: cabPhone, orderId: cabOrderId }
            : {
                mode: "pin",
                phone: cabPhone,
                pin: cabPin,
                ...(cabName.trim() ? { displayName: cabName.trim() } : {}),
              }
        ),
      });
      const payload = (await res.json()) as
        | (CustomerCabinetSessionData & { ok?: boolean; created?: boolean })
        | { error?: string; code?: string };

      if (!res.ok || !("authenticated" in payload) || !payload.authenticated) {
        const errPayload = payload as { error?: string; code?: string };
        setCabError(errPayload.error || "Не удалось войти в личный кабинет.");
        if (errPayload.code === "ORDER_REQUIRED") {
          setCabinetMode("order");
        } else if (errPayload.code === "PIN_REQUIRED") {
          setCabinetMode("pin");
        }
        return;
      }

      setCabinet(payload);
      setCabPin("");
      window.dispatchEvent(
        new CustomEvent(CUSTOMER_AUTH_EVENT, {
          detail: { authenticated: true },
        })
      );
      setCabNotice(
        payload.created
          ? "Личный кабинет создан! Теперь сюда автоматически сохраняются ваши заказы и макеты."
          : "Личный кабинет открыт."
      );
    } catch {
      setCabError("Сетевая ошибка при входе в личный кабинет.");
    } finally {
      setCabLoading(false);
    }
  }

  async function handleCabinetLogout() {
    setCabLoading(true);
    try {
      await fetch("/api/customer/session", { method: "DELETE" });
    } catch {
      // Clear local UI session anyway
    } finally {
      window.dispatchEvent(
        new CustomEvent(CUSTOMER_AUTH_EVENT, {
          detail: { authenticated: false },
        })
      );
      setCabinet(null);
      setCabNotice(null);
      setCabError(null);
      setCabLoading(false);
    }
  }

  async function handleSavePin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCabError(null);
    setCabNotice(null);
    setSavingPin(true);
    const hadPinAlready = Boolean(cabinet?.customer.hasPin);
    try {
      const res = await fetch("/api/customer/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "set-pin",
          pin: newPinInput,
          ...(hadPinAlready ? { currentPin: currentPinInput } : {}),
        }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        hasPin?: boolean;
        error?: string;
      };
      if (!res.ok || !payload.ok) {
        setCabError(payload.error || "Не удалось сохранить PIN-код.");
        return;
      }
      setCabinet((prev) =>
        prev
          ? {
              ...prev,
              customer: { ...prev.customer, hasPin: true },
            }
          : prev
      );
      setCurrentPinInput("");
      setNewPinInput("");
      setCabNotice(
        hadPinAlready
          ? "PIN-код личного кабинета успешно обновлён!"
          : "PIN-код установлен! В следующий раз можно входить просто по телефону и 4 цифрам PIN."
      );
    } catch {
      setCabError("Сетевая ошибка при сохранении PIN-кода.");
    } finally {
      setSavingPin(false);
    }
  }

  async function handleSyncLocalDraftsToCloud() {
    if (!cabinet || localDrafts.length === 0) return;
    setSyncingDrafts(true);
    setCabError(null);
    setCabNotice(null);
    try {
      let latestList = cabinet.drafts;
      for (const draft of localDrafts) {
        const res = await fetch("/api/customer/drafts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: draft.id,
            title: draft.serviceLabel,
            serviceLabel: draft.serviceLabel,
            customText: draft.customText,
            customization: draft.customization,
          }),
        });
        if (res.ok) {
          const payload = (await res.json()) as {
            ok?: boolean;
            draft?: CustomerCloudDraft;
          };
          if (payload.draft) {
            latestList = [
              payload.draft,
              ...latestList.filter((d) => d.id !== payload.draft!.id),
            ].slice(0, 12);
          }
        }
      }
      setCabinet((prev) => (prev ? { ...prev, drafts: latestList } : prev));
      setCabNotice(
        `Синхронизировано макетов с устройства: ${localDrafts.length}.`
      );
    } catch {
      setCabError("Не удалось загрузить макеты в облако.");
    } finally {
      setSyncingDrafts(false);
    }
  }

  async function handleDeleteCloudDraft(draftId: string) {
    setCabError(null);
    try {
      const res = await fetch(
        `/api/customer/drafts?id=${encodeURIComponent(draftId)}`,
        { method: "DELETE" }
      );
      const payload = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !payload.ok) {
        setCabError(payload.error || "Не удалось удалить облачный макет.");
        return;
      }
      setCabinet((prev) =>
        prev
          ? {
              ...prev,
              drafts: prev.drafts.filter((item) => item.id !== draftId),
            }
          : prev
      );
    } catch {
      setCabError("Сетевая ошибка при удалении макета.");
    }
  }

  function handleRestoreCloudDraft(draft: CustomerCloudDraft) {
    const customization = parseDraftCustomizationJson(draft.customizationJson);
    saveMockupDraft({
      serviceLabel: draft.serviceLabel,
      customText: draft.customText,
      customization,
    });
    window.dispatchEvent(new Event(DRAFTS_EVENT));
    router.push(
      draft.serviceId ? `/services/${encodeURIComponent(draft.serviceId)}` : "/#calculator"
    );
  }

  function handleRepeatOrder(ord: CabinetOrderSummary) {
    if (ord.items && ord.items.length > 0) {
      for (const line of ord.items) {
        const asset = catalogAssets[line.itemId];
        addItem({
          kind: line.kind,
          itemId: line.itemId,
          title: line.title,
          shortLabel: asset?.shortLabel || line.title,
          imageUrl: asset?.imageUrl || "/images/store-showcase.jpg",
          priceDisplay: formatRub(line.unitPrice),
          unitPrice: line.unitPrice,
          priceIsEstimate: false,
          variantMode: line.variantMode,
          variantId: line.variantId,
          variantLabel: line.variantLabel,
          quantity: line.quantity,
          wholesaleEligible: asset?.wholesaleEligible,
          customText: line.customText,
          customPhotoName: line.customPhotoName,
          customPhotoDataUrl: line.customPhotoDataUrl,
          originalPhotoId: line.originalPhotoId,
          href:
            asset?.href ||
            (line.kind === "product"
              ? `/product/${line.itemId}`
              : `/services/${line.itemId}`),
        });
      }
    } else {
      const asset = catalogAssets[ord.serviceId];
      const safeQty = Math.max(1, ord.quantity);
      const unitPrice = Math.max(
        0,
        Math.round(ord.estimatedTotal / safeQty)
      );
      addItem({
        kind: "service",
        itemId: ord.serviceId,
        title: ord.serviceTitle,
        shortLabel: asset?.shortLabel || ord.serviceTitle,
        imageUrl: asset?.imageUrl || "/images/store-showcase.jpg",
        priceDisplay: unitPrice > 0 ? formatRub(unitPrice) : "По запросу",
        unitPrice,
        priceIsEstimate: unitPrice <= 0,
        variantId: ord.variantId,
        variantLabel: ord.variantLabel,
        quantity: safeQty,
        wholesaleEligible: asset?.wholesaleEligible,
        customText:
          ord.customText && ord.customText !== "Без дополнительной надписи"
            ? ord.customText
            : undefined,
        href: asset?.href || `/services/${ord.serviceId}`,
      });
    }
    openDrawer("cart");
  }

  function handleSelectCabinetOrderForTrack(ord: CabinetOrderSummary) {
    setOrderId(ord.id);
    if (cabinet?.customer.phoneLast4) {
      setPhoneLast4(cabinet.customer.phoneLast4);
    }
    setOrderResult({
      id: ord.id,
      status: ord.status,
      createdAt: ord.createdAt,
      statusUpdatedAt: ord.statusUpdatedAt,
      statusHistory: ord.statusHistory,
      promoCode: ord.promoCode,
      deliveryMethod: ord.deliveryMethod,
      estimatedTotal: ord.estimatedTotal,
      quantity: ord.quantity,
      itemsSummary:
        ord.items && ord.items.length > 0
          ? ord.items.map((line) => ({
              title: line.title,
              quantity: line.quantity,
              variantLabel: line.variantLabel,
            }))
          : [
              {
                title: ord.serviceTitle,
                quantity: ord.quantity,
                variantLabel: ord.variantLabel,
              },
            ],
    });
    const el = document.getElementById("track-result-section");
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const performLookup = useCallback(
    async (targetId: string, targetLast4: string) => {
      const cleanId = targetId.trim().toUpperCase();
      const cleanLast4 = targetLast4.replace(/\D/g, "").slice(-4);
      if (!cleanId || cleanLast4.length !== 4) return;

      setLoading(true);
      setErrorMessage(null);

      try {
        const res = await fetch("/api/orders/status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderId: cleanId, phoneLast4: cleanLast4 }),
        });

        const payload = (await res.json()) as {
          ok?: boolean;
          order?: VerifiedOrderStatus;
          error?: string;
        };

        if (!res.ok || !payload.order) {
          setOrderResult(null);
          setErrorMessage(payload.error || "Не удалось проверить статус заказа.");
          return;
        }

        setOrderResult(payload.order);
      } catch {
        setOrderResult(null);
        setErrorMessage(
          "Сетевая ошибка при проверке статуса. Пожалуйста, уточните у менеджера в WhatsApp."
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!initialMatch) return;
    let cancelled = false;

    fetch("/api/orders/status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderId: initialMatch.id,
        phoneLast4: initialMatch.phoneLast4,
      }),
    })
      .then((res) =>
        res.json().then((payload: { ok?: boolean; order?: VerifiedOrderStatus; error?: string }) => ({
          ok: res.ok,
          payload,
        }))
      )
      .then(({ ok, payload }) => {
        if (cancelled) return;
        setOrderId(initialMatch.id);
        setPhoneLast4(initialMatch.phoneLast4);
        if (ok && payload.order) {
          setErrorMessage(null);
          setOrderResult(payload.order);
        }
      })
      .catch(() => {
        // Ignore silent auto-check errors; user can submit manually
      });

    return () => {
      cancelled = true;
    };
  }, [initialMatch]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void performLookup(orderId, phoneLast4);
  };

  const activeStep = orderResult ? stageIndex(orderResult.status) : -1;
  const reviewChannels = useMemo(
    () =>
      socials.filter(
        (ch) =>
          ch.id.toLowerCase().includes("yandex") ||
          ch.id.toLowerCase().includes("2gis") ||
          /яндекс|2гис/i.test(`${ch.platform} ${ch.title}`)
      ),
    [socials]
  );

  return (
    <section className="py-8 sm:py-12">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="print:hidden">
          <Breadcrumbs items={[{ label: "Статус заказа" }]} />
        </div>

        <div className="print:hidden rounded-3xl border border-[#E7E0D6] bg-white p-6 sm:p-8 shadow-xs space-y-4">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 font-mono-num text-xs font-bold uppercase tracking-wider text-[#E11D48]">
            <Sparkles className="h-3.5 w-3.5" />
            Онлайн-отслеживание студии
          </span>
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-[#0F172A]">
            Проверить готовность заказа
          </h1>
          <p className="max-w-2xl text-sm sm:text-base text-[#475569]">
            Узнайте текущий этап печати кружки, футболки, диплома или сборки
            подарочного бокса по номеру заявки и последним 4 цифрам телефона.
          </p>

          {recentOrders.length > 0 && (
            <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                Ваши недавние заявки с этого устройства
              </div>
              <div className="flex flex-wrap gap-2">
                {recentOrders.map((rec) => (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => {
                      setOrderId(rec.id);
                      setPhoneLast4(rec.phoneLast4);
                      void performLookup(rec.id, rec.phoneLast4);
                    }}
                    className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-bold transition-colors ${
                      orderResult?.id === rec.id
                        ? "border-[#E11D48] bg-[#E11D48] text-white"
                        : "border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#E11D48]"
                    }`}
                  >
                    <span className="font-mono-num">{rec.id}</span>
                    <span className="opacity-80">·</span>
                    <span className="text-left whitespace-normal">{rec.serviceTitle}</span>
                    <span className="font-mono-num">
                      ({formatRub(rec.estimatedTotal)})
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-12"
          >
            <div className="sm:col-span-5">
              <label
                htmlFor="track-order-id"
                className="mb-1.5 block text-xs sm:text-sm font-bold text-[#0F172A]"
              >
                Номер заказа *
              </label>
              <input
                id="track-order-id"
                type="text"
                required
                maxLength={20}
                value={orderId}
                onChange={(event) => setOrderId(event.target.value.toUpperCase())}
                placeholder="Например, ORD-1042"
                className="min-h-[46px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 font-mono-num text-sm font-bold text-[#0F172A] placeholder:font-normal focus:border-[#E11D48] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="sm:col-span-4">
              <label
                htmlFor="track-phone-last4"
                className="mb-1.5 block text-xs sm:text-sm font-bold text-[#0F172A]"
              >
                Последние 4 цифры телефона *
              </label>
              <input
                id="track-phone-last4"
                type="text"
                inputMode="numeric"
                required
                maxLength={4}
                value={phoneLast4}
                onChange={(event) =>
                  setPhoneLast4(event.target.value.replace(/\D/g, "").slice(0, 4))
                }
                placeholder="Например, 0935"
                className="min-h-[46px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 font-mono-num text-sm font-bold text-[#0F172A] placeholder:font-normal focus:border-[#E11D48] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex items-end sm:col-span-3">
              <button
                type="submit"
                disabled={loading || orderId.trim().length < 4 || phoneLast4.length !== 4}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#E11D48] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#BE123C] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Search className="h-4 w-4 shrink-0" />
                <span>{loading ? "Ищем..." : "Проверить"}</span>
              </button>
            </div>
          </form>

          <p className="inline-flex items-center gap-1.5 text-xs text-[#64748B]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#0F766E]" />
            <span>
              Для защиты персональных данных (152-ФЗ) проверка требует точный номер заказа и 4 последние цифры телефона без вывода личных контактов.
            </span>
          </p>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900"
            >
              {errorMessage}
            </div>
          )}
        </div>

        {orderResult && (
          <div
            id="track-result-section"
            className="rounded-3xl border-2 border-[#0F766E] bg-white p-6 sm:p-8 shadow-sm space-y-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-dashed border-[#E7E0D6] pb-4">
              <div>
                <span className="font-mono-num text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                  Статус заявки · {orderResult.id}
                </span>
                <h2 className="mt-1 font-display text-xl sm:text-2xl font-extrabold text-[#0F172A]">
                  {STAGES[activeStep]?.title ?? "Заявка принята"}
                </h2>
                <p className="mt-0.5 text-xs sm:text-sm text-[#475569]">
                  {STAGES[activeStep]?.subtitle}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] px-4 py-2.5 text-right">
                <div className="text-xs font-medium text-[#475569]">
                  Сумма ({orderResult.quantity} шт.)
                </div>
                <div className="font-mono-num text-xl font-extrabold text-[#E11D48]">
                  {orderResult.estimatedTotal > 0
                    ? formatRub(orderResult.estimatedTotal)
                    : "По запросу"}
                </div>
                {orderResult.promoCode && (
                  <div className="mt-1 font-mono-num text-[11px] font-bold text-[#0F766E]">
                    Промокод: {orderResult.promoCode}
                  </div>
                )}
              </div>
            </div>

            <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {STAGES.map((stage, index) => {
                const completed = index <= activeStep;
                const current = index === activeStep;
                const matchingEntry = orderResult.statusHistory
                  ? [...orderResult.statusHistory]
                      .reverse()
                      .find((entry) => entry.status === stage.id)
                  : stage.id === "new"
                    ? { status: "new" as const, at: orderResult.createdAt }
                    : undefined;
                const stageTime = formatShortStageTime(matchingEntry?.at);
                return (
                  <li
                    key={stage.id}
                    className={`rounded-2xl border p-4 transition-colors ${
                      current
                        ? "border-[#E11D48] bg-rose-50/70 shadow-xs"
                        : completed
                          ? "border-[#0F766E]/40 bg-emerald-50/60"
                          : "border-[#E7E0D6] bg-[#FAF7F2] opacity-70"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-xl text-xs font-bold ${
                          current
                            ? "bg-[#E11D48] text-white"
                            : completed
                              ? "bg-[#0F766E] text-white"
                              : "bg-white text-[#64748B] border border-[#E7E0D6]"
                        }`}
                      >
                        {stage.icon === "clock" && <Clock className="h-4 w-4" />}
                        {stage.icon === "printer" && (
                          <Printer className="h-4 w-4" />
                        )}
                        {stage.icon === "package" && (
                          <PackageCheck className="h-4 w-4" />
                        )}
                        {stage.icon === "check" && (
                          <CheckCircle2 className="h-4 w-4" />
                        )}
                      </span>
                      <span className="font-mono-num text-xs font-bold text-[#64748B]">
                        {stageTime ?? `0${index + 1}`}
                      </span>
                    </div>
                    <div className="mt-3 font-display text-sm font-bold text-[#0F172A]">
                      {stage.title}
                    </div>
                    <p className="mt-1 text-xs leading-snug text-[#475569]">
                      {stage.subtitle}
                    </p>
                  </li>
                );
              })}
            </ol>

            <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 sm:grid-cols-12">
              <div className="sm:col-span-7 space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                  Состав заказа
                </div>
                <ul className="space-y-1.5 text-sm">
                  {orderResult.itemsSummary.map((item, idx) => (
                    <li key={`${orderResult.id}-${idx}`} className="font-medium text-[#0F172A]">
                      • {item.title} × {item.quantity} ({item.variantLabel})
                    </li>
                  ))}
                </ul>
              </div>
              <div className="sm:col-span-5 space-y-1.5 text-xs sm:text-sm">
                <div className="font-bold uppercase tracking-wider text-[#475569] text-xs">
                  Получение
                </div>
                <div className="font-semibold text-[#0F172A]">
                  {orderResult.deliveryMethod}
                </div>
                <div className="inline-flex items-start gap-1.5 text-xs text-[#475569]">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E11D48]" />
                  <span>
                    {settings.address} · {settings.hours}
                  </span>
                </div>
              </div>
            </div>

            <div className="print:hidden flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-4 py-2.5 text-sm font-bold text-[#0F172A] hover:border-[#0F172A]"
              >
                <Printer className="h-4 w-4 shrink-0" />
                <span>Распечатать квитанцию</span>
              </button>
              <a
                href={`${settings.whatsappUrl}?text=${encodeURIComponent(
                  `Здравствуйте! Подскажите, пожалуйста, по заказу ${orderResult.id}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#0D9488]"
              >
                <MessageCircle className="h-4 w-4 shrink-0" />
                <span>Уточнить в WhatsApp</span>
              </a>
              <a
                href={settings.telegramManagerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#0284C7] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#0369A1]"
              >
                <Send className="h-4 w-4 shrink-0" />
                <span>Написать в Telegram {settings.telegramManagerHandle}</span>
              </a>
            </div>

            {(orderResult.status === "ready" || orderResult.status === "done") &&
              reviewChannels.length > 0 && (
                <div className="print:hidden rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <Star className="mt-0.5 h-5 w-5 shrink-0 fill-amber-500 text-amber-500" />
                    <div>
                      <div className="font-display text-sm sm:text-base font-extrabold text-[#0F172A]">
                        Понравилось качество печати и подарки в «Почте Радости»?
                      </div>
                      <p className="mt-0.5 text-xs sm:text-sm text-[#475569]">
                        Поделитесь коротким отзывом и фото готового сувенира — это очень помогает нашей студии в ТРК «Галерея».
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {reviewChannels.map((ch) => (
                      <a
                        key={ch.id}
                        href={ch.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-4 py-2 text-xs sm:text-sm font-bold text-[#0F172A] hover:border-[#E11D48] hover:text-[#E11D48]"
                      >
                        <span>Оставить отзыв · {ch.platform}</span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
          </div>
        )}

        <div
          id="customer-cabinet"
          className="print:hidden rounded-3xl border border-[#E7E0D6] bg-white p-6 sm:p-8 shadow-xs space-y-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-dashed border-[#E7E0D6] pb-4">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 font-mono-num text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                <User className="h-3.5 w-3.5" />
                Личный кабинет покупателя
              </span>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F172A]">
                {cabinet
                  ? `Кабинет: ${cabinet.customer.displayName} (${cabinet.customer.maskedPhone})`
                  : "История ваших заказов и облако макетов"}
              </h2>
              <p className="text-xs sm:text-sm text-[#475569]">
                {cabinet
                  ? "Ваша история заказов в студии, быстрый повтор в корзину и сохранение макетов конструктора в SQLite."
                  : "Войдите по телефону и номеру заказа (или 4-значному PIN-коду), чтобы видеть все заказы и синхронизировать макеты между устройствами."}
              </p>
            </div>

            {cabinet && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E7E0D6] bg-[#FAF7F2] px-3 py-1 font-mono-num text-xs font-bold text-[#0F172A]">
                  <KeyRound className="h-3.5 w-3.5 text-[#0F766E]" />
                  <span>{cabinet.customer.hasPin ? "PIN активен" : "PIN не задан"}</span>
                </span>
                <button
                  type="button"
                  disabled={cabLoading}
                  onClick={() => void handleCabinetLogout()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-white px-3.5 py-2 text-xs sm:text-sm font-bold text-[#0F172A] hover:border-[#E11D48] hover:text-[#E11D48]"
                >
                  <LogOut className="h-4 w-4 shrink-0" />
                  <span>Выйти</span>
                </button>
              </div>
            )}
          </div>

          {!cabinetChecked ? (
            <p className="text-sm text-[#64748B]">Проверяем сессию личного кабинета...</p>
          ) : !cabinet ? (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <button
                  id="cabinet-mode-order"
                  type="button"
                  onClick={() => {
                    setCabinetMode("order");
                    setCabError(null);
                  }}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 py-2 text-xs sm:text-sm font-bold transition-colors ${
                    cabinetMode === "order"
                      ? "border-[#0F172A] bg-[#0F172A] text-white"
                      : "border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#0F172A]"
                  }`}
                >
                  <History className="h-4 w-4 shrink-0" />
                  <span>По телефону и заказу ORD-...</span>
                </button>
                <button
                  id="cabinet-mode-pin"
                  type="button"
                  onClick={() => {
                    setCabinetMode("pin");
                    setCabError(null);
                  }}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 py-2 text-xs sm:text-sm font-bold transition-colors ${
                    cabinetMode === "pin"
                      ? "border-[#0F766E] bg-[#0F766E] text-white"
                      : "border-[#E7E0D6] bg-[#FAF7F2] text-[#0F172A] hover:border-[#0F766E]"
                  }`}
                >
                  <KeyRound className="h-4 w-4 shrink-0" />
                  <span>По телефону и PIN-коду</span>
                </button>
              </div>

              <form
                id="cabinet-login-form"
                onSubmit={handleCabinetLogin}
                className="grid grid-cols-1 gap-3 sm:grid-cols-12"
              >
                <div className="sm:col-span-4">
                  <label
                    htmlFor="cabinet-phone"
                    className="mb-1.5 block text-xs sm:text-sm font-bold text-[#0F172A]"
                  >
                    Ваш телефон *
                  </label>
                  <input
                    id="cabinet-phone"
                    type="tel"
                    required
                    value={cabPhone}
                    onChange={(e) => setCabPhone(e.target.value)}
                    placeholder="+7 (928) 000-11-22"
                    className="min-h-[46px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 font-mono-num text-sm font-bold text-[#0F172A] focus:border-[#0F766E] focus:bg-white focus:outline-none"
                  />
                </div>

                {cabinetMode === "order" ? (
                  <div className="sm:col-span-5">
                    <label
                      htmlFor="cabinet-order-id"
                      className="mb-1.5 block text-xs sm:text-sm font-bold text-[#0F172A]"
                    >
                      Номер любого вашего заказа *
                    </label>
                    <input
                      id="cabinet-order-id"
                      type="text"
                      required
                      maxLength={24}
                      value={cabOrderId}
                      onChange={(e) => setCabOrderId(e.target.value.toUpperCase())}
                      placeholder="Например, ORD-1041"
                      className="min-h-[46px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 font-mono-num text-sm font-bold text-[#0F172A] focus:border-[#0F766E] focus:bg-white focus:outline-none"
                    />
                  </div>
                ) : (
                  <>
                    <div className="sm:col-span-3">
                      <label
                        htmlFor="cabinet-pin"
                        className="mb-1.5 block text-xs sm:text-sm font-bold text-[#0F172A]"
                      >
                        4-значный PIN *
                      </label>
                      <input
                        id="cabinet-pin"
                        type="password"
                        inputMode="numeric"
                        required
                        maxLength={4}
                        value={cabPin}
                        onChange={(e) =>
                          setCabPin(e.target.value.replace(/\D/g, "").slice(0, 4))
                        }
                        placeholder="••••"
                        className="min-h-[46px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 font-mono-num text-sm font-bold text-[#0F172A] focus:border-[#0F766E] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="cabinet-name"
                        className="mb-1.5 block text-xs sm:text-sm font-bold text-[#0F172A]"
                      >
                        Имя (если новый)
                      </label>
                      <input
                        id="cabinet-name"
                        type="text"
                        maxLength={40}
                        value={cabName}
                        onChange={(e) => setCabName(e.target.value)}
                        placeholder="Имя"
                        className="min-h-[46px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm font-medium text-[#0F172A] focus:border-[#0F766E] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </>
                )}

                <div className="flex items-end sm:col-span-3">
                  <button
                    type="submit"
                    disabled={cabLoading}
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#0D9488] disabled:opacity-50"
                  >
                    <User className="h-4 w-4 shrink-0" />
                    <span>{cabLoading ? "Вход..." : "Открыть кабинет"}</span>
                  </button>
                </div>
              </form>

              <p className="text-xs text-[#64748B]">
                Для защиты истории заказов (152-ФЗ): если по номеру уже были заявки в студии, первый вход подтверждается номером любого заказа <code className="font-mono-num">ORD-...</code>, после чего можно задать свой PIN-код.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              <form
                onSubmit={handleSavePin}
                className="flex flex-wrap items-end gap-3 rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4"
              >
                {cabinet.customer.hasPin && (
                  <div className="w-full sm:w-44">
                    <label
                      htmlFor="cabinet-current-pin"
                      className="mb-1 block text-xs font-bold text-[#0F172A]"
                    >
                      Текущий PIN
                    </label>
                    <input
                      id="cabinet-current-pin"
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={currentPinInput}
                      onChange={(e) =>
                        setCurrentPinInput(
                          e.target.value.replace(/\D/g, "").slice(0, 4)
                        )
                      }
                      placeholder="••••"
                      className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3.5 font-mono-num text-sm font-bold text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                    />
                  </div>
                )}
                <div className="flex-1 min-w-[200px]">
                  <label
                    htmlFor="cabinet-set-pin"
                    className="mb-1 block text-xs font-bold text-[#0F172A]"
                  >
                    {cabinet.customer.hasPin
                      ? "Новый 4-значный PIN-код входа"
                      : "Установить 4-значный PIN для быстрого входа без номера заказа"}
                  </label>
                  <input
                    id="cabinet-set-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={newPinInput}
                    onChange={(e) =>
                      setNewPinInput(e.target.value.replace(/\D/g, "").slice(0, 4))
                    }
                    placeholder="4 цифры, например 2580"
                    className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3.5 font-mono-num text-sm font-bold text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={
                    savingPin ||
                    newPinInput.length !== 4 ||
                    (cabinet.customer.hasPin && currentPinInput.length !== 4)
                  }
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#0F766E] disabled:opacity-50"
                >
                  <KeyRound className="h-4 w-4 shrink-0" />
                  <span>{savingPin ? "Сохраняем..." : "Сохранить PIN"}</span>
                </button>
              </form>

              {cabinet.loyalty && (
                <div className="rounded-2xl border border-[#0F766E]/25 bg-gradient-to-br from-[#FAF7F2] via-white to-emerald-50/70 p-4 sm:p-5 space-y-4 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-1.5 rounded-full bg-[#0F766E] px-2.5 py-0.5 text-[11px] font-bold text-white">
                        <Award className="h-3.5 w-3.5" />
                        <span>
                          Бонусная карта «Почта Радости» · {cabinet.loyalty.tier}
                        </span>
                      </div>
                      <div className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F172A] font-mono-num">
                        {cabinet.loyalty.balance.toLocaleString("ru-RU")} Б
                        <span className="ml-2 text-xs font-semibold text-[#0F766E]">
                          (1 Б = 1 ₽, кешбэк {cabinet.loyalty.cashbackPercent}%)
                        </span>
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#E7E0D6] bg-white px-3.5 py-2 text-right">
                      <div className="text-[11px] text-[#64748B]">
                        Выкуплено заказов
                      </div>
                      <div className="font-mono-num text-sm font-extrabold text-[#0F172A]">
                        {formatRub(cabinet.loyalty.totalSpentRub)}
                      </div>
                    </div>
                  </div>

                  {cabinet.loyalty.nextTierAtRub ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
                        <span>
                          До следующего уровня (
                          {cabinet.loyalty.cashbackPercent === 5 ? "7%" : "10%"})
                        </span>
                        <span className="font-mono-num font-bold text-[#0F172A]">
                          осталось{" "}
                          {formatRub(
                            Math.max(
                              0,
                              cabinet.loyalty.nextTierAtRub -
                                cabinet.loyalty.totalSpentRub
                            )
                          )}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[#E7E0D6]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#0F766E] to-[#10B981] transition-[width]"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.round(
                                (cabinet.loyalty.totalSpentRub /
                                  cabinet.loyalty.nextTierAtRub) *
                                  100
                              )
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs font-bold text-[#0F766E]">
                      Максимальный уровень VIP 10% кешбэка открыт — оплачивайте до
                      30% заказа баллами на этапе оформления.
                    </p>
                  )}

                  {cabinet.loyalty.history.length > 0 && (
                    <div className="border-t border-dashed border-[#E7E0D6] pt-3 space-y-1.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                        Последние операции
                      </div>
                      <ul className="space-y-1">
                        {cabinet.loyalty.history.slice(0, 6).map((entry) => {
                          const reasonLabel =
                            entry.reason === "order_earn"
                              ? "Кешбэк за заказ"
                              : entry.reason === "order_spend"
                                ? "Списание в заказе"
                                : entry.reason === "order_refund"
                                  ? "Возврат бонусов"
                                  : "Начисление студии";
                          return (
                            <li
                              key={entry.id}
                              className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]"
                            >
                              <span>
                                {reasonLabel}
                                {entry.orderId ? ` · ${entry.orderId}` : ""}
                              </span>
                              <span className="flex items-center gap-2 font-mono-num">
                                <span
                                  className={`font-extrabold ${
                                    entry.delta >= 0
                                      ? "text-[#0F766E]"
                                      : "text-[#E11D48]"
                                  }`}
                                >
                                  {entry.delta >= 0
                                    ? `+${entry.delta} Б`
                                    : `${entry.delta} Б`}
                                </span>
                                <span className="text-[11px] text-[#94A3B8]">
                                  {entry.createdAt.slice(0, 10)}
                                </span>
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-base sm:text-lg font-extrabold text-[#0F172A] inline-flex items-center gap-2">
                    <History className="h-5 w-5 text-[#E11D48]" />
                    <span>Мои заказы ({cabinet.orders.length})</span>
                  </h3>
                </div>

                {cabinet.orders.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#E7E0D6] bg-[#FAF7F2] p-5 text-sm text-[#475569]">
                    На этом номере пока нет оформленных онлайн-заявок. Соберите подарок в{" "}
                    <Link href="/catalog" className="font-bold text-[#E11D48] underline">
                      каталоге
                    </Link>{" "}
                    или{" "}
                    <Link href="/#calculator" className="font-bold text-[#0F766E] underline">
                      калькуляторе печати
                    </Link>
                    .
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {cabinet.orders.map((ord) => (
                      <div
                        key={ord.id}
                        className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono-num text-sm font-extrabold text-[#0F172A]">
                              {ord.id}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${CABINET_STATUS_BADGES[ord.status]}`}
                            >
                              {CABINET_STATUS_LABELS[ord.status]}
                            </span>
                          </div>
                          <div className="font-display text-sm font-bold text-[#0F172A] break-words">
                            {ord.serviceTitle}
                          </div>
                          <p className="text-xs text-[#475569] break-words">
                            {ord.variantLabel} · {ord.quantity} шт. ·{" "}
                            <strong className="font-mono-num text-[#0F172A]">
                              {ord.estimatedTotal > 0
                                ? formatRub(ord.estimatedTotal)
                                : "По запросу"}
                            </strong>
                          </p>
                          {((ord.bonusSpent && ord.bonusSpent > 0) ||
                            (ord.bonusEarned && ord.bonusEarned > 0)) && (
                            <div className="flex flex-wrap gap-1.5">
                              {ord.bonusSpent && ord.bonusSpent > 0 ? (
                                <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 font-mono-num text-[11px] font-bold text-[#E11D48]">
                                  Списано −{ord.bonusSpent} Б
                                </span>
                              ) : null}
                              {ord.bonusEarned && ord.bonusEarned > 0 ? (
                                <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono-num text-[11px] font-bold text-[#0F766E]">
                                  Кешбэк +{ord.bonusEarned} Б
                                </span>
                              ) : null}
                            </div>
                          )}
                          {ord.customText &&
                            ord.customText !== "Без дополнительной надписи" && (
                              <p className="text-xs text-[#64748B] break-words">
                                Надпись: «{ord.customText}»
                              </p>
                            )}
                          <p className="text-[11px] font-mono-num text-[#64748B]">
                            {formatShortStageTime(ord.createdAt) ?? ord.createdAt.slice(0, 10)} ·{" "}
                            {ord.deliveryMethod}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleSelectCabinetOrderForTrack(ord)}
                            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#0F766E]"
                          >
                            <Search className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
                            <span>Этапы</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRepeatOrder(ord)}
                            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#E11D48] px-3 py-2 text-xs font-bold text-white hover:bg-[#BE123C]"
                          >
                            <ShoppingBag className="h-3.5 w-3.5 shrink-0" />
                            <span>Повторить заказ</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3 border-t border-dashed border-[#E7E0D6] pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-base sm:text-lg font-extrabold text-[#0F172A] inline-flex items-center gap-2">
                    <Cloud className="h-5 w-5 text-[#0284C7]" />
                    <span>Мои макеты в облаке ({cabinet.drafts.length})</span>
                  </h3>

                  {localDrafts.length > 0 && (
                    <button
                      type="button"
                      disabled={syncingDrafts}
                      onClick={() => void handleSyncLocalDraftsToCloud()}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#0284C7] bg-sky-50 px-3.5 py-2 text-xs font-bold text-[#0369A1] hover:bg-[#0284C7] hover:text-white disabled:opacity-50"
                    >
                      <CloudUpload className="h-4 w-4 shrink-0" />
                      <span>
                        {syncingDrafts
                          ? "Загрузка..."
                          : `Синхронизировать с устройства (${localDrafts.length})`}
                      </span>
                    </button>
                  )}
                </div>

                {cabinet.drafts.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#E7E0D6] bg-[#FAF7F2] p-5 text-sm text-[#475569]">
                    Облачных макетов пока нет. Нажмите «Сохранить макет» в конструкторе кружек/футболок — макет автоматически сохранится в ваш кабинет.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {cabinet.drafts.map((draft) => {
                      const parsed = parseDraftCustomizationJson(
                        draft.customizationJson
                      );
                      const hasPhoto = isSafeImageDataUrl(parsed.photoDataUrl);
                      return (
                        <div
                          key={draft.id}
                          className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 flex flex-col justify-between gap-3"
                        >
                          <div className="flex items-start gap-3">
                            {hasPhoto ? (
                              <div
                                role="img"
                                aria-label={draft.title}
                                className="h-14 w-14 shrink-0 rounded-xl border border-[#E7E0D6] bg-white bg-cover bg-center"
                                style={{
                                  backgroundImage: `url("${parsed.photoDataUrl}")`,
                                }}
                              />
                            ) : (
                              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-[#E7E0D6] bg-white text-[#64748B]">
                                <Layers className="h-5 w-5" />
                              </div>
                            )}
                            <div className="min-w-0 space-y-0.5">
                              <div className="font-display text-sm font-bold text-[#0F172A] break-words">
                                {draft.serviceLabel}
                              </div>
                              {draft.customText && (
                                <p className="text-xs text-[#475569] break-words">
                                  «{draft.customText}»
                                </p>
                              )}
                              <p className="font-mono-num text-[11px] text-[#64748B]">
                                {formatShortStageTime(draft.updatedAt) ?? draft.updatedAt.slice(0, 10)}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => handleRestoreCloudDraft(draft)}
                              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] px-3 py-2 text-xs font-bold text-white hover:bg-[#0284C7]"
                            >
                              <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                              <span>Открыть в конструкторе</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteCloudDraft(draft.id)}
                              aria-label={`Удалить макет ${draft.serviceLabel}`}
                              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-[#E11D48] hover:bg-[#E11D48] hover:text-white"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {cabError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900"
            >
              {cabError}
            </div>
          )}

          {cabNotice && (
            <div
              role="status"
              className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-950"
            >
              {cabNotice}
            </div>
          )}
        </div>

        <div className="print:hidden flex flex-wrap gap-3">
          <Link
            href="/catalog"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-white px-5 py-2 text-sm font-bold text-[#0F172A] hover:border-[#E11D48]"
          >
            Перейти в каталог подарков
          </Link>
          <Link
            href="/services"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-white px-5 py-2 text-sm font-bold text-[#0F172A] hover:border-[#E11D48]"
          >
            Услуги фотопечати
          </Link>
        </div>
      </div>
    </section>
  );
}
