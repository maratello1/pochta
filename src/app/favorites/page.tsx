import type { Metadata } from "next";
import { FavoritesPageClient } from "@/components/FavoritesPageClient";
import { StorefrontShell } from "@/components/StorefrontShell";
import { readStoreDb } from "@/lib/db";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "Избранное — сохранённые подарки и услуги | Почта Радости",
  description:
    "Список понравившихся подарков, сюрприз-боксов и услуг фотопечати студии «Почта Радости» в Нальчике.",
  path: "/favorites",
  noIndex: true,
});

export default async function FavoritesPage() {
  const db = await readStoreDb();
  const stockByProductId: Record<
    string,
    { inStock: boolean; stockQty?: number }
  > = {};
  for (const prod of db.products) {
    stockByProductId[prod.id] = {
      inStock: prod.inStock,
      ...(typeof prod.stockQty === "number" ? { stockQty: prod.stockQty } : {}),
    };
  }

  return (
    <StorefrontShell settings={db.settings}>
      <FavoritesPageClient
        settings={db.settings}
        stockByProductId={stockByProductId}
      />
    </StorefrontShell>
  );
}
