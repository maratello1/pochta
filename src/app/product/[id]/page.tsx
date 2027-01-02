import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductDetailClient } from "@/components/ProductDetailClient";
import { StorefrontShell } from "@/components/StorefrontShell";
import { INITIAL_STORE_DB } from "@/data/initial-data";
import { getProductCategoryLabel } from "@/lib/catalog";
import {
  getCoPurchaseCountsForItem,
  getPublicItemEngagement,
  readStoreDb,
} from "@/lib/db";
import { computeComplementaryProducts } from "@/lib/recommendations";
import {
  DEFAULT_OG_IMAGE_PATH,
  buildBreadcrumbListJsonLd,
  buildPageMetadata,
  buildProductJsonLd,
  safeJsonLd,
} from "@/lib/seo";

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
    return buildPageMetadata({
      title: "Товар не найден | Почта Радости",
      description:
        "Запрошенный товар не найден в каталоге подарков студии «Почта Радости».",
      path: `/product/${id}`,
      noIndex: true,
    });
  }

  return buildPageMetadata({
    title: `${product.title} (${product.priceDisplay}) | Почта Радости`,
    description: product.description,
    path: `/product/${product.id}`,
    image: product.imageUrl || DEFAULT_OG_IMAGE_PATH,
    imageAlt: product.title,
  });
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

  const productGraph = {
    "@context": "https://schema.org",
    "@graph": [
      buildProductJsonLd({
        product,
        settings: db.settings,
        ratingStats: engagement.ratingStats,
      }),
      buildBreadcrumbListJsonLd([
        { name: "Главная", path: "/" },
        { name: "Подарки и сувениры", path: "/catalog" },
        {
          name: getProductCategoryLabel(product.category),
          path: `/catalog/${product.category}`,
        },
        { name: product.title, path: `/product/${product.id}` },
      ]),
    ],
  };

  return (
    <StorefrontShell settings={db.settings}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLd(productGraph),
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
