import type { Metadata } from "next";
import { CheckoutPageClient } from "@/components/CheckoutPageClient";
import { StorefrontShell } from "@/components/StorefrontShell";
import { buildImageByItemId } from "@/lib/catalog";
import { readStoreDb } from "@/lib/db";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "Оформление заказа | Почта Радости",
  description:
    "Оформление заказа на фотопечать и готовые подарки в студии «Почта Радости» (ТРК «Галерея», Нальчик).",
  path: "/checkout",
  noIndex: true,
});

export default async function CheckoutPage() {
  const db = await readStoreDb();
  const imageByItemId = buildImageByItemId(db);

  return (
    <StorefrontShell settings={db.settings}>
      <CheckoutPageClient
        settings={db.settings}
        imageByItemId={imageByItemId}
      />
    </StorefrontShell>
  );
}
