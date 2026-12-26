import type { ProductCategory, ProductItem, ServiceCategory } from "@/types/cms";

const COMPLEMENTARY_CATEGORY_AFFINITY: Record<
  ProductCategory | ServiceCategory,
  ProductCategory[]
> = {
  mugs: ["packaging_sweets", "anime_kpop", "blindboxes_toys"],
  textile: ["packaging_sweets", "anime_kpop", "stationery"],
  frames_diplomas: ["packaging_sweets", "stationery", "blindboxes_toys"],
  souvenirs_puzzles: ["packaging_sweets", "games_antistress", "anime_kpop"],
  photo_print: ["packaging_sweets", "stationery", "anime_kpop"],
  anime_kpop: ["packaging_sweets", "stationery", "blindboxes_toys"],
  blindboxes_toys: ["packaging_sweets", "games_antistress", "anime_kpop"],
  games_antistress: ["packaging_sweets", "blindboxes_toys", "stationery"],
  packaging_sweets: ["blindboxes_toys", "anime_kpop", "stationery"],
  stationery: ["packaging_sweets", "anime_kpop", "games_antistress"],
};

const UNIVERSAL_GIFT_BOOST_IDS = new Set([
  "prod-giftboxes",
  "prod-choco",
  "prod-ramen-buldak",
  "prod-badges",
  "prod-stickers-50",
]);

/**
 * Ranks complementary in-stock products ("С этим часто покупают") by blending
 * real SQLite co-purchase history with curated gift-studio category affinities.
 */
export function computeComplementaryProducts(input: {
  products: ProductItem[];
  targetKind: "product" | "service";
  targetId?: string;
  targetCategory?: ProductCategory | ServiceCategory;
  excludeProductIds?: string[];
  coPurchaseCounts?: Map<string, number>;
  limit?: number;
}): ProductItem[] {
  const excluded = new Set(input.excludeProductIds ?? []);
  if (input.targetKind === "product" && input.targetId) {
    excluded.add(input.targetId);
  }

  const affinityOrder = input.targetCategory
    ? COMPLEMENTARY_CATEGORY_AFFINITY[input.targetCategory] ?? ["packaging_sweets"]
    : (["packaging_sweets", "anime_kpop", "blindboxes_toys"] as ProductCategory[]);

  const scored = input.products
    .filter((p) => !excluded.has(p.id) && p.inStock && p.stockQty !== 0)
    .map((p) => {
      let score = 0;
      const coCount = input.coPurchaseCounts?.get(p.id) ?? 0;
      score += coCount * 25;

      const catRank = affinityOrder.indexOf(p.category);
      if (catRank === 0) score += 18;
      else if (catRank === 1) score += 12;
      else if (catRank === 2) score += 7;

      if (UNIVERSAL_GIFT_BOOST_IDS.has(p.id)) score += 10;
      if (p.badge) score += 3;

      return { product: p, score };
    })
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, input.limit ?? 4).map((entry) => entry.product);
}
