import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductDetailClient } from "@/components/ProductDetailClient";
import { StorefrontShell } from "@/components/StorefrontShell";
import { INITIAL_STORE_DB } from "@/data/initial-data";
import { withBasePath } from "@/lib/asset-path";
import { extractBasePrice, getProductCategoryLabel } from "@/lib/catalog";
import {
  getCoPurchaseCountsForItem,
  getPublicItemEngagement,
  readStoreDb,
} from "@/lib/db";
import { computeComplementaryProducts } from "@/lib/recommendations";

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return INITIAL_STORE_DB.products.map((item) => ({ id: item.id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const db = await readStoreDb();
  const product = db.products.find((item) => item.id === id);

  if (!product) {
    return {
      title: "Товар не найден | Почта Радости",
    };
  }

  const title = `${product.title} (${product.priceDisplay}) | Почта Радости`;
  return {
    title,
    description: product.description,
    openGraph: {
      title,
      description: product.description,
      locale: "ru_RU",
      type: "website",
      ...(product.imageUrl
        ? { images: [{ url: withBasePath(product.imageUrl), alt: product.title }] }
        : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: product.description,
    },
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const db = await readStoreDb();
  const product = db.products.find((item) => item.id === id);

  if (!product) {
    notFound();
  }

  const sameCategory = db.products.filter(
    (item) => item.id !== product.id && item.category === product.category
  );
  const otherProducts = db.products.filter(
    (item) => item.id !== product.id && item.category !== product.category
  );
  const relatedProducts = [...sameCategory, ...otherProducts].slice(0, 4);

  const [engagement, coPurchaseCounts] = await Promise.all([
    getPublicItemEngagement("product", product.id),
    getCoPurchaseCountsForItem(product.id),
  ]);
  const complementaryProducts = computeComplementaryProducts({
    products: db.products,
    targetKind: "product",
    targetId: product.id,
    targetCategory: product.category,
    coPurchaseCounts,
    limit: 4,
  });

  const rawSiteUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    (process.env.RAILWAY_PUBLIC_DOMAIN?.trim()
      ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN.trim()}`
      : "http://localhost:3010");
  const baseUrl = rawSiteUrl.replace(/\/$/, "");
  const numericPrice = extractBasePrice(product.priceDisplay);
  const availability = product.inStock
    ? "https://schema.org/InStock"
    : "https://schema.org/OutOfStock";

  const offers =
    product.variants && product.variants.length > 0
      ? {
          "@type": "AggregateOffer",
          priceCurrency: "RUB",
          lowPrice: Math.min(...product.variants.map((v) => v.price)),
          highPrice: Math.max(...product.variants.map((v) => v.price)),
          offerCount: product.variants.length,
          availability,
          offers: product.variants.map((variant) => ({
            "@type": "Offer",
            name: variant.label,
            priceCurrency: "RUB",
            price: variant.price,
            availability,
            url: `${baseUrl}/product/${product.id}`,
          })),
        }
      : numericPrice !== null
        ? {
            "@type": "Offer",
            priceCurrency: "RUB",
            price: numericPrice,
            availability,
            url: `${baseUrl}/product/${product.id}`,
          }
        : undefined;

  const productGraph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Product",
        name: product.title,
        description: product.description,
        category: getProductCategoryLabel(product.category),
        image: product.imageUrl ? [product.imageUrl] : undefined,
        sku: product.id,
        brand: {
          "@type": "Brand",
          name: db.settings.shopName,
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
        offers,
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
            name: "Подарки и сувениры",
            item: `${baseUrl}/catalog`,
          },
          {
            "@type": "ListItem",
            position: 3,
            name: getProductCategoryLabel(product.category),
            item: `${baseUrl}/catalog/${product.category}`,
          },
          {
            "@type": "ListItem",
            position: 4,
            name: product.title,
            item: `${baseUrl}/product/${product.id}`,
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
          __html: JSON.stringify(productGraph).replace(/</g, "\\u003c"),
        }}
      />
      <ProductDetailClient
        product={product}
        relatedProducts={relatedProducts}
        complementaryProducts={complementaryProducts}
        initialEngagement={engagement}
        settings={db.settings}
      />
    </StorefrontShell>
  );
}
