import type { Metadata } from "next";
import { CorporatePortalClient } from "@/components/CorporatePortalClient";
import { StorefrontShell } from "@/components/StorefrontShell";
import { readStoreDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title:
    "Корпоративные подарки и опт от 10 штук (−20%) в Нальчике | Почта Радости",
  description:
    "Печать логотипов на кружках, футболках, шопперах и металлических дипломах для компаний, школ, вузов и спортивных команд. Скидка 20% от 10 шт. и КП в PDF.",
};

export default async function CorporatePage() {
  const db = await readStoreDb();

  return (
    <StorefrontShell settings={db.settings}>
      <CorporatePortalClient services={db.services} settings={db.settings} />
    </StorefrontShell>
  );
}
