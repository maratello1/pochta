"use client";

import React, { useId, useRef, useState } from "react";
import { Plus, Save, Upload } from "lucide-react";
import { SafeImage } from "@/components/BrandLogo";
import { formatRub } from "@/lib/catalog";
import { isSafeImageDataUrl } from "@/lib/mockup";
import type {
  OrderLead,
  OrderStatus,
  PortfolioCategory,
  ProductCategory,
  ServiceCategory,
} from "@/types/cms";

export type AdminTab =
  | "overview"
  | "orders"
  | "services"
  | "products"
  | "portfolio"
  | "structure"
  | "analytics"
  | "engagement"
  | "staff"
  | "settings";

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  new: "Новый заказ",
  printing: "В печати",
  ready: "Готов к выдаче",
  done: "Выдан",
};

export const ORDER_STATUS_BADGES: Record<OrderStatus, string> = {
  new: "bg-rose-100 text-[#E11D48] border-rose-200",
  printing: "bg-amber-100 text-amber-900 border-amber-200",
  ready: "bg-emerald-100 text-emerald-900 border-emerald-200",
  done: "bg-slate-200 text-slate-800 border-slate-300",
};

export const SERVICE_CATEGORY_OPTIONS: Array<{
  id: ServiceCategory;
  label: string;
}> = [
  { id: "mugs", label: "Кружки" },
  { id: "textile", label: "Текстиль" },
  { id: "frames_diplomas", label: "Дипломы и рамки" },
  { id: "souvenirs_puzzles", label: "Сувениры" },
  { id: "photo_print", label: "Фотопечать" },
];

export const PRODUCT_CATEGORY_OPTIONS: Array<{
  id: ProductCategory;
  label: string;
}> = [
  { id: "anime_kpop", label: "Аниме и K-pop" },
  { id: "blindboxes_toys", label: "Боксы и игрушки" },
  { id: "games_antistress", label: "Игры и антистресс" },
  { id: "packaging_sweets", label: "Упаковка и сладости" },
  { id: "stationery", label: "Канцелярия" },
];

export const PORTFOLIO_CATEGORY_OPTIONS: Array<{
  id: PortfolioCategory;
  label: string;
}> = [
  { id: "mugs", label: "Кружки" },
  { id: "textile", label: "Футболки и текстиль" },
  { id: "frames_diplomas", label: "Дипломы и рамки" },
  { id: "souvenirs", label: "Сувениры" },
  { id: "store", label: "Зал в Галерее" },
];

export const MOCKUP_TYPE_OPTIONS: Array<{ id: string; label: string }> = [
  { id: "mug", label: "Кружка (3D + 2D)" },
  { id: "mug-wood", label: "Кружка с дерев. ручкой (3D)" },
  { id: "mug-chameleon", label: "Кружка-хамелеон (3D)" },
  { id: "tshirt", label: "Футболка (фото)" },
  { id: "tshirt-text", label: "Футболка (надпись)" },
  { id: "shopper", label: "Шоппер" },
  { id: "pillow", label: "Подушка" },
  { id: "diploma", label: "Металлич. диплом А5" },
  { id: "frame", label: "Фоторамка" },
  { id: "puzzle", label: "Фотопазл" },
  { id: "keychain", label: "Брелок / сувенир" },
  { id: "plate", label: "Сувенир (общий)" },
];

export const ADMIN_IMAGE_PRESETS: Array<{ path: string; label: string }> = [
  { path: "/images/srv-mug-classic.jpg", label: "Кружка классическая (Kuromi)" },
  { path: "/images/srv-mug-wood.jpg", label: "Кружка с деревянной ручкой" },
  { path: "/images/srv-mug-chameleon.jpg", label: "Кружка-хамелеон" },
  { path: "/images/srv-pillow-print.jpg", label: "Подушка с фотопечатью" },
  { path: "/images/srv-client-shirt-print.jpg", label: "Принт на футболке (flatlay)" },
  { path: "/images/srv-client-shirt-text.jpg", label: "Чёрная футболка с надписью" },
  { path: "/images/srv-tshirt-turnkey.jpg", label: "Футболка с принтом под ключ" },
  { path: "/images/srv-other-textile.jpg", label: "Шоппер с принтом SKZOO" },
  { path: "/images/srv-diploma-metal.jpg", label: "Металлический диплом А5" },
  { path: "/images/srv-eye-frame.jpg", label: "Трендовая рамка с глазами" },
  { path: "/images/srv-family-frame.jpg", label: "Семейная фоторамка" },
  { path: "/images/srv-puzzles.jpg", label: "Фотопазлы с деталями" },
  { path: "/images/srv-keychains.jpg", label: "Брелок-госномер авто" },
  { path: "/images/srv-covers.jpg", label: "Обложка на автодокументы" },
  { path: "/images/srv-ny-balls.jpg", label: "Ёлочные шары с фото" },
  { path: "/images/srv-photo-cards-masks.jpg", label: "Печать фото 10×15" },
  { path: "/images/port-mug-wood.jpg", label: "Портфолио: кружка (дерево)" },
  { path: "/images/port-mug-color.jpg", label: "Портфолио: цветная кружка" },
  { path: "/images/port-diploma.jpg", label: "Портфолио: метрика в рамке" },
  { path: "/images/port-pillow.jpg", label: "Портфолио: арт-подушка" },
  { path: "/images/port-tshirt-knights.jpg", label: "Портфолио: футболка Кот" },
  { path: "/images/port-puzzle-a3.jpg", label: "Портфолио: магнитный пазл А3" },
  { path: "/images/port-bottle.jpg", label: "Портфолио: термобутылка" },
  { path: "/images/port-kpop-cards.jpg", label: "Портфолио: K-pop карточки" },
  { path: "/images/port-keychain-photo.jpg", label: "Портфолио: акриловый брелок" },
  { path: "/images/store-facade.jpg", label: "Фасад в ТРК «Галерея»" },
  { path: "/images/store-showcase.jpg", label: "Покупатели с боксами" },
  { path: "/images/prod-blindboxes.jpg", label: "Товар: блайндбоксы Skullpanda" },
  { path: "/images/prod-anime-box.jpg", label: "Товар: аниме-боксы" },
  { path: "/images/prod-genshin-wallet.jpg", label: "Товар: кошельки Геншин" },
  { path: "/images/prod-figurines.jpg", label: "Товар: фигурки Funko Pop" },
  { path: "/images/prod-badges.jpg", label: "Товар: закатные значки" },
  { path: "/images/prod-stickers.jpg", label: "Товар: стикерпаки" },
  { path: "/images/prod-bears.jpg", label: "Товар: мишки-брелочки" },
  { path: "/images/prod-hp-lego.jpg", label: "Товар: мини-герои ГП" },
  { path: "/images/prod-corgi-goose.jpg", label: "Товар: плюшевый Корги и гусь" },
  { path: "/images/prod-boardgames.jpg", label: "Товар: настольные игры" },
  { path: "/images/prod-notebooks.jpg", label: "Товар: блокноты и тетради" },
  { path: "/images/prod-giftboxes.jpg", label: "Товар: подарочные коробки" },
  { path: "/images/prod-choco.jpg", label: "Товар: подарочный шоколад" },
  { path: "/images/prod-ramen-buldak.jpg", label: "Товар: рамен Buldak" },
  { path: "/images/prod-snowglobes.jpg", label: "Товар: снежные шары" },
  { path: "/images/prod-cars-models.jpg", label: "Товар: модельки авто" },
];

export function formatServicePriceDisplay(
  priceOrder: number,
  priceStock: number | null
): string {
  if (priceStock !== null && Number.isFinite(priceStock)) {
    return `${priceStock} ₽ из наличия · ${priceOrder} ₽ на заказ`;
  }
  return `${priceOrder} ₽ на заказ`;
}

export function downloadDataUrlPhoto(dataUrl: string, filename: string): void {
  if (!isSafeImageDataUrl(dataUrl)) return;
  const safeName =
    filename.replace(/[^a-zA-Zа-яА-ЯёЁ0-9._-]/g, "_").slice(0, 80) ||
    "maket.jpg";
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = safeName;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export function normalizeTelHref(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, "");
  return `tel:${digits || "+79287240935"}`;
}

export interface OrderMessageContext {
  shopName?: string;
  address?: string;
  hours?: string;
  origin?: string;
}

export const ORDER_TEMPLATE_PRESET_LABELS: Record<OrderStatus, string> = {
  new: "Принят · макет",
  printing: "В печати",
  ready: "Готов к выдаче",
  done: "Выдан · отзыв",
};

/**
 * Generates a status-aware studio reply template for WhatsApp and Telegram,
 * distinguishing in-store pickup vs delivery dispatch.
 */
export function buildOrderStatusTemplate(
  order: OrderLead,
  statusOverride?: OrderStatus,
  ctx?: OrderMessageContext
): string {
  const status = statusOverride ?? order.status;
  const shopName = ctx?.shopName || "Почта Радости";
  const address = ctx?.address || "г. Нальчик, ул. Кирова, 1Д, ТРК «Галерея», -1 этаж";
  const hours = ctx?.hours || "Ежедневно 10:00–21:00";
  const totalText = formatRub(order.estimatedTotal);
  const trackUrl = ctx?.origin
    ? `${ctx.origin.replace(/\/$/, "")}/orders?id=${encodeURIComponent(order.id)}`
    : "";
  const isDelivery = /достав|курьер|ozon|сдэк|почт/i.test(order.deliveryMethod);

  let body: string;
  if (status === "new") {
    body = `Приняли ваш заказ ${order.id} (${order.serviceTitle}, ${order.quantity} шт., расчёт ${totalText}). Если нужно прикрепить или уточнить фото и надпись для макета, пришлите их сюда ответным сообщением. Перед печатью обязательно согласуем превью.`;
  } else if (status === "printing") {
    body = `Хорошие новости: заказ ${order.id} (${order.serviceTitle}, ${order.quantity} шт.) уже передан в печать в мастерской. Как только изделие будет готово и проверено, сразу напишем!`;
  } else if (status === "ready") {
    body = isDelivery
      ? `Ваш заказ ${order.id} (${order.serviceTitle}, ${order.quantity} шт., к оплате ${totalText}) готов и аккуратно упакован к отправке (${order.deliveryMethod}). Подтвердите, пожалуйста, удобное время или адрес получения.`
      : `Ваш заказ ${order.id} (${order.serviceTitle}, ${order.quantity} шт., сумма ${totalText}) полностью готов и ждёт вас на выдаче: ${address}. Режим работы: ${hours}. Назовите номер заказа на стойке.`;
  } else {
    body = `Спасибо, что выбрали «${shopName}»! Заказ ${order.id} выдан. Надеемся, подарок порадует. Если будет минутка, будем очень благодарны за пару слов о заказе в отзывах или на витрине.`;
  }

  return [
    `Здравствуйте, ${order.customerName}! Это студия «${shopName}».`,
    body,
    trackUrl ? `Статус заказа: ${trackUrl}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

function normalizeWaPhone(rawPhone: string): string {
  const cleanPhone = rawPhone.replace(/\D/g, "");
  if (cleanPhone.length === 11 && cleanPhone.startsWith("8")) {
    return `7${cleanPhone.slice(1)}`;
  }
  if (cleanPhone.length === 10) {
    return `7${cleanPhone}`;
  }
  return cleanPhone;
}

export function buildOrderWhatsappHref(
  whatsappBaseUrl: string,
  order: OrderLead,
  customMessage?: string,
  ctx?: OrderMessageContext
): string {
  const normalizedPhone = normalizeWaPhone(order.customerPhone);
  const message = encodeURIComponent(
    customMessage?.trim() || buildOrderStatusTemplate(order, order.status, ctx)
  );

  if (normalizedPhone.length >= 11) {
    return `https://wa.me/${normalizedPhone}?text=${message}`;
  }

  return `${whatsappBaseUrl}?text=${message}`;
}

export function buildOrderTelegramShareHref(
  order: OrderLead,
  customMessage?: string,
  ctx?: OrderMessageContext
): string {
  const message =
    customMessage?.trim() || buildOrderStatusTemplate(order, order.status, ctx);
  if (ctx?.origin) {
    const trackUrl = `${ctx.origin.replace(/\/$/, "")}/orders?id=${encodeURIComponent(order.id)}`;
    return `https://t.me/share/url?url=${encodeURIComponent(trackUrl)}&text=${encodeURIComponent(message)}`;
  }
  return `https://t.me/share/url?url=${encodeURIComponent("https://t.me/Pochta_Radosti")}&text=${encodeURIComponent(message)}`;
}

interface AdminImageFieldProps {
  value: string;
  label: string;
  fallback: string;
  onChange: (nextUrl: string) => void;
}

export function AdminImageField({
  value,
  label,
  fallback,
  onChange,
}: AdminImageFieldProps) {
  const inputId = useId();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const isPreset = ADMIN_IMAGE_PRESETS.some((p) => p.path === value);

  async function handleFileSelect(file: File | null | undefined) {
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/admin/media", {
        method: "POST",
        body: formData,
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        url?: string;
        error?: string;
      };
      if (!res.ok || !payload.url) {
        setUploadError(payload.error || "Ошибка загрузки фото.");
        return;
      }
      onChange(payload.url);
    } catch {
      setUploadError("Сетевая ошибка при загрузке фото.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="space-y-2 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] p-2.5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative h-14 w-16 shrink-0 overflow-hidden rounded-lg border border-[#E7E0D6] bg-white">
          <SafeImage
            src={value}
            alt={label}
            labelFallback={fallback}
            className="object-cover"
          />
        </div>
        <div className="min-w-0 flex-1 space-y-1.5 basis-[200px]">
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="/images/...jpg или https://..."
            aria-label={`Путь или URL фото для: ${label}`}
            className="min-h-[44px] w-full rounded-lg border border-[#E7E0D6] bg-white px-2.5 text-xs text-[#0F172A]"
          />
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={isPreset ? value : ""}
              onChange={(e) => {
                if (e.target.value) onChange(e.target.value);
              }}
              aria-label={`Выбрать готовое фото из галереи для: ${label}`}
              className="min-h-[44px] flex-1 min-w-[160px] rounded-lg border border-[#E7E0D6] bg-white px-2.5 text-xs font-semibold text-[#475569]"
            >
              <option value="">Выбрать фото из медиатеки зала…</option>
              {ADMIN_IMAGE_PRESETS.map((preset) => (
                <option key={preset.path} value={preset.path}>
                  {preset.label} ({preset.path})
                </option>
              ))}
            </select>

            <input
              ref={fileRef}
              id={inputId}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/*"
              disabled={uploading}
              onChange={(e) => void handleFileSelect(e.target.files?.[0])}
              className="sr-only"
            />
            <label
              htmlFor={inputId}
              className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-colors ${
                uploading
                  ? "cursor-wait bg-slate-200 text-slate-600"
                  : "bg-[#0F172A] text-white hover:bg-[#E11D48]"
              }`}
            >
              <Upload className="h-3.5 w-3.5 shrink-0" />
              <span>{uploading ? "Загрузка…" : "С устройства"}</span>
            </label>
          </div>
        </div>
      </div>
      {uploadError && (
        <p role="alert" className="text-xs font-semibold text-[#E11D48]">
          {uploadError}
        </p>
      )}
    </div>
  );
}

interface AdminSaveBarProps {
  title: string;
  description: string;
  saving: boolean;
  dirty?: boolean;
  saveLabel: string;
  onSave: () => void;
  addLabel?: string;
  onAdd?: () => void;
}

export function AdminSaveBar({
  title,
  description,
  saving,
  dirty = false,
  saveLabel,
  onSave,
  addLabel,
  onAdd,
}: AdminSaveBarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E7E0D6] bg-white p-4 shadow-2xs">
      <div className="min-w-0 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-display text-base sm:text-lg font-extrabold text-[#0F172A]">
            {title}
          </h2>
          {dirty && (
            <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
              Есть несохранённые правки
            </span>
          )}
        </div>
        <p className="text-xs sm:text-sm text-[#475569]">{description}</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {addLabel && onAdd && (
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-4 py-2 text-xs sm:text-sm font-bold text-[#0F172A] hover:border-[#0F172A]"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>{addLabel}</span>
          </button>
        )}

        <button
          type="button"
          disabled={saving}
          onClick={onSave}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2 text-xs sm:text-sm font-bold text-white shadow-sm transition-colors disabled:opacity-50 ${
            dirty
              ? "bg-[#E11D48] hover:bg-[#BE123C]"
              : "bg-[#0F172A] hover:bg-[#E11D48]"
          }`}
        >
          <Save className="h-4 w-4 shrink-0" />
          <span>{saving ? "Сохраняем..." : saveLabel}</span>
        </button>
      </div>
    </div>
  );
}
