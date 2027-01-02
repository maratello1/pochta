import type { Metadata } from "next";
import { ServicesCatalogClient } from "@/components/ServicesCatalogClient";
import { StorefrontShell } from "@/components/StorefrontShell";
import { readStoreDb } from "@/lib/db";
import {
  DEFAULT_OG_IMAGE_PATH,
  buildBreadcrumbListJsonLd,
  buildPageMetadata,
  safeJsonLd,
} from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "Услуги фотопечати и сувениров на заказ в Нальчике | Почта Радости",
  description:
    "Печать на кружках от 30 минут, футболках, подушках, металлических дипломах А5/А4, пазлах, брелоках-госномерах и фотодокументах в ТРК «Галерея» (-1 этаж).",
  path: "/services",
  image: DEFAULT_OG_IMAGE_PATH,
  imageAlt: "Услуги фотопечати и сувениров на заказ в Нальчике",
});

export default async function ServicesPage() {
  const db = await readStoreDb();

  const breadcrumbSchema = buildBreadcrumbListJsonLd(
    [
      { name: "Главная", path: "/" },
      { name: "Услуги печати", path: "/services" },
    ],
    true
  );

  return (
    <StorefrontShell settings={db.settings}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLd(breadcrumbSchema),
        }}
      />
      <ServicesCatalogClient services={db.services} settings={db.settings} />
    </StorefrontShell>
  );
}
