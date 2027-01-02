"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  ExternalLink,
  Gift,
  Inbox,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  MessageSquareText,
  Printer,
  Settings,
  Tag,
  Users,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { AdminOverviewTab } from "@/components/admin/AdminOverviewTab";
import {
  AdminOrdersTab,
  type ManualOrderInput,
} from "@/components/admin/AdminOrdersTab";
import {
  AdminPortfolioTab,
  AdminProductsTab,
  AdminServicesTab,
} from "@/components/admin/AdminCatalogTabs";
import { AdminAnalyticsTab } from "@/components/admin/AdminAnalyticsTab";
import { AdminEngagementTab } from "@/components/admin/AdminEngagementTab";
import { AdminSettingsTab } from "@/components/admin/AdminSettingsTab";
import { AdminStaffTab } from "@/components/admin/AdminStaffTab";
import { AdminStructureTab } from "@/components/admin/AdminStructureTab";
import {
  type AdminTab,
  formatServicePriceDisplay,
} from "@/components/admin/AdminShared";
import type {
  AdminActor,
  AdminRole,
  CustomerReview,
  OrderLead,
  OrderStatus,
  PortfolioItem,
  ProductItem,
  PromoCode,
  ServiceItem,
  ShopSettings,
  SocialChannel,
  StoreDatabase,
  StorefrontLayoutConfig,
} from "@/types/cms";

function moveArrayItem<T>(
  list: T[],
  index: number,
  direction: "up" | "down"
): T[] {
  const target = direction === "up" ? index - 1 : index + 1;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved);
  return next;
}

interface AdminDashboardClientProps {
  initialDb: StoreDatabase | null;
  initialAuthenticated: boolean;
  initialActor?: AdminActor | null;
  telegramConfigured?: boolean;
}

const ROLE_TITLES: Record<AdminRole, string> = {
  owner: "Владелец студии",
  master: "Мастер печати",
  cashier: "Кассир зала",
};

/**
 * Client-side CMS dashboard managing SQLite WAL database via role-gated /api/* endpoints.
 */
export function AdminDashboardClient({
  initialDb,
  initialAuthenticated,
  initialActor = null,
  telegramConfigured = false,
}: AdminDashboardClientProps) {
  const [authenticated, setAuthenticated] = useState<boolean>(
    initialAuthenticated && initialDb !== null
  );
  const [actor, setActor] = useState<AdminActor | null>(initialActor);
  const [loginInput, setLoginInput] = useState<string>("");
  const [passwordInput, setPasswordInput] = useState<string>("");
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [db, setDb] = useState<StoreDatabase | null>(initialDb);
  const [savedDb, setSavedDb] = useState<StoreDatabase | null>(initialDb);
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [saving, setSaving] = useState<boolean>(false);
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const fallbackPhotoUrl =
    db?.services[0]?.imageUrl ?? db?.portfolio[0]?.imageUrl ?? "";

  const dirtySections = useMemo(() => {
    if (!db || !savedDb) {
      return {
        orders: false,
        services: false,
        products: false,
        portfolio: false,
        structure: false,
        reviews: false,
        socials: false,
        settings: false,
        promos: false,
      };
    }
    return {
      orders: JSON.stringify(db.orders) !== JSON.stringify(savedDb.orders),
      services: JSON.stringify(db.services) !== JSON.stringify(savedDb.services),
      products: JSON.stringify(db.products) !== JSON.stringify(savedDb.products),
      portfolio:
        JSON.stringify(db.portfolio) !== JSON.stringify(savedDb.portfolio),
      structure:
        JSON.stringify(db.settings.layout ?? null) !==
        JSON.stringify(savedDb.settings.layout ?? null),
      reviews: JSON.stringify(db.reviews) !== JSON.stringify(savedDb.reviews),
      socials: JSON.stringify(db.socials) !== JSON.stringify(savedDb.socials),
      settings:
        JSON.stringify({ ...db.settings, layout: undefined }) !==
        JSON.stringify({ ...savedDb.settings, layout: undefined }),
      promos:
        JSON.stringify(db.promos ?? []) !== JSON.stringify(savedDb.promos ?? []),
    };
  }, [db, savedDb]);

  const dirtyCommentIds = useMemo(() => {
    const ids = new Set<string>();
    if (!db || !savedDb) return ids;
    const savedById = new Map(savedDb.orders.map((ord) => [ord.id, ord.comment ?? ""]));
    for (const ord of db.orders) {
      if ((ord.comment ?? "") !== (savedById.get(ord.id) ?? "")) {
        ids.add(ord.id);
      }
    }
    return ids;
  }, [db, savedDb]);

  const unsavedEntries = useMemo(() => {
    const list: Array<{ tab: AdminTab; label: string }> = [];
    if (dirtySections.orders) list.push({ tab: "orders", label: "Заявки" });
    if (dirtySections.services) list.push({ tab: "services", label: "Услуги" });
    if (dirtySections.products) list.push({ tab: "products", label: "Товары" });
    if (dirtySections.portfolio) list.push({ tab: "portfolio", label: "Портфолио" });
    if (dirtySections.structure || dirtySections.reviews || dirtySections.socials) {
      list.push({ tab: "structure", label: "Структура / Отзывы / Соцсети" });
    }
    if (dirtySections.settings || dirtySections.promos) {
      list.push({ tab: "settings", label: "Настройки / Промокоды" });
    }
    return list;
  }, [dirtySections]);

  const hasAnyUnsaved = unsavedEntries.length > 0;

  useEffect(() => {
    if (!authenticated || !hasAnyUnsaved) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [authenticated, hasAnyUnsaved]);

  async function handleLoginSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthError(null);
    setAuthLoading(true);

    try {
      const authRes = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(loginInput.trim() ? { login: loginInput.trim() } : {}),
          password: passwordInput,
        }),
      });

      const authPayload = (await authRes.json()) as {
        ok?: boolean;
        actor?: AdminActor;
        error?: string;
      };

      if (!authRes.ok || !authPayload.ok) {
        setAuthError(
          authPayload.error || "Неверный логин/пароль или доступ временно ограничен."
        );
        return;
      }

      const cmsRes = await fetch("/api/cms", { cache: "no-store" });
      if (!cmsRes.ok) {
        setAuthError("Не удалось загрузить базу данных после входа.");
        return;
      }
      const freshDb = (await cmsRes.json()) as StoreDatabase;
      setDb(freshDb);
      setSavedDb(freshDb);
      setActor(
        authPayload.actor ?? {
          role: "owner",
          login: "owner",
          name: "Владелец студии",
        }
      );
      setActiveTab("overview");
      setAuthenticated(true);
      setLoginInput("");
      setPasswordInput("");
    } catch {
      setAuthError("Сетевая ошибка при проверке пароля.");
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleLogout() {
    try {
      await fetch("/api/admin/auth", { method: "DELETE" });
    } catch {
      // Clear local state regardless of network hiccup
    }
    setAuthenticated(false);
    setActor(null);
    setDb(null);
    setSavedDb(null);
    setActiveTab("overview");
    setLoginInput("");
    setPasswordInput("");
    setNotice(null);
  }

  async function savePatch(
    patch: {
      settings?: Partial<ShopSettings>;
      services?: ServiceItem[];
      portfolio?: PortfolioItem[];
      products?: ProductItem[];
      reviews?: CustomerReview[];
      socials?: SocialChannel[];
      orders?: OrderLead[];
      promos?: PromoCode[];
    },
    successMessage: string
  ): Promise<boolean> {
    setSaving(true);
    setNotice(null);

    try {
      const response = await fetch("/api/cms", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });

      const payload = (await response.json()) as {
        ok?: boolean;
        data?: StoreDatabase;
        error?: string;
      };

      if (!response.ok || !payload.data) {
        setNotice({
          type: "error",
          text: payload.error || "Ошибка сохранения изменений.",
        });
        return false;
      }

      const committed = payload.data;
      setSavedDb(committed);
      setDb((prev) => {
        if (!prev) return committed;

        let nextSettings = prev.settings;
        if (patch.settings !== undefined) {
          const patchKeys = Object.keys(patch.settings);
          const isLayoutOnlyPatch =
            patchKeys.length === 1 && patchKeys[0] === "layout";
          const omitsLayout = patch.settings.layout === undefined;
          if (isLayoutOnlyPatch) {
            nextSettings = {
              ...prev.settings,
              layout: committed.settings.layout,
            };
          } else if (omitsLayout) {
            nextSettings = {
              ...committed.settings,
              layout: prev.settings.layout,
            };
          } else {
            nextSettings = committed.settings;
          }
        }

        return {
          ...prev,
          settings: nextSettings,
          services:
            patch.services !== undefined ? committed.services : prev.services,
          portfolio:
            patch.portfolio !== undefined ? committed.portfolio : prev.portfolio,
          products:
            patch.products !== undefined ? committed.products : prev.products,
          reviews:
            patch.reviews !== undefined ? committed.reviews : prev.reviews,
          socials:
            patch.socials !== undefined ? committed.socials : prev.socials,
          orders: patch.orders !== undefined ? committed.orders : prev.orders,
          promos: patch.promos !== undefined ? committed.promos : prev.promos,
          auditLog: committed.auditLog ?? prev.auditLog,
        };
      });
      setNotice({ type: "success", text: successMessage });
      return true;
    } catch {
      setNotice({
        type: "error",
        text: "Сетевая ошибка при сохранении в /api/cms.",
      });
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleImportJson(file: File) {
    setSaving(true);
    setNotice(null);
    try {
      const rawText = await file.text();
      const parsed = JSON.parse(rawText) as unknown;
      const response = await fetch("/api/cms", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "import", backup: parsed }),
      });

      const payload = (await response.json()) as {
        ok?: boolean;
        data?: StoreDatabase;
        error?: string;
      };

      if (!response.ok || !payload.data) {
        setNotice({
          type: "error",
          text: payload.error || "Не удалось импортировать JSON.",
        });
        return;
      }

      setDb(payload.data);
      setSavedDb(payload.data);
      setNotice({
        type: "success",
        text: "Резервная копия JSON проверена, очищена и восстановлена!",
      });
    } catch {
      setNotice({
        type: "error",
        text: "Некорректный JSON-файл резервной копии.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleResetDb() {
    if (
      !window.confirm(
        "Сбросить все услуги, портфолио, товары, заявки и настройки к исходным данным?"
      )
    ) {
      return;
    }

    setSaving(true);
    setNotice(null);

    try {
      const response = await fetch("/api/cms", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset" }),
      });

      const payload = (await response.json()) as {
        ok?: boolean;
        data?: StoreDatabase;
        error?: string;
      };

      if (!response.ok || !payload.data) {
        setNotice({
          type: "error",
          text: payload.error || "Не удалось сбросить базу данных.",
        });
        return;
      }

      setDb(payload.data);
      setSavedDb(payload.data);
      setNotice({
        type: "success",
        text: "База данных SQLite восстановлена к исходным данным.",
      });
    } catch {
      setNotice({
        type: "error",
        text: "Сетевая ошибка при сбросе базы данных.",
      });
    } finally {
      setSaving(false);
    }
  }

  function handleExportJson() {
    if (!db) return;
    const blob = new Blob([JSON.stringify(db, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `pochta-radosti-db-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function updateServiceField<K extends keyof ServiceItem>(
    index: number,
    key: K,
    value: ServiceItem[K]
  ) {
    setDb((prev) => {
      if (!prev) return prev;
      const next = [...prev.services];
      const current = next[index];
      if (!current) return prev;
      const updated: ServiceItem = { ...current, [key]: value };
      if (
        key === "title" &&
        current.id.startsWith("srv-custom-") &&
        (current.shortLabel === "Новая услуга" ||
          current.shortLabel === current.title.trim().slice(0, 32))
      ) {
        updated.shortLabel = String(value).trim().slice(0, 32) || "Новая услуга";
      }
      if (key === "priceOrder" || key === "priceStock") {
        updated.priceDisplay = formatServicePriceDisplay(
          updated.priceOrder,
          updated.priceStock
        );
      }
      next[index] = updated;
      return { ...prev, services: next };
    });
  }

  function handleAddService() {
    const id = `srv-custom-${Date.now()}`;
    const newItem: ServiceItem = {
      id,
      title: "Новая услуга печати",
      shortLabel: "Новая услуга",
      category: "souvenirs_puzzles",
      priceOrder: 500,
      priceStock: null,
      priceDisplay: "500 ₽ на заказ",
      turnaround: "От 1 часа",
      description: "Описание новой услуги печати в студии Почта Радости.",
      specs: [{ label: "Готовность", value: "От 1 часа" }],
      badge: "Новинка",
      featured: false,
      active: true,
      wholesaleEligible: false,
      mockupType: "mug",
      imageUrl: fallbackPhotoUrl,
    };
    setDb((prev) =>
      prev ? { ...prev, services: [newItem, ...prev.services] } : prev
    );
  }

  function handleDeleteService(id: string) {
    setDb((prev) =>
      prev
        ? {
            ...prev,
            services: prev.services.filter((srv) => srv.id !== id),
          }
        : prev
    );
  }

  function handleMoveCollection(
    section: "services" | "portfolio" | "products",
    index: number,
    direction: "up" | "down"
  ) {
    setDb((prev) => {
      if (!prev) return prev;
      if (section === "services") {
        return {
          ...prev,
          services: moveArrayItem(prev.services, index, direction),
        };
      }
      if (section === "portfolio") {
        return {
          ...prev,
          portfolio: moveArrayItem(prev.portfolio, index, direction),
        };
      }
      return {
        ...prev,
        products: moveArrayItem(prev.products, index, direction),
      };
    });
  }

  function handleUpdateLayout(nextLayout: StorefrontLayoutConfig) {
    setDb((prev) =>
      prev
        ? {
            ...prev,
            settings: { ...prev.settings, layout: nextLayout },
          }
        : prev
    );
  }

  function updatePortfolioField<K extends keyof PortfolioItem>(
    index: number,
    key: K,
    value: PortfolioItem[K]
  ) {
    setDb((prev) => {
      if (!prev) return prev;
      const next = [...prev.portfolio];
      const current = next[index];
      if (!current) return prev;
      const updated: PortfolioItem = { ...current, [key]: value };
      if (
        key === "title" &&
        current.id.startsWith("port-") &&
        (current.shortLabel === "Новая работа" ||
          current.shortLabel === current.title.trim().slice(0, 32))
      ) {
        updated.shortLabel = String(value).trim().slice(0, 32) || "Новая работа";
      }
      next[index] = updated;
      return { ...prev, portfolio: next };
    });
  }

  function handleAddPortfolio() {
    const newItem: PortfolioItem = {
      id: `port-${Date.now()}`,
      title: "Новый пример работы студии",
      shortLabel: "Новая работа",
      category: "mugs",
      description: "Индивидуальный подарок с аккуратной печатью и упаковкой.",
      priceTag: "400 ₽",
      turnaroundTag: "От 30 минут",
      imageUrl: fallbackPhotoUrl,
      sourcePlatform: "Telegram @pochtaradosti",
      sourceUrl: db?.settings.telegramMainUrl ?? "https://t.me/pochtaradosti",
      featured: false,
    };
    setDb((prev) =>
      prev ? { ...prev, portfolio: [newItem, ...prev.portfolio] } : prev
    );
  }

  function handleDeletePortfolio(id: string) {
    setDb((prev) =>
      prev
        ? {
            ...prev,
            portfolio: prev.portfolio.filter((item) => item.id !== id),
          }
        : prev
    );
  }

  function updateProductField<K extends keyof ProductItem>(
    index: number,
    key: K,
    value: ProductItem[K]
  ) {
    setDb((prev) => {
      if (!prev) return prev;
      const next = [...prev.products];
      const current = next[index];
      if (!current) return prev;
      const updated: ProductItem = { ...current, [key]: value };
      if (
        key === "title" &&
        current.id.startsWith("prod-") &&
        (current.shortLabel === "Новый товар" ||
          current.shortLabel === current.title.trim().slice(0, 32))
      ) {
        updated.shortLabel = String(value).trim().slice(0, 32) || "Новый товар";
      }
      next[index] = updated;
      return { ...prev, products: next };
    });
  }

  function handleAddProduct() {
    const newItem: ProductItem = {
      id: `prod-${Date.now()}`,
      title: "Новый подарочный товар в зале",
      shortLabel: "Новый товар",
      category: "anime_kpop",
      priceDisplay: "от 350 ₽",
      inStock: true,
      description: "Новое поступление на витрине в ТРК «Галерея» (-1 этаж).",
      badge: "Новое",
      imageUrl: fallbackPhotoUrl,
    };
    setDb((prev) =>
      prev ? { ...prev, products: [newItem, ...prev.products] } : prev
    );
  }

  function handleDeleteProduct(id: string) {
    setDb((prev) =>
      prev
        ? {
            ...prev,
            products: prev.products.filter((item) => item.id !== id),
          }
        : prev
    );
  }

  async function updateOrderStatus(orderId: string, status: OrderStatus) {
    if (!db) return;
    const targetOrder = db.orders.find((order) => order.id === orderId);
    if (!targetOrder) return;

    setSaving(true);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/orders/${encodeURIComponent(orderId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        }
      );

      const payload = (await response.json()) as {
        ok?: boolean;
        order?: OrderLead;
        error?: string;
      };

      if (!response.ok || !payload.order) {
        setNotice({
          type: "error",
          text:
            payload.error || `Не удалось обновить статус заказа ${orderId}.`,
        });
        return;
      }

      const updatedOrder = payload.order;
      const patchOrders = (orders: OrderLead[]) =>
        orders.map((order) => (order.id === orderId ? updatedOrder : order));

      setDb((prev) =>
        prev ? { ...prev, orders: patchOrders(prev.orders) } : prev
      );
      setSavedDb((prev) =>
        prev ? { ...prev, orders: patchOrders(prev.orders) } : prev
      );
      setNotice({
        type: "success",
        text: `Статус заказа ${orderId} обновлён в SQLite!`,
      });
    } catch {
      setNotice({
        type: "error",
        text: `Сетевая ошибка при обновлении статуса ${orderId}.`,
      });
    } finally {
      setSaving(false);
    }
  }

  function updateOrderComment(orderId: string, comment: string) {
    setDb((prev) =>
      prev
        ? {
            ...prev,
            orders: prev.orders.map((order) =>
              order.id === orderId ? { ...order, comment } : order
            ),
          }
        : prev
    );
  }

  async function saveOrderComment(orderId: string) {
    if (!db) return;
    const targetOrder = db.orders.find((order) => order.id === orderId);
    if (!targetOrder) return;

    setSaving(true);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/orders/${encodeURIComponent(orderId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ comment: targetOrder.comment ?? "" }),
        }
      );

      const payload = (await response.json()) as {
        ok?: boolean;
        order?: OrderLead;
        error?: string;
      };

      if (!response.ok || !payload.order) {
        setNotice({
          type: "error",
          text:
            payload.error || `Не удалось сохранить заметку к заказу ${orderId}.`,
        });
        return;
      }

      const updatedOrder = payload.order;
      const patchOrders = (orders: OrderLead[]) =>
        orders.map((order) => (order.id === orderId ? updatedOrder : order));

      setDb((prev) =>
        prev ? { ...prev, orders: patchOrders(prev.orders) } : prev
      );
      setSavedDb((prev) =>
        prev ? { ...prev, orders: patchOrders(prev.orders) } : prev
      );
      setNotice({
        type: "success",
        text: `Заметка мастера к заказу ${orderId} сохранена в SQLite!`,
      });
    } catch {
      setNotice({
        type: "error",
        text: `Сетевая ошибка при сохранении заметки ${orderId}.`,
      });
    } finally {
      setSaving(false);
    }
  }

  function handleAddReview() {
    const newReview: CustomerReview = {
      id: `rev-${Date.now()}`,
      author: "Новый покупатель",
      badge: "Гость студии",
      date: new Date().toLocaleDateString("ru-RU"),
      rating: 5,
      source: "Яндекс Карты",
      text: "Отличная печать и быстрая выдача в ТРК «Галерея»!",
      serviceTag: "Кружка с фото",
    };
    setDb((prev) =>
      prev ? { ...prev, reviews: [newReview, ...prev.reviews] } : prev
    );
  }

  function updateReviewField<K extends keyof CustomerReview>(
    index: number,
    key: K,
    value: CustomerReview[K]
  ) {
    setDb((prev) => {
      if (!prev) return prev;
      const next = [...prev.reviews];
      if (!next[index]) return prev;
      next[index] = { ...next[index], [key]: value };
      return { ...prev, reviews: next };
    });
  }

  function handleMoveReview(index: number, direction: "up" | "down") {
    setDb((prev) =>
      prev
        ? { ...prev, reviews: moveArrayItem(prev.reviews, index, direction) }
        : prev
    );
  }

  function handleDeleteReview(id: string) {
    setDb((prev) =>
      prev
        ? {
            ...prev,
            reviews: prev.reviews.filter((item) => item.id !== id),
          }
        : prev
    );
  }

  function updateSocialField<K extends keyof SocialChannel>(
    index: number,
    key: K,
    value: SocialChannel[K]
  ) {
    setDb((prev) => {
      if (!prev) return prev;
      const next = [...prev.socials];
      if (!next[index]) return prev;
      next[index] = { ...next[index], [key]: value };
      return { ...prev, socials: next };
    });
  }

  function handleMoveSocial(index: number, direction: "up" | "down") {
    setDb((prev) =>
      prev
        ? { ...prev, socials: moveArrayItem(prev.socials, index, direction) }
        : prev
    );
  }

  async function handleCreateManualOrder(
    input: ManualOrderInput
  ): Promise<boolean> {
    if (!db) return false;
    setSaving(true);
    setNotice(null);
    try {
      const response = await fetch("/api/admin/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: input.customerName.trim(),
          customerPhone: input.customerPhone.trim(),
          serviceTitle: input.serviceTitle.trim() || "Заказ в студии",
          variantLabel: input.variantLabel.trim() || "Оформлен в зале",
          quantity: Math.max(1, Math.min(500, Math.round(input.quantity))),
          customText: input.customText.trim() || "Без дополнительной надписи",
          deliveryMethod:
            input.deliveryMethod.trim() || "Самовывоз: ТРК «Галерея», -1 этаж",
          estimatedTotal: Math.max(0, Math.round(input.estimatedTotal)),
          status: input.status,
          comment: input.comment?.trim() || undefined,
        }),
      });

      const payload = (await response.json()) as {
        ok?: boolean;
        order?: OrderLead;
        error?: string;
      };

      if (!response.ok || !payload.order) {
        setNotice({
          type: "error",
          text: payload.error || "Не удалось оформить заказ в зале.",
        });
        return false;
      }

      const createdOrder = payload.order;
      setDb((prev) =>
        prev ? { ...prev, orders: [createdOrder, ...prev.orders] } : prev
      );
      setSavedDb((prev) =>
        prev ? { ...prev, orders: [createdOrder, ...prev.orders] } : prev
      );
      setNotice({
        type: "success",
        text: `Заказ ${createdOrder.id} оформлен и сохранён в SQLite!`,
      });
      return true;
    } catch {
      setNotice({
        type: "error",
        text: "Сетевая ошибка при оформлении заказа в зале.",
      });
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function saveNonOwnerOrderComments(): Promise<boolean> {
    if (!db) return false;
    const idsToSave = Array.from(dirtyCommentIds);
    if (idsToSave.length === 0) {
      setNotice({
        type: "success",
        text: "Все статусы и заметки заявок уже сохранены в SQLite.",
      });
      return true;
    }
    setSaving(true);
    setNotice(null);
    try {
      const updatedById = new Map<string, OrderLead>();
      for (const id of idsToSave) {
        const target = db.orders.find((o) => o.id === id);
        if (!target) continue;
        const res = await fetch(`/api/orders/${encodeURIComponent(id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ comment: target.comment ?? "" }),
        });
        const payload = (await res.json()) as {
          ok?: boolean;
          order?: OrderLead;
          error?: string;
        };
        if (!res.ok || !payload.order) {
          setNotice({
            type: "error",
            text: payload.error || `Не удалось сохранить заметку ${id}.`,
          });
          return false;
        }
        updatedById.set(id, payload.order);
      }
      const mergeOrders = (orders: OrderLead[]) =>
        orders.map((order) => updatedById.get(order.id) ?? order);
      setDb((prev) =>
        prev ? { ...prev, orders: mergeOrders(prev.orders) } : prev
      );
      setSavedDb((prev) =>
        prev ? { ...prev, orders: mergeOrders(prev.orders) } : prev
      );
      setNotice({
        type: "success",
        text: "Заметки к заявкам сохранены в SQLite!",
      });
      return true;
    } catch {
      setNotice({
        type: "error",
        text: "Сетевая ошибка при сохранении заметок.",
      });
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function deleteOrder(orderId: string) {
    if (!db) return;
    setSaving(true);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/orders/${encodeURIComponent(orderId)}`,
        {
          method: "DELETE",
        }
      );

      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        setNotice({
          type: "error",
          text: payload.error || `Не удалось удалить заказ ${orderId}.`,
        });
        return;
      }

      const dropOrder = (orders: OrderLead[]) =>
        orders.filter((order) => order.id !== orderId);

      setDb((prev) =>
        prev ? { ...prev, orders: dropOrder(prev.orders) } : prev
      );
      setSavedDb((prev) =>
        prev ? { ...prev, orders: dropOrder(prev.orders) } : prev
      );
      setNotice({
        type: "success",
        text: `Заказ ${orderId} удалён из SQLite.`,
      });
    } catch {
      setNotice({
        type: "error",
        text: `Сетевая ошибка при удалении заказа ${orderId}.`,
      });
    } finally {
      setSaving(false);
    }
  }

  function updateSettingField<K extends keyof ShopSettings>(
    key: K,
    value: ShopSettings[K]
  ) {
    setDb((prev) =>
      prev
        ? {
            ...prev,
            settings: { ...prev.settings, [key]: value },
          }
        : prev
    );
  }

  function handleAddPromo() {
    const newPromo: PromoCode = {
      id: `promo-${Date.now()}`,
      code: `SALE${Math.floor(10 + Math.random() * 89)}`,
      label: "Новая акция студии печати",
      discountType: "percent",
      value: 10,
      minOrderTotal: 500,
      active: true,
    };
    setDb((prev) =>
      prev ? { ...prev, promos: [newPromo, ...(prev.promos ?? [])] } : prev
    );
  }

  function updatePromoField<K extends keyof PromoCode>(
    id: string,
    key: K,
    value: PromoCode[K]
  ) {
    setDb((prev) =>
      prev
        ? {
            ...prev,
            promos: (prev.promos ?? []).map((item) =>
              item.id === id ? { ...item, [key]: value } : item
            ),
          }
        : prev
    );
  }

  function deletePromo(id: string) {
    setDb((prev) =>
      prev
        ? {
            ...prev,
            promos: (prev.promos ?? []).filter((item) => item.id !== id),
          }
        : prev
    );
  }

  if (!authenticated || !db) {
    return (
      <div className="studio-paper-grid flex min-h-screen items-center justify-center p-4">
        <div className="postal-airmail-border w-full max-w-md rounded-3xl p-2 shadow-xl">
          <div className="rounded-[20px] bg-white p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between gap-3">
              <BrandLogo variant="stamp" size="sm" />
              <Link
                href="/"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E7E0D6] px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#E11D48]"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>На сайт</span>
              </Link>
            </div>

            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-[#E11D48]">
                <Lock className="h-3.5 w-3.5" />
                <span>Защищённый вход · Нальчик</span>
              </div>
              <h1 className="font-display text-2xl font-extrabold text-[#0F172A]">
                Вход в панель управления
              </h1>
              <p className="text-sm text-[#475569]">
                Раздел защищён серверной сессией (HttpOnly HMAC-SHA256) и
                ограничением числа попыток входа.
              </p>
            </div>

            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="admin-login"
                  className="mb-1.5 block text-sm font-bold text-[#0F172A]"
                >
                  Логин сотрудника{" "}
                  <span className="font-normal text-xs text-[#64748B]">
                    (необязательно для владельца)
                  </span>
                </label>
                <input
                  id="admin-login"
                  type="text"
                  autoComplete="username"
                  value={loginInput}
                  onChange={(event) => setLoginInput(event.target.value)}
                  placeholder="owner или логин мастера"
                  className="min-h-[46px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-4 font-mono-num text-sm font-medium text-[#0F172A] focus:border-[#E11D48] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-password"
                  className="mb-1.5 block text-sm font-bold text-[#0F172A]"
                >
                  Пароль
                </label>
                <input
                  id="admin-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={passwordInput}
                  onChange={(event) => setPasswordInput(event.target.value)}
                  placeholder="Введите пароль"
                  className="min-h-[46px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-4 text-sm font-medium text-[#0F172A] focus:border-[#E11D48] focus:bg-white focus:outline-none"
                />
              </div>

              {authError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-rose-900"
                >
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading || passwordInput.length === 0}
                className="flex min-h-[46px] w-full items-center justify-center rounded-xl bg-[#0F172A] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#E11D48] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
              >
                {authLoading ? "Проверка..." : "Войти"}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const actorRole: AdminRole = actor?.role ?? "owner";
  const allowedTabIds = new Set<AdminTab>(
    actorRole === "owner"
      ? [
          "overview",
          "orders",
          "services",
          "products",
          "portfolio",
          "structure",
          "analytics",
          "engagement",
          "staff",
          "settings",
        ]
      : actorRole === "master"
        ? ["overview", "orders", "services", "portfolio", "engagement"]
        : ["overview", "orders", "products", "engagement"]
  );

  const allTabs: Array<{
    id: AdminTab;
    label: string;
    icon: React.ReactNode;
    dirty?: boolean;
  }> = [
    {
      id: "overview",
      label: "Обзор",
      icon: <LayoutDashboard className="h-4 w-4 shrink-0" />,
    },
    {
      id: "orders",
      label: `Заявки (${db.orders.length})`,
      icon: <Inbox className="h-4 w-4 shrink-0" />,
      dirty: dirtySections.orders,
    },
    {
      id: "services",
      label: `Услуги (${db.services.length})`,
      icon: <Printer className="h-4 w-4 shrink-0" />,
      dirty: dirtySections.services,
    },
    {
      id: "products",
      label: `Товары (${db.products.length})`,
      icon: <Tag className="h-4 w-4 shrink-0" />,
      dirty: dirtySections.products,
    },
    {
      id: "portfolio",
      label: `Портфолио (${db.portfolio.length})`,
      icon: <Gift className="h-4 w-4 shrink-0" />,
      dirty: dirtySections.portfolio,
    },
    {
      id: "structure",
      label: "Структура сайта",
      icon: <Layers className="h-4 w-4 shrink-0" />,
      dirty:
        dirtySections.structure ||
        dirtySections.reviews ||
        dirtySections.socials,
    },
    {
      id: "analytics",
      label: "Аналитика",
      icon: <BarChart3 className="h-4 w-4 shrink-0" />,
    },
    {
      id: "engagement",
      label: "Отзывы и Q&A",
      icon: <MessageSquareText className="h-4 w-4 shrink-0" />,
    },
    {
      id: "staff",
      label: "Сотрудники",
      icon: <Users className="h-4 w-4 shrink-0" />,
    },
    {
      id: "settings",
      label: "Настройки и 152-ФЗ",
      icon: <Settings className="h-4 w-4 shrink-0" />,
      dirty: dirtySections.settings || dirtySections.promos,
    },
  ];

  const tabs = allTabs.filter((tab) => allowedTabIds.has(tab.id));
  const resolvedTab: AdminTab = tabs.some((tab) => tab.id === activeTab)
    ? activeTab
    : "overview";

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#0F172A]">
      <header className="sticky top-0 z-30 border-b border-[#E7E0D6] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo variant="stamp" size="sm" showText={false} />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-base sm:text-lg font-extrabold text-[#0F172A]">
                  Админ-панель «Почта Радости»
                </h1>
                <span className="inline-flex items-center rounded-full border border-[#E7E0D6] bg-[#FAF7F2] px-2.5 py-0.5 text-[11px] font-bold text-[#0F172A]">
                  {ROLE_TITLES[actorRole]}
                  {actor?.login && actor.login !== "owner" ? ` · @${actor.login}` : ""}
                </span>
              </div>
              <p className="text-xs text-[#475569] break-words">
                Движок{" "}
                <code className="rounded bg-[#FAF7F2] px-1.5 py-0.5 font-mono-num text-xs text-[#0F766E]">
                  SQLite (WAL)
                </code>{" "}
                · Автоматические транзакции
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 py-2 text-xs sm:text-sm font-bold text-[#0F172A] hover:border-[#E11D48]"
            >
              <ExternalLink className="h-4 w-4 text-[#E11D48]" />
              <span>Открыть витрину</span>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#475569] hover:text-[#0F172A]"
            >
              <LogOut className="h-4 w-4" />
              <span>Выйти</span>
            </button>
          </div>
        </div>

        <nav
          aria-label="Разделы админ-панели"
          className="mx-auto flex max-w-7xl flex-wrap gap-2 border-t border-[#E7E0D6] px-4 py-2.5 sm:px-6 lg:px-8"
        >
          {tabs.map((tab) => {
            const selected = resolvedTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-bold transition-colors ${
                  selected
                    ? "bg-[#E11D48] text-white shadow-sm"
                    : "border border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#E11D48]"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.dirty && (
                  <span
                    aria-label="Есть несохранённые изменения"
                    className={`h-2 w-2 rounded-full ${
                      selected ? "bg-amber-200" : "bg-[#FF6A00]"
                    }`}
                  />
                )}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
        {hasAnyUnsaved && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs sm:text-sm font-semibold text-amber-950"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#FF6A00]" />
              <span>Есть несохранённые правки в разделах:</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {unsavedEntries.map((entry) => (
                <button
                  key={entry.tab}
                  type="button"
                  onClick={() => setActiveTab(entry.tab)}
                  className="inline-flex min-h-[36px] items-center rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs font-bold text-[#0F172A] hover:border-[#E11D48] hover:text-[#E11D48]"
                >
                  {entry.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-semibold ${
              notice.type === "success"
                ? "border-emerald-300 bg-emerald-50 text-emerald-950"
                : "border-rose-300 bg-rose-50 text-rose-950"
            }`}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <span>{notice.text}</span>
            </div>
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] border border-[#E7E0D6] hover:border-[#E11D48]"
            >
              <span>Проверить на сайте</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}

        {resolvedTab === "overview" && (
          <AdminOverviewTab
            db={db}
            saving={saving}
            actorRole={actorRole}
            onSwitchTab={setActiveTab}
            onExportJson={handleExportJson}
            onImportJson={handleImportJson}
            onResetDb={handleResetDb}
          />
        )}

        {resolvedTab === "orders" && (
          <AdminOrdersTab
            orders={db.orders}
            dirtyCommentIds={dirtyCommentIds}
            whatsappUrl={db.settings.whatsappUrl}
            shopName={db.settings.shopName}
            studioAddress={db.settings.address}
            studioHours={db.settings.hours}
            saving={saving}
            dirty={dirtySections.orders}
            canDeleteOrder={actorRole === "owner"}
            canDownloadOriginal={actorRole === "owner" || actorRole === "master"}
            onUpdateStatus={updateOrderStatus}
            onUpdateComment={updateOrderComment}
            onSaveComment={saveOrderComment}
            onCreateOrder={handleCreateManualOrder}
            onDeleteOrder={deleteOrder}
            onSave={() =>
              actorRole === "owner"
                ? savePatch(
                    { orders: db.orders },
                    "Статусы и заметки заявок сохранены в SQLite!"
                  )
                : saveNonOwnerOrderComments()
            }
          />
        )}

        {resolvedTab === "services" && (actorRole === "owner" || actorRole === "master") && (
          <AdminServicesTab
            services={db.services}
            discountPercent={db.settings.discountPercent}
            saving={saving}
            dirty={dirtySections.services}
            onUpdateField={updateServiceField}
            onMove={(idx, dir) => handleMoveCollection("services", idx, dir)}
            onAdd={handleAddService}
            onDelete={handleDeleteService}
            onCsvImported={(items) => {
              setDb((prev) => (prev ? { ...prev, services: items } : prev));
              setSavedDb((prev) => (prev ? { ...prev, services: items } : prev));
            }}
            onSave={() =>
              savePatch(
                { services: db.services },
                "Услуги и цены успешно сохранены в SQLite!"
              )
            }
          />
        )}

        {resolvedTab === "products" && (actorRole === "owner" || actorRole === "cashier") && (
          <AdminProductsTab
            products={db.products}
            saving={saving}
            dirty={dirtySections.products}
            onUpdateField={updateProductField}
            onMove={(idx, dir) => handleMoveCollection("products", idx, dir)}
            onAdd={handleAddProduct}
            onDelete={handleDeleteProduct}
            onCsvImported={(items) => {
              setDb((prev) => (prev ? { ...prev, products: items } : prev));
              setSavedDb((prev) => (prev ? { ...prev, products: items } : prev));
            }}
            onSave={() =>
              savePatch(
                { products: db.products },
                "Товары в зале сохранены в SQLite!"
              )
            }
          />
        )}

        {resolvedTab === "portfolio" && (actorRole === "owner" || actorRole === "master") && (
          <AdminPortfolioTab
            portfolio={db.portfolio}
            saving={saving}
            dirty={dirtySections.portfolio}
            onUpdateField={updatePortfolioField}
            onMove={(idx, dir) => handleMoveCollection("portfolio", idx, dir)}
            onAdd={handleAddPortfolio}
            onDelete={handleDeletePortfolio}
            onSave={() =>
              savePatch(
                { portfolio: db.portfolio },
                "Галерея портфолио сохранена в SQLite!"
              )
            }
          />
        )}

        {resolvedTab === "structure" && actorRole === "owner" && (
          <AdminStructureTab
            settings={db.settings}
            services={db.services}
            reviews={db.reviews}
            socials={db.socials}
            saving={saving}
            dirty={dirtySections.structure}
            dirtyReviews={dirtySections.reviews}
            dirtySocials={dirtySections.socials}
            onUpdateLayout={handleUpdateLayout}
            onSave={() =>
              savePatch(
                { settings: { layout: db.settings.layout } },
                "Структура главной страницы и заголовки сохранены на сайт!"
              )
            }
            onAddReview={handleAddReview}
            onUpdateReview={updateReviewField}
            onMoveReview={handleMoveReview}
            onDeleteReview={handleDeleteReview}
            onSaveReviews={() =>
              savePatch(
                { reviews: db.reviews },
                "Отзывы покупателей на главной сохранены в SQLite!"
              )
            }
            onUpdateSocial={updateSocialField}
            onMoveSocial={handleMoveSocial}
            onSaveSocials={() =>
              savePatch(
                { socials: db.socials },
                "Карточки соцсетей и каналов сохранены в SQLite!"
              )
            }
          />
        )}

        {resolvedTab === "analytics" && actorRole === "owner" && (
          <AdminAnalyticsTab />
        )}

        {resolvedTab === "engagement" && (
          <AdminEngagementTab actorRole={actorRole} />
        )}

        {resolvedTab === "staff" && actorRole === "owner" && (
          <AdminStaffTab
            canRotateOwnerPassword={
              actor?.role === "owner" && actor?.login === "owner"
            }
          />
        )}

        {resolvedTab === "settings" && actorRole === "owner" && (
          <AdminSettingsTab
            settings={db.settings}
            promos={db.promos ?? []}
            saving={saving}
            dirty={dirtySections.settings}
            promosDirty={dirtySections.promos}
            telegramConfigured={telegramConfigured}
            onUpdateField={updateSettingField}
            onSave={() => {
              const { layout: _ignoredLayout, ...settingsWithoutLayout } =
                db.settings;
              void _ignoredLayout;
              return savePatch(
                { settings: settingsWithoutLayout },
                "Настройки магазина, контакты и 152-ФЗ сохранены!"
              );
            }}
            onAddPromo={handleAddPromo}
            onUpdatePromo={updatePromoField}
            onDeletePromo={deletePromo}
            onSavePromos={() =>
              savePatch(
                { promos: db.promos ?? [] },
                "Промокоды сохранены и активированы на /checkout!"
              )
            }
          />
        )}
      </main>
    </div>
  );
}
