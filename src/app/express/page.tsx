import type { Metadata } from "next";
import { ExpressOzonClient } from "@/components/ExpressOzonClient";
import { StorefrontShell } from "@/components/StorefrontShell";
import { readStoreDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title:
    "Экспресс-печать за 30 минут попутно с ПВЗ Ozon — Нальчик | Почта Радости",
  description:
    "Закажите кружку с фото, фото 10×15, брелок или подарок по пути в ПВЗ Ozon (ТРК «Галерея», −1 этаж, Нальчик). Готовность от 30 минут без очередей.",
};

export default async function ExpressOzonPage() {
  const db = await readStoreDb();
  const rawSiteUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    (process.env.RAILWAY_PUBLIC_DOMAIN?.trim()
      ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN.trim()}`
      : "http://localhost:3010");
  const baseUrl = rawSiteUrl.replace(/\/$/, "");

  const expressGraph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Главная",
            item: `${baseUrl}/`,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Экспресс к ПВЗ Ozon",
            item: `${baseUrl}/express`,
          },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: [
          {
            "@type": "Question",
            name: "Как забрать заказ одновременно с посылкой в ПВЗ Ozon?",
            acceptedAnswer: {
              "@type": "Answer",
              text: `Оформите заказ на печать на сайте по пути в ТРК «Галерея» (−1 этаж, ул. Кирова, 1Д). Наш пункт выдачи Ozon и студия печати находятся в одном помещении — вы заберёте готовый подарок без ожидания.`,
            },
          },
          {
            "@type": "Question",
            name: "Что можно изготовить срочно за 20–40 минут?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "Классические кружки с фото, кружки-хамелеон, акриловые и авто-брелоки, печать фотографий 10×15, фотопазлы и готовые подарочные боксы из зала.",
            },
          },
        ],
      },
    ],
  };

  return (
    <StorefrontShell settings={db.settings}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(expressGraph).replace(/</g, "\\u003c"),
        }}
      />
      <ExpressOzonClient
        services={db.services}
        products={db.products}
        settings={db.settings}
      />
    </StorefrontShell>
  );
}
