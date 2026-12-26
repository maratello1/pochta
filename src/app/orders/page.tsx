import type { Metadata } from "next";
import { OrderTrackerClient } from "@/components/OrderTrackerClient";
import { StorefrontShell } from "@/components/StorefrontShell";
import { readStoreDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Статус заказа | Почта Радости",
  description:
    "Проверка готовности печати кружек, футболок, сувениров и подарочных боксов в студии «Почта Радости» (ТРК «Галерея», Нальчик).",
};

export default async function OrdersTrackPage({
  searchParams,
}: {
  searchParams?: Promise<{ id?: string }>;
}) {
  const db = await readStoreDb();
  const resolved =
    process.env.GITHUB_PAGES !== "1" && searchParams
      ? await searchParams
      : undefined;
  const initialOrderId = typeof resolved?.id === "string" ? resolved.id.trim() : "";

  const catalogAssets: Record<
    string,
    { imageUrl: string; href: string; shortLabel: string; wholesaleEligible?: boolean }
  > = {};
  for (const srv of db.services) {
    catalogAssets[srv.id] = {
      imageUrl: srv.imageUrl,
      href: `/services/${srv.id}`,
      shortLabel: srv.shortLabel,
      wholesaleEligible: srv.wholesaleEligible,
    };
  }
  for (const prod of db.products) {
    catalogAssets[prod.id] = {
      imageUrl: prod.imageUrl,
      href: `/product/${prod.id}`,
      shortLabel: prod.shortLabel,
      wholesaleEligible: false,
    };
  }

  return (
    <StorefrontShell settings={db.settings}>
      <OrderTrackerClient
        settings={db.settings}
        socials={db.socials}
        initialOrderId={initialOrderId}
        catalogAssets={catalogAssets}
      />
    </StorefrontShell>
  );
}
