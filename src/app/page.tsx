import type { Metadata } from "next";
import { readStoreDb } from "@/lib/db";
import {
  DEFAULT_OG_IMAGE_PATH,
  DEFAULT_SITE_DESCRIPTION,
  DEFAULT_SITE_TITLE,
  buildPageMetadata,
} from "@/lib/seo";
import { StorefrontClient } from "@/components/StorefrontClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: DEFAULT_SITE_TITLE,
  description: DEFAULT_SITE_DESCRIPTION,
  path: "/",
  image: DEFAULT_OG_IMAGE_PATH,
  imageAlt: "Почта Радости — студия фотопечати и магазин подарков в Нальчике",
  keywords: [
    "печать на кружках Нальчик",
    "печать на футболках Нальчик",
    "магазин подарков ТРК Галерея",
    "аниме магазин Нальчик",
    "K-pop мерч",
    "блайндбоксы",
    "Почта Радости",
  ],
});

/**
 * Server Component home page reading live public CMS data from store-db.json
 * while stripping customer orders (PII) from the public HTML/RSC payload.
 */
export default async function HomePage({
  searchParams,
}: {
  searchParams?: Promise<{ service?: string; mode?: string }>;
}) {
  const db = await readStoreDb();
  const resolved =
    process.env.GITHUB_PAGES !== "1" && searchParams
      ? await searchParams
      : undefined;
  const requestedServiceId =
    typeof resolved?.service === "string" ? resolved.service.trim() : "";
  const validServiceId = db.services.some(
    (srv) => srv.active && srv.id === requestedServiceId
  )
    ? requestedServiceId
    : undefined;
  const initialVariantMode =
    resolved?.mode === "stock"
      ? "stock"
      : resolved?.mode === "order"
        ? "order"
        : undefined;

  return (
    <StorefrontClient
      initialDb={{ ...db, orders: [] }}
      initialServiceId={validServiceId}
      initialVariantMode={initialVariantMode}
    />
  );
}
