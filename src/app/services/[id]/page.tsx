import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ServiceDetailClient } from "@/components/ServiceDetailClient";
import { StorefrontShell } from "@/components/StorefrontShell";
import { INITIAL_STORE_DB } from "@/data/initial-data";
import { withBasePath } from "@/lib/asset-path";
import { extractBasePrice, getServiceCategoryLabel } from "@/lib/catalog";
import {
  getCoPurchaseCountsForItem,
  getPublicItemEngagement,
  readStoreDb,
} from "@/lib/db";
import { computeComplementaryProducts } from "@/lib/recommendations";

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
    return {
      title: "Услуга не найдена | Почта Радости",
    };
  }

  const title = `${service.title} (${service.priceDisplay}) | Почта Радости`;
  return {
    title,
    description: service.description,
    openGraph: {
      title,
      description: service.description,
      locale: "ru_RU",
      type: "website",
      ...(service.imageUrl
        ? { images: [{ url: withBasePath(service.imageUrl), alt: service.title }] }
        : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: service.description,
    },
  };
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
  const rawSiteUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    (process.env.RAILWAY_PUBLIC_DOMAIN?.trim()
      ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN.trim()}`
      : "http://localhost:3010");
  const baseUrl = rawSiteUrl.replace(/\/$/, "");
  const fallbackPrice = extractBasePrice(service.priceDisplay) ?? service.priceOrder;

  const serviceOffers =
    service.variants && service.variants.length > 0
      ? {
          "@type": "AggregateOffer",
          priceCurrency: "RUB",
          lowPrice: Math.min(...service.variants.map((v) => v.price)),
          highPrice: Math.max(...service.variants.map((v) => v.price)),
          offerCount: service.variants.length,
          url: `${baseUrl}/services/${service.id}`,
        }
      : {
          "@type": "Offer",
          priceCurrency: "RUB",
          price: fallbackPrice,
          url: `${baseUrl}/services/${service.id}`,
        };

  const serviceGraph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Service",
        name: service.title,
        description: service.description,
        serviceType: getServiceCategoryLabel(service.category),
        image: service.imageUrl ? [service.imageUrl] : undefined,
        areaServed: "Нальчик, Кабардино-Балкарская Республика",
        provider: {
          "@type": "LocalBusiness",
          name: db.settings.shopName,
          telephone: db.settings.phoneDisplay,
          address: db.settings.address,
        },
        ...(engagement.ratingStats.count > 0
          ? {
              aggregateRating: {
                "@type": "AggregateRating",
                ratingValue: engagement.ratingStats.average,
                reviewCount: engagement.ratingStats.count,
                bestRating: 5,
                worstRating: 1,
              },
            }
          : {}),
        offers: serviceOffers,
      },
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
            name: "Услуги печати",
            item: `${baseUrl}/services`,
          },
          {
            "@type": "ListItem",
            position: 3,
            name: service.title,
            item: `${baseUrl}/services/${service.id}`,
          },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: [
          {
            "@type": "Question",
            name: `Сколько времени занимает изготовление «${service.title}»?`,
            acceptedAnswer: {
              "@type": "Answer",
              text: `Стандартный срок изготовления — ${service.turnaround}. Забрать готовый заказ можно по адресу: ${db.settings.address}.`,
            },
          },
          {
            "@type": "Question",
            name: "Есть ли скидка при корпоративном или оптовом заказе?",
            acceptedAnswer: {
              "@type": "Answer",
              text: service.wholesaleEligible
                ? `Да, при тираже от 10 штук действует оптовая скидка −${db.settings.discountPercent}%. Также можно рассчитать тираж на странице /corporate.`
                : `Условия на тираж от 10 штук уточняйте при расчёте на сайте или в чате студии.`,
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
          __html: JSON.stringify(serviceGraph).replace(/</g, "\\u003c"),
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
