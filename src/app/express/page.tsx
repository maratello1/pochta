import type { Metadata } from "next";
import { ExpressOzonClient } from "@/components/ExpressOzonClient";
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
    "Экспресс-печать за 30 минут попутно с ПВЗ Ozon — Нальчик | Почта Радости",
  description:
    "Закажите кружку с фото, фото 10×15, брелок или подарок по пути в ПВЗ Ozon (ТРК «Галерея», −1 этаж, Нальчик). Готовность от 30 минут без очередей.",
  path: "/express",
  image: DEFAULT_OG_IMAGE_PATH,
  imageAlt: "Экспресс-печать за 30 минут попутно с ПВЗ Ozon — Почта Радости",
});

export default async function ExpressOzonPage() {
  const db = await readStoreDb();

  const expressGraph = {
    "@context": "https://schema.org",
    "@graph": [
      buildBreadcrumbListJsonLd([
        { name: "Главная", path: "/" },
        { name: "Экспресс к ПВЗ Ozon", path: "/express" },
      ]),
      buildFaqPageJsonLd([
        {
          question: "Как забрать заказ одновременно с посылкой в ПВЗ Ozon?",
          answer:
            "Оформите заказ на печать на сайте по пути в ТРК «Галерея» (−1 этаж, ул. Кирова, 1Д). Наш пункт выдачи Ozon и студия печати находятся в одном помещении — вы заберёте готовый подарок без ожидания.",
        },
        {
          question: "Что можно изготовить срочно за 20–40 минут?",
          answer:
            "Классические кружки с фото, кружки-хамелеон, акриловые и авто-брелоки, печать фотографий 10×15, фотопазлы и готовые подарочные боксы из зала.",
        },
      ]),
    ],
  };

  return (
    <StorefrontShell settings={db.settings}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLd(expressGraph),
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
