"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Cookie, ShieldCheck, X } from "lucide-react";

const STORAGE_KEY = "pochta_cookie_consent_v1";
const CONSENT_EVENT = "pochta-cookie-consent-updated";
const REOPEN_EVENT = "open-cookie-settings";

interface CookiePreferences {
  version: number;
  necessary: true;
  analytics: boolean;
  updatedAt: string;
}

function subscribeCookieStore(callback: () => void): () => void {
  window.addEventListener(CONSENT_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(CONSENT_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function getClientCookieRaw(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? "__NONE__";
  } catch {
    return "__NONE__";
  }
}

function getServerCookieRaw(): null {
  return null;
}

/**
 * 152-FZ compliant cookie consent banner supporting category selection
 * (strictly blocking optional analytics until explicit user consent).
 */
export function CookieConsentBanner() {
  const rawConsent = useSyncExternalStore(
    subscribeCookieStore,
    getClientCookieRaw,
    getServerCookieRaw
  );
  const [forceOpen, setForceOpen] = useState<boolean>(false);
  const [settingsExpanded, setSettingsExpanded] = useState<boolean>(false);
  const [draftAnalytics, setDraftAnalytics] = useState<boolean | null>(null);

  useEffect(() => {
    const handleReopen = () => {
      setDraftAnalytics(null);
      setSettingsExpanded(true);
      setForceOpen(true);
    };
    window.addEventListener(REOPEN_EVENT, handleReopen);
    return () => window.removeEventListener(REOPEN_EVENT, handleReopen);
  }, []);

  if (rawConsent === null) {
    return null;
  }

  const hasSavedChoice = rawConsent !== "__NONE__";
  let savedAnalytics = false;
  if (hasSavedChoice) {
    try {
      const parsed = JSON.parse(rawConsent) as Partial<CookiePreferences>;
      savedAnalytics = Boolean(parsed.analytics);
    } catch {
      savedAnalytics = false;
    }
  }

  const visible = !hasSavedChoice || forceOpen;
  if (!visible) return null;

  const analyticsEnabled =
    draftAnalytics !== null ? draftAnalytics : savedAnalytics;

  function savePreferences(analytics: boolean) {
    const prefs: CookiePreferences = {
      version: 1,
      necessary: true,
      analytics,
      updatedAt: new Date().toISOString(),
    };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
      window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: prefs }));
    } catch {
      // Ignore storage errors
    }
    setDraftAnalytics(null);
    setSettingsExpanded(false);
    setForceOpen(false);
  }

  return (
    <aside
      data-cookie-banner="true"
      aria-label="Уведомление об использовании файлов cookie"
      className="fixed inset-x-0 bottom-0 z-50 p-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] sm:p-4"
    >
      <div className="mx-auto max-h-[82dvh] max-w-5xl overflow-y-auto rounded-2xl border border-[#111318]/20 bg-white/95 px-4 py-3 shadow-xl backdrop-blur-md">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-[#E11D48] sm:mt-0">
              <Cookie className="h-4 w-4" />
            </div>
            <p className="text-xs sm:text-sm leading-snug text-[#525866]">
              <strong className="font-bold text-[#111318]">Cookie (152-ФЗ): </strong>
              используем технические cookie для корзины и заявок. Аналитика
              отключена до вашего согласия.{" "}
              <Link
                href="/privacy"
                className="font-bold text-[#E11D48] underline underline-offset-2 hover:text-[#BE123C]"
              >
                Политика
              </Link>
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => savePreferences(false)}
              className="inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center whitespace-nowrap rounded-xl border border-[#E4E7EC] bg-[#F4F5F7] px-3 py-2 text-xs font-bold text-[#111318] hover:border-[#111318]"
            >
              Только обязательные
            </button>
            <button
              type="button"
              onClick={() => setSettingsExpanded((prev) => !prev)}
              aria-expanded={settingsExpanded}
              className="inline-flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-xl border border-[#111318]/25 bg-white px-3 py-2 text-xs font-bold text-[#111318] hover:border-[#111318]"
            >
              Настроить
            </button>
            <button
              type="button"
              onClick={() => savePreferences(true)}
              className="inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center whitespace-nowrap rounded-xl bg-[#E11D48] px-4 py-2 text-xs font-bold text-white hover:bg-[#BE123C]"
            >
              Принять
            </button>
            {hasSavedChoice && (
              <button
                type="button"
                onClick={() => {
                  setSettingsExpanded(false);
                  setForceOpen(false);
                }}
                aria-label="Закрыть настройки cookie"
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-[#E4E7EC] bg-[#F4F5F7] text-[#111318] hover:border-[#111318]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {settingsExpanded && (
          <div className="mt-3 space-y-3 border-t border-[#E4E7EC] pt-3">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="flex min-h-[44px] items-start gap-2.5 rounded-xl border border-[#E4E7EC] bg-[#F4F5F7] p-3 text-xs sm:text-sm text-[#111318]">
                <input
                  type="checkbox"
                  checked
                  disabled
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#0F766E]"
                />
                <span>
                  <strong className="block">Обязательные технические cookie</strong>
                  <span className="text-xs text-[#525866]">
                    Безопасность, работа калькулятора и сохранение настроек.
                  </span>
                </span>
              </label>

              <label className="flex min-h-[44px] cursor-pointer items-start gap-2.5 rounded-xl border border-[#E4E7EC] bg-white p-3 text-xs sm:text-sm text-[#111318] hover:border-[#E11D48]/50">
                <input
                  type="checkbox"
                  checked={analyticsEnabled}
                  onChange={(event) => setDraftAnalytics(event.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#E11D48]"
                />
                <span>
                  <strong className="block">
                    Аналитические и функциональные cookie
                  </strong>
                  <span className="text-xs text-[#525866]">
                    Статистика посещаемости и улучшение удобства каталога (без
                    согласия заблокированы).
                  </span>
                </span>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525866]">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#0F766E]" />
                <span>Локализация и хранение данных в РФ</span>
              </span>
              <button
                type="button"
                onClick={() => savePreferences(analyticsEnabled)}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#111318] bg-white px-4 py-2 text-xs sm:text-sm font-bold text-[#111318] hover:bg-[#F4F5F7]"
              >
                Сохранить выбор
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
