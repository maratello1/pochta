import type { Metadata } from "next";
import { BoxBuilderClient } from "@/components/BoxBuilderClient";
import { StorefrontShell } from "@/components/StorefrontShell";
import { readStoreDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Собрать подарочный бокс — конструктор подарков | Почта Радости",
  description:
    "Интерактивный конструктор подарочного бокса в Нальчике: подарочная коробка, кружка или сувенир с вашим фото, азиатские сладости, значки и открытка с пожеланием.",
};

export default async function BoxBuilderPage() {
  const db = await readStoreDb();

  return (
    <StorefrontShell settings={db.settings}>
      <BoxBuilderClient
        products={db.products}
        services={db.services}
        settings={db.settings}
      />
    </StorefrontShell>
  );
}
