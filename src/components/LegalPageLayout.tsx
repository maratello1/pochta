import React from "react";
import Link from "next/link";
import { ArrowLeft, FileText, ShieldCheck } from "lucide-react";
import { Header } from "@/components/Header";
import { ContactsSection } from "@/components/ContactsSection";
import { CookieConsentBanner } from "@/components/CookieConsentBanner";
import type { ShopSettings } from "@/types/cms";

interface LegalPageLayoutProps {
  settings: ShopSettings;
  activeDoc: "privacy" | "consent" | "offer";
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

const DOC_TABS = [
  { id: "privacy" as const, href: "/privacy", label: "Политика конфиденциальности" },
  { id: "consent" as const, href: "/consent", label: "Согласие на обработку ПДн" },
  { id: "offer" as const, href: "/offer", label: "Публичная оферта и возврат" },
];

/**
 * Shared accessible chrome for statutory Russian compliance pages (/privacy, /consent, /offer).
 */
export function LegalPageLayout({
  settings,
  activeDoc,
  title,
  subtitle,
  children,
}: LegalPageLayoutProps) {
  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#0F172A]">
      <Header settings={settings} />

      <main className="py-10 sm:py-14">
        <div className="mx-auto max-w-4xl space-y-6 px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E7E0D6] bg-white px-4 py-2 text-sm font-bold text-[#0F172A] hover:border-[#E11D48] hover:text-[#E11D48]"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" />
              <span>Вернуться на главную витрину</span>
            </Link>

            <nav aria-label="Юридические документы" className="flex flex-wrap gap-2">
              {DOC_TABS.map((tab) => {
                const isSelected = tab.id === activeDoc;
                return (
                  <Link
                    key={tab.id}
                    href={tab.href}
                    className={`inline-flex min-h-[44px] items-center rounded-xl px-3.5 py-2 text-xs sm:text-sm font-bold transition-colors ${
                      isSelected
                        ? "bg-[#E11D48] text-white"
                        : "border border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#E11D48]"
                    }`}
                  >
                    {tab.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <article className="rounded-3xl border border-[#E7E0D6] bg-white p-6 sm:p-8 shadow-xs space-y-6">
            <header className="border-b border-dashed border-[#E7E0D6] pb-5 space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 font-mono-num text-xs font-bold uppercase tracking-wider text-[#E11D48]">
                <FileText className="h-3.5 w-3.5" />
                Официальный документ сайта
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
                {title}
              </h1>
              <p className="text-sm sm:text-base text-[#475569]">{subtitle}</p>
            </header>

            <div className="space-y-6 text-sm sm:text-base leading-relaxed text-[#0F172A]">
              {children}
            </div>

            <aside className="rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-5 text-xs sm:text-sm leading-relaxed space-y-1.5">
              <div className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-[#E11D48] text-xs">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>Реквизиты оператора и продавца</span>
              </div>
              <p className="font-bold text-[#0F172A]">
                {settings.legalForm} · {settings.legalName}
              </p>
              <p className="font-mono-num text-[#0F172A]">
                ИНН: {settings.inn} · ОГРНИП/ОГРН: {settings.ogrn}
              </p>
              <p className="text-[#475569]">Адрес: {settings.legalAddress}</p>
              <p className="text-[#475569]">
                Телефон: {settings.phoneDisplay} · Email: {settings.email} · Режим работы:{" "}
                {settings.hours}
              </p>
            </aside>
          </article>
        </div>
      </main>

      <ContactsSection settings={settings} />
      <CookieConsentBanner />
    </div>
  );
}
