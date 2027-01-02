import type { Metadata } from "next";
import { CartPageClient } from "@/components/CartPageClient";
import { StorefrontShell } from "@/components/StorefrontShell";
import { buildImageByItemId } from "@/lib/catalog";
import { readStoreDb } from "@/lib/db";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "Корзина заказов | Почта Радости",
  description:
    "Ваша корзина подарков и индивидуальных услуг печати студии «Почта Радости» в Нальчике.",
  path: "/cart",
  noIndex: true,
});

const ADDON_PRODUCT_IDS = [
  "prod-giftboxes",
  "prod-stickers-50",
  "prod-choco",
  "prod-badges",
];

export default async function CartPage() {
  const db = await readStoreDb();
  const imageByItemId = buildImageByItemId(db);
  const addonProducts = ADDON_PRODUCT_IDS.map((id) =>
    db.products.find((p) => p.id === id)
  ).filter((item): item is NonNullable<typeof item> => Boolean(item));

  return (
    <StorefrontShell settings={db.settings}>
      <CartPageClient
        settings={db.settings}
        imageByItemId={imageByItemId}
        addonProducts={addonProducts}
      />
    </StorefrontShell>
  );
}
