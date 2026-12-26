import type { Metadata } from "next";
import { CatalogBrowserClient } from "@/components/CatalogBrowserClient";
import { StorefrontShell } from "@/components/StorefrontShell";
import { readStoreDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Каталог подарков, аниме- и K-pop-мерча в Нальчике | Почта Радости",
  description:
    "Более 1000 готовых подарков в зале на цокольном этаже ТРК «Галерея»: блайндбоксы Skullpanda, наборы Атака Титанов, Genshin Impact, сладости и подарочная упаковка.",
};

interface CatalogPageProps {
  searchParams?: Promise<{ q?: string }>;
}

export default async function CatalogPage({ searchParams }: CatalogPageProps) {
  const db = await readStoreDb();
  const resolvedParams =
    process.env.GITHUB_PAGES !== "1" && searchParams ? await searchParams : {};
  const initialQuery =
    typeof resolvedParams.q === "string" ? resolvedParams.q : "";

  return (
    <StorefrontShell settings={db.settings}>
      <CatalogBrowserClient
        key={initialQuery}
        products={db.products}
        settings={db.settings}
        initialQuery={initialQuery}
      />
    </StorefrontShell>
  );
}
