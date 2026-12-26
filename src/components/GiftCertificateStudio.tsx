"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Gift,
  ShoppingBag,
} from "lucide-react";
import { useCart } from "@/components/CartProvider";
import { formatRub } from "@/lib/catalog";
import {
  downloadGiftCertificatePng,
  GIFT_CERTIFICATE_THEMES,
  resolveGiftCertificateTheme,
  type GiftCertificateThemeId,
} from "@/lib/mockup";
import type { ShopSettings } from "@/types/cms";

interface GiftCertificateStudioProps {
  settings?: ShopSettings;
  showStandaloneLink?: boolean;
}

const CERTIFICATE_AMOUNTS = [500, 1000, 2000, 3000, 5000] as const;

const WISH_PRESETS = [
  "С днём рождения!",
  "Тёплого настроения!",
  "Выбирай свой мерч",
  "С любовью из Нальчика!",
];

/**
 * Interactive gift certificate constructor with 4 visual card themes,
 * recipient/sender personalization, PNG export, cart checkout, and copyable greeting text.
 */
export function GiftCertificateStudio({
  settings,
  showStandaloneLink = false,
}: GiftCertificateStudioProps) {
  const { addItem } = useCart();

  const [certAmount, setCertAmount] = useState<number>(2000);
  const [themeId, setThemeId] = useState<GiftCertificateThemeId>("postal");
  const [certRecipient, setCertRecipient] = useState<string>("");
  const [certSender, setCertSender] = useState<string>("");
  const [certMessage, setCertMessage] = useState<string>(
    "Выбирай всё, что понравится в «Почте Радости»!"
  );
  const [certAdded, setCertAdded] = useState<boolean>(false);
  const [certDownloading, setCertDownloading] = useState<boolean>(false);
  const [textCopied, setTextCopied] = useState<boolean>(false);

  const activeTheme = resolveGiftCertificateTheme(themeId);
  const addressLabel = settings?.address || "г. Нальчик, ул. Кирова, 1Д";
  const hoursLabel = settings?.hours || "Ежедневно 10:00–21:00";

  function handleAddCertificateToCart() {
    const recipient = certRecipient.trim() || "Получателю";
    const sender = certSender.trim();
    const note =
      certMessage.trim() || "Выбирай всё, что понравится в Почте Радости!";
    const customParts = [
      `Тема: ${activeTheme.label}`,
      `Кому: ${recipient}`,
      sender ? `От кого: ${sender}` : "",
      `«${note}»`,
    ].filter(Boolean);

    addItem({
      kind: "service",
      itemId: "srv-gift-certificate",
      title: "Подарочный сертификат «Почта Радости»",
      shortLabel: `Сертификат ${certAmount} ₽`,
      imageUrl: "/images/prod-giftboxes.jpg",
      priceDisplay: formatRub(certAmount),
      unitPrice: certAmount,
      priceIsEstimate: false,
      variantMode: "order",
      variantId: `cert-${certAmount}`,
      variantLabel: `Номинал ${certAmount.toLocaleString("ru-RU")} ₽`,
      quantity: 1,
      wholesaleEligible: false,
      customText: customParts.join(" · ").slice(0, 220),
      href: "/gift-certificate",
    });
    setCertAdded(true);
    window.setTimeout(() => setCertAdded(false), 3000);
  }

  async function handleDownloadCertificate() {
    if (certDownloading) return;
    setCertDownloading(true);
    try {
      await downloadGiftCertificatePng({
        amount: certAmount,
        recipientName: certRecipient,
        senderNote: certMessage,
        senderName: certSender,
        theme: themeId,
      });
    } finally {
      setCertDownloading(false);
    }
  }

  async function handleCopyGreeting() {
    const lines = [
      `Подарочный сертификат «Почта Радости» на ${formatRub(certAmount)}!`,
      certRecipient.trim() ? `Кому: ${certRecipient.trim()}` : "",
      `«${certMessage.trim() || "Выбирай всё, что понравится в Почте Радости!"}»`,
      certSender.trim() ? `От кого: ${certSender.trim()}` : "",
      `Действует 6 месяцев на подарки и фотопечать в ТРК «Галерея», -1 этаж (${addressLabel}, ${hoursLabel}).`,
    ].filter(Boolean);
    const text = lines.join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setTextCopied(true);
      window.setTimeout(() => setTextCopied(false), 2500);
    } catch {
      window.prompt("Скопируйте поздравление:", text);
    }
  }

  const previewIsDark = themeId === "kpop";

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
      <div className="rounded-3xl border border-[#E7E0D6] bg-[#FAF7F2] p-5 sm:p-6 space-y-5 lg:col-span-6">
        <div>
          <span className="mb-2 block text-xs font-bold text-[#0F172A]">
            1. Номинал сертификата
          </span>
          <div className="flex flex-wrap gap-2">
            {CERTIFICATE_AMOUNTS.map((amt) => {
              const selected = certAmount === amt;
              return (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setCertAmount(amt)}
                  aria-pressed={selected}
                  className={`min-h-[44px] rounded-xl border px-4 font-mono-num text-sm font-extrabold transition-colors ${
                    selected
                      ? "border-[#E11D48] bg-[#E11D48] text-white shadow-xs"
                      : "border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#E11D48]"
                  }`}
                >
                  {formatRub(amt)}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span className="mb-2 block text-xs font-bold text-[#0F172A]">
            2. Оформление открытки
          </span>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {GIFT_CERTIFICATE_THEMES.map((theme) => {
              const selected = themeId === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => setThemeId(theme.id)}
                  aria-pressed={selected}
                  className={`flex min-h-[48px] items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors ${
                    selected
                      ? "border-[#0F172A] bg-white ring-1 ring-[#0F172A]"
                      : "border-[#E7E0D6] bg-white/80 hover:border-[#0F172A]/50"
                  }`}
                >
                  <span
                    className="h-7 w-7 shrink-0 rounded-full border"
                    style={{
                      backgroundColor: theme.accent,
                      borderColor: theme.border,
                    }}
                    aria-hidden="true"
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-xs sm:text-sm font-bold text-[#0F172A]">
                      {theme.label}
                    </span>
                    <span className="block truncate text-[11px] text-[#475569]">
                      {theme.tagline}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="cert-recipient"
              className="mb-1.5 block text-xs font-bold text-[#0F172A]"
            >
              3. Кому дарим
            </label>
            <input
              id="cert-recipient"
              type="text"
              maxLength={80}
              value={certRecipient}
              onChange={(e) => setCertRecipient(e.target.value)}
              placeholder="Например: Сестре Амине"
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3.5 text-sm text-[#0F172A] focus:border-[#E11D48] focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="cert-sender"
              className="mb-1.5 block text-xs font-bold text-[#0F172A]"
            >
              4. От кого (необязательно)
            </label>
            <input
              id="cert-sender"
              type="text"
              maxLength={60}
              value={certSender}
              onChange={(e) => setCertSender(e.target.value)}
              placeholder="Например: От Марата"
              className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3.5 text-sm text-[#0F172A] focus:border-[#E11D48] focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="cert-message"
            className="block text-xs font-bold text-[#0F172A]"
          >
            5. Тёплое пожелание
          </label>
          <input
            id="cert-message"
            type="text"
            maxLength={140}
            value={certMessage}
            onChange={(e) => setCertMessage(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-white px-3.5 text-sm text-[#0F172A] focus:border-[#E11D48] focus:outline-none"
          />
          <div className="flex flex-wrap gap-1.5">
            {WISH_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setCertMessage(preset)}
                className="min-h-[44px] rounded-xl border border-[#E7E0D6] bg-white px-3 text-xs font-semibold text-[#475569] hover:border-[#0F172A] hover:text-[#0F172A]"
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleAddCertificateToCart}
            className={`inline-flex min-h-[48px] flex-1 basis-[200px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white transition-colors ${
              certAdded ? "bg-[#0F766E]" : "bg-[#E11D48] hover:bg-[#BE123C]"
            }`}
          >
            <ShoppingBag className="h-4 w-4 shrink-0" />
            <span>
              {certAdded
                ? "Сертификат добавлен!"
                : `В корзину (${formatRub(certAmount)})`}
            </span>
          </button>

          <button
            type="button"
            disabled={certDownloading}
            onClick={() => void handleDownloadCertificate()}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#E7E0D6] bg-white px-4 py-2.5 text-xs sm:text-sm font-bold text-[#0F172A] hover:border-[#0F172A] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
          >
            <Download className="h-4 w-4 shrink-0" />
            <span>{certDownloading ? "Готовим PNG..." : "Скачать PNG"}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopyGreeting()}
            className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs sm:text-sm font-bold transition-colors ${
              textCopied
                ? "toast-spring-enter border-[#0F766E] bg-emerald-50 text-[#0F766E]"
                : "border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#0F172A]"
            }`}
          >
            {textCopied ? (
              <>
                <Check className="h-4 w-4 shrink-0" />
                <span>Текст скопирован</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4 shrink-0" />
                <span>Скопировать текст</span>
              </>
            )}
          </button>
        </div>

        {certAdded && (
          <div className="toast-spring-enter flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-950">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0F766E]" />
              <span>Сертификат на {formatRub(certAmount)} добавлен в корзину.</span>
            </span>
            <Link href="/cart" className="font-bold text-[#0F766E] underline">
              Оформить →
            </Link>
          </div>
        )}
      </div>

      <div className="space-y-3 lg:col-span-6">
        <div
          data-cert-preview="true"
          data-cert-theme={activeTheme.id}
          className="rounded-3xl p-2 shadow-md transition-colors"
          style={{
            backgroundImage: `repeating-linear-gradient(-45deg, ${activeTheme.accent} 0px, ${activeTheme.accent} 12px, ${activeTheme.cardBg} 12px, ${activeTheme.cardBg} 20px, ${activeTheme.secondary} 20px, ${activeTheme.secondary} 32px, ${activeTheme.cardBg} 32px, ${activeTheme.cardBg} 40px)`,
          }}
        >
          <div
            className="rounded-[20px] p-6 sm:p-8 space-y-5 border"
            style={{
              backgroundColor: activeTheme.cardBg,
              borderColor: activeTheme.border,
              color: activeTheme.textPrimary,
            }}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <span
                  className="inline-flex items-center gap-1.5 text-xs font-bold"
                  style={{ color: activeTheme.accent }}
                >
                  <Gift className="h-4 w-4 shrink-0" />
                  <span>Подарочный сертификат · Почта Радости</span>
                </span>
                <div
                  className="font-mono-num text-4xl sm:text-5xl font-extrabold"
                  style={{ color: activeTheme.textPrimary }}
                >
                  {formatRub(certAmount)}
                </div>
              </div>

              <div
                className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-full border-2 border-dashed text-center leading-tight"
                style={{ borderColor: activeTheme.accent }}
                aria-hidden="true"
              >
                <span
                  className="text-[9px] font-extrabold tracking-wider"
                  style={{ color: activeTheme.accent }}
                >
                  ПОЧТА
                </span>
                <span
                  className="text-[9px] font-bold italic"
                  style={{ color: activeTheme.textPrimary }}
                >
                  Радости
                </span>
              </div>
            </div>

            <div
              className="space-y-2 border-y border-dashed py-4"
              style={{ borderColor: activeTheme.border }}
            >
              <p
                className="text-xs font-bold"
                style={{ color: activeTheme.textMuted }}
              >
                Кому: {certRecipient.trim() || "Дорогому получателю"}
              </p>
              <p
                className="font-display text-lg font-extrabold leading-snug break-words"
                style={{ color: activeTheme.textPrimary }}
              >
                «{certMessage.trim() || "Выбирай всё, что понравится в «Почте Радости»!"}»
              </p>
              {certSender.trim() && (
                <p
                  className="pt-1 text-xs font-bold"
                  style={{ color: activeTheme.accent }}
                >
                  От кого: {certSender.trim()}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span style={{ color: activeTheme.textMuted }}>
                Действует 6 месяцев · ТРК «Галерея», -1 этаж и онлайн
              </span>
              <span
                className={`rounded-md px-2 py-0.5 font-mono-num text-[11px] font-bold ${
                  previewIsDark ? "bg-slate-700 text-slate-100" : "bg-[#FAF7F2] text-[#0F172A]"
                }`}
              >
                {activeTheme.label}
              </span>
            </div>
          </div>
        </div>

        {showStandaloneLink && (
          <div className="flex justify-end">
            <Link
              href="/gift-certificate"
              className="inline-flex min-h-[44px] items-center gap-1 text-xs sm:text-sm font-bold text-[#E11D48] hover:underline"
            >
              <span>Открыть на отдельной странице →</span>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
