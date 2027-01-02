import type { Metadata } from "next";
import { CorporatePortalClient } from "@/components/CorporatePortalClient";
import { StorefrontShell } from "@/components/StorefrontShell";
import { readStoreDb } from "@/lib/db";
import {
  DEFAULT_OG_IMAGE_PATH,
  buildBreadcrumbListJsonLd,
  buildFaqPageJsonLd,
  buildPageMetadata,
  safeJsonLd,
} from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title:
    "Корпоративные подарки и опт от 10 штук (−20%) в Нальчике | Почта Радости",
  description:
    "Печать логотипов на кружках, футболках, шопперах и металлических дипломах для компаний, школ, вузов и спортивных команд. Скидка 20% от 10 шт. и КП в PDF.",
  path: "/corporate",
  image: DEFAULT_OG_IMAGE_PATH,
  imageAlt: "Корпоративные подарки и оптовая печать от 10 штук в Нальчике",
});

export default async function CorporatePage() {
  const db = await readStoreDb();

  const corporateGraph = {
    "@context": "https://schema.org",
    "@graph": [
      buildBreadcrumbListJsonLd([
        { name: "Главная", path: "/" },
        { name: "Корпоративные заказы и опт", path: "/corporate" },
      ]),
      buildFaqPageJsonLd([
        {
          question: "От какого тиража действует оптовая скидка?",
          answer: `Скидка −${db.settings.discountPercent}% автоматически применяется на участвующие позиции печати при заказе от 10 штук.`,
        },
        {
          question: "Можно ли получить коммерческое предложение для юрлица или школы?",
          answer:
            "Да, в корпоративном калькуляторе можно сформировать КП в PDF и оформить оплату по безналичному счёту с закрывающими документами.",
        },
      ]),
    ],
  };

  return (
    <StorefrontShell settings={db.settings}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLd(corporateGraph),
        }}
      />
      <CorporatePortalClient services={db.services} settings={db.settings} />
    </StorefrontShell>
  );
}
