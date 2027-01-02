import type { Metadata } from "next";
import { CatalogBrowserClient } from "@/components/CatalogBrowserClient";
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
  title: "Каталог подарков, аниме- и K-pop-мерча в Нальчике | Почта Радости",
  description:
    "Более 1000 готовых подарков в зале на цокольном этаже ТРК «Галерея»: блайндбоксы Skullpanda, наборы Атака Титанов, Genshin Impact, сладости и подарочная упаковка.",
  path: "/catalog",
  image: DEFAULT_OG_IMAGE_PATH,
  imageAlt: "Каталог готовых подарков, аниме- и K-pop-мерча в Нальчике",
});

interface CatalogPageProps {
  searchParams?: Promise<{ q?: string }>;
}

export default async function CatalogPage({ searchParams }: CatalogPageProps) {
  const db = await readStoreDb();
  const resolvedParams =
    process.env.GITHUB_PAGES !== "1" && searchParams ? await searchParams : {};
  const initialQuery =
    typeof resolvedParams.q === "string" ? resolvedParams.q : "";

  const breadcrumbSchema = buildBreadcrumbListJsonLd(
    [
      { name: "Главная", path: "/" },
      { name: "Каталог подарков", path: "/catalog" },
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
      <CatalogBrowserClient
        key={initialQuery}
        products={db.products}
        settings={db.settings}
        initialQuery={initialQuery}
      />
    </StorefrontShell>
  );
}
