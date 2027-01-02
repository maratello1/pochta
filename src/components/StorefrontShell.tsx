import React from "react";
import { Header } from "@/components/Header";
import { ContactsSection } from "@/components/ContactsSection";
import { BackToTopButton } from "@/components/BackToTopButton";
import { CookieConsentBanner } from "@/components/CookieConsentBanner";
import type { ShopSettings } from "@/types/cms";

interface StorefrontShellProps {
  settings: ShopSettings;
  children: React.ReactNode;
}

/**
 * Shared multi-page storefront chrome providing sticky navigation, BVI toolbar,
 * TRK Galereya contacts/legal requisites footer, and 152-FZ cookie banner.
 */
export function StorefrontShell({ settings, children }: StorefrontShellProps) {
  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#0F172A]">
      <Header settings={settings} />
      <main>{children}</main>
      <ContactsSection settings={settings} />
      <BackToTopButton />
      <CookieConsentBanner />
    </div>
  );
}
