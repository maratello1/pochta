import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ServiceDetailClient } from "@/components/ServiceDetailClient";
import { StorefrontShell } from "@/components/StorefrontShell";
import { INITIAL_STORE_DB } from "@/data/initial-data";
import {
  getCoPurchaseCountsForItem,
  getPublicItemEngagement,
  readStoreDb,
} from "@/lib/db";
import { computeComplementaryProducts } from "@/lib/recommendations";
import {
  DEFAULT_OG_IMAGE_PATH,
  buildBreadcrumbListJsonLd,
  buildFaqPageJsonLd,
  buildPageMetadata,
  buildServiceJsonLd,
  safeJsonLd,
} from "@/lib/seo";

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return INITIAL_STORE_DB.services
    .filter((item) => item.active)
    .map((item) => ({ id: item.id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const db = await readStoreDb();
  const service = db.services.find((item) => item.id === id && item.active);

  if (!service) {
    return buildPageMetadata({
      title: "Услуга не найдена | Почта Радости",
      description:
        "Запрошенная услуга печати не найдена в каталоге студии «Почта Радости».",
      path: `/services/${id}`,
      noIndex: true,
    });
  }

  return buildPageMetadata({
    title: `${service.title} (${service.priceDisplay}) | Почта Радости`,
    description: service.description,
    path: `/services/${service.id}`,
    image: service.imageUrl || DEFAULT_OG_IMAGE_PATH,
    imageAlt: service.title,
  });
}

export default async function ServiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const db = await readStoreDb();
  const service = db.services.find((item) => item.id === id && item.active);

  if (!service) {
    notFound();
  }

  const sameCat = db.services.filter(
    (item) =>
      item.active && item.id !== service.id && item.category === service.category
  );
  const others = db.services.filter(
    (item) =>
      item.active && item.id !== service.id && item.category !== service.category
  );
  const relatedServices = [...sameCat, ...others].slice(0, 3);
  const [engagement, coPurchaseCounts] = await Promise.all([
    getPublicItemEngagement("service", service.id),
    getCoPurchaseCountsForItem(service.id),
  ]);
  const complementaryProducts = computeComplementaryProducts({
    products: db.products,
    targetKind: "service",
    targetId: service.id,
    targetCategory: service.category,
    coPurchaseCounts,
    limit: 4,
  });

  const serviceGraph = {
    "@context": "https://schema.org",
    "@graph": [
      buildServiceJsonLd({
        service,
        settings: db.settings,
        ratingStats: engagement.ratingStats,
      }),
      buildBreadcrumbListJsonLd([
        { name: "Главная", path: "/" },
        { name: "Услуги печати", path: "/services" },
        { name: service.title, path: `/services/${service.id}` },
      ]),
      buildFaqPageJsonLd([
        {
          question: `Сколько времени занимает изготовление «${service.title}»?`,
          answer: `Стандартный срок изготовления — ${service.turnaround}. Забрать готовый заказ можно по адресу: ${db.settings.address}.`,
        },
        {
          question: "Есть ли скидка при корпоративном или оптовом заказе?",
          answer: service.wholesaleEligible
            ? `Да, при тираже от 10 штук действует оптовая скидка −${db.settings.discountPercent}%. Также можно рассчитать тираж на странице корпоративных заказов.`
            : "Условия на тираж от 10 штук уточняйте при расчёте на сайте или в чате студии.",
        },
      ]),
    ],
  };

  return (
    <StorefrontShell settings={db.settings}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLd(serviceGraph),
        }}
      />
      <ServiceDetailClient
        service={service}
        relatedServices={relatedServices}
        complementaryProducts={complementaryProducts}
        initialEngagement={engagement}
        settings={db.settings}
      />
    </StorefrontShell>
  );
}
