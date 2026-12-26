import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { PortfolioSection } from "@/components/PortfolioSection";
import { StorefrontShell } from "@/components/StorefrontShell";
import { readStoreDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Примеры работ и живые фото зала | Почта Радости Нальчик",
  description:
    "Реальные примеры печати на кружках, футболках, дипломах на металле, рамках с глазами и витрины подарков в ТРК «Галерея» (-1 этаж).",
};

export default async function PortfolioPage() {
  const db = await readStoreDb();

  return (
    <StorefrontShell settings={db.settings}>
      <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
        <Breadcrumbs items={[{ label: "Примеры работ и фото зала" }]} />
      </div>
      <PortfolioSection
        portfolio={db.portfolio}
        showPageLink={false}
        headingLevel="h1"
      />
    </StorefrontShell>
  );
}
