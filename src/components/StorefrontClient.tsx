"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Header } from "@/components/Header";
import { HeroSection } from "@/components/HeroSection";
import { ServicesSection } from "@/components/ServicesSection";
import { GiftFinderSection } from "@/components/GiftFinderSection";
import { OrderCalculator } from "@/components/OrderCalculator";
import { PortfolioSection } from "@/components/PortfolioSection";
import { RetailCatalogSection } from "@/components/RetailCatalogSection";
import { SocialsAndReviewsSection } from "@/components/SocialsAndReviewsSection";
import { ContactsSection } from "@/components/ContactsSection";
import { BackToTopButton } from "@/components/BackToTopButton";
import { CookieConsentBanner } from "@/components/CookieConsentBanner";
import { resolveStorefrontLayout } from "@/data/initial-data";
import type { HomepageSectionConfig, StoreDatabase } from "@/types/cms";

interface StorefrontClientProps {
  initialDb: StoreDatabase;
  initialServiceId?: string;
  initialVariantMode?: "order" | "stock";
}

/**
 * Interactive storefront shell coordinating dynamic layout ordering, visibility,
 * and catalog selection into the online order calculator or /services/[id].
 */
export function StorefrontClient({
  initialDb,
  initialServiceId,
  initialVariantMode = "order",
}: StorefrontClientProps) {
  const router = useRouter();
  const layout = useMemo(
    () => resolveStorefrontLayout(initialDb.settings.layout),
    [initialDb.settings.layout]
  );

  const isCalculatorVisible = useMemo(
    () => layout.sections.some((sec) => sec.id === "calculator" && sec.visible),
    [layout.sections]
  );

  const defaultServiceId =
    initialServiceId ??
    initialDb.services.find((srv) => srv.active)?.id ??
    initialDb.services[0]?.id ??
    "srv-mug-classic";

  const [selectedServiceId, setSelectedServiceId] =
    useState<string>(defaultServiceId);
  const [selectedVariantMode, setSelectedVariantMode] = useState<
    "order" | "stock"
  >(initialVariantMode);

  function handleJumpToCalculator(
    serviceId: string,
    variantMode: "order" | "stock" = "order"
  ) {
    if (!isCalculatorVisible) {
      router.push(
        `/services/${encodeURIComponent(serviceId)}?mode=${encodeURIComponent(variantMode)}`
      );
      return;
    }

    setSelectedServiceId(serviceId);
    setSelectedVariantMode(variantMode);

    const calcElement = document.getElementById("calculator");
    if (calcElement) {
      calcElement.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function renderSection(sec: HomepageSectionConfig) {
    switch (sec.id) {
      case "services":
        return (
          <ServicesSection
            key={sec.id}
            services={initialDb.services}
            onSelectService={(id) => handleJumpToCalculator(id, "order")}
            sectionConfig={sec}
          />
        );
      case "gift_finder":
        return (
          <GiftFinderSection
            key={sec.id}
            services={initialDb.services}
            products={initialDb.products}
            onSelectService={(id) => handleJumpToCalculator(id, "order")}
            sectionConfig={sec}
          />
        );
      case "calculator":
        return (
          <OrderCalculator
            key={sec.id}
            services={initialDb.services}
            settings={initialDb.settings}
            selectedServiceId={selectedServiceId}
            selectedVariantMode={selectedVariantMode}
            onSelectServiceId={setSelectedServiceId}
            onChangeVariantMode={setSelectedVariantMode}
            sectionConfig={sec}
          />
        );
      case "portfolio":
        return (
          <PortfolioSection
            key={sec.id}
            portfolio={initialDb.portfolio}
            onOrderSimilar={(id) => handleJumpToCalculator(id, "order")}
            compactLimit={6}
            sectionConfig={sec}
          />
        );
      case "catalog":
        return (
          <RetailCatalogSection
            key={sec.id}
            products={initialDb.products}
            settings={initialDb.settings}
            sectionConfig={sec}
          />
        );
      case "socials":
        return (
          <SocialsAndReviewsSection
            key={sec.id}
            socials={initialDb.socials}
            reviews={initialDb.reviews}
            sectionConfig={sec}
          />
        );
      default:
        return null;
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#0F172A]">
      <Header settings={initialDb.settings} />
      <main>
        <HeroSection
          settings={initialDb.settings}
          services={initialDb.services}
          onSelectService={handleJumpToCalculator}
        />
        {layout.sections
          .filter((sec) => sec.visible)
          .map((sec) => renderSection(sec))}
      </main>
      <ContactsSection settings={initialDb.settings} />
      <BackToTopButton />
      <CookieConsentBanner />
    </div>
  );
}
