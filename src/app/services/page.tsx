import type { Metadata } from "next";
import { ServicesCatalogClient } from "@/components/ServicesCatalogClient";
import { StorefrontShell } from "@/components/StorefrontShell";
import { readStoreDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Услуги фотопечати и сувениров на заказ в Нальчике | Почта Радости",
  description:
    "Печать на кружках от 30 минут, футболках, подушках, металлических дипломах А5/А4, пазлах, брелоках-госномерах и фотодокументах в ТРК «Галерея» (-1 этаж).",
};

export default async function ServicesPage() {
  const db = await readStoreDb();

  return (
    <StorefrontShell settings={db.settings}>
      <ServicesCatalogClient services={db.services} settings={db.settings} />
    </StorefrontShell>
  );
}
