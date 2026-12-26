import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CatalogBrowserClient } from "@/components/CatalogBrowserClient";
import { StorefrontShell } from "@/components/StorefrontShell";
import { isValidProductCategory, PRODUCT_CATEGORIES } from "@/lib/catalog";
import { readStoreDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return PRODUCT_CATEGORIES.map((item) => ({ category: item.id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ category: string }>;
}): Promise<Metadata> {
  const { category } = await params;
  const meta = PRODUCT_CATEGORIES.find((item) => item.id === category);

  if (!meta) {
    return {
      title: "Категория не найдена | Почта Радости",
    };
  }

  return {
    title: `${meta.label} — купить в Нальчике | Почта Радости`,
    description: meta.shortDesc,
  };
}

export default async function CatalogCategoryPage({
  params,
}: {
  params: Promise<{ category: string }>;
}) {
  const { category } = await params;

  if (!isValidProductCategory(category)) {
    notFound();
  }

  const db = await readStoreDb();

  return (
    <StorefrontShell settings={db.settings}>
      <CatalogBrowserClient
        products={db.products}
        settings={db.settings}
        activeCategory={category}
      />
    </StorefrontShell>
  );
}
