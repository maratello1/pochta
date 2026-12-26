import type { Metadata } from "next";
import { CheckoutPageClient } from "@/components/CheckoutPageClient";
import { StorefrontShell } from "@/components/StorefrontShell";
import { buildImageByItemId } from "@/lib/catalog";
import { readStoreDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Оформление заказа | Почта Радости",
  robots: {
    index: false,
    follow: false,
  },
};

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
