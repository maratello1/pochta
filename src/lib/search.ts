import {
  extractBasePrice,
  getProductCategoryLabel,
  getProductSortPrice,
  getServiceCategoryLabel,
} from "@/lib/catalog";
import type {
  ProductCategory,
  ProductItem,
  ServiceCategory,
  ServiceItem,
} from "@/types/cms";

const EN_TO_RU_MAP: Record<string, string> = {
  q: "й",
  w: "ц",
  e: "у",
  r: "к",
  t: "е",
  y: "н",
  u: "г",
  i: "ш",
  o: "щ",
  p: "з",
  "[": "х",
  "]": "ъ",
  a: "ф",
  s: "ы",
  d: "в",
  f: "а",
  g: "п",
  h: "р",
  j: "о",
  k: "л",
  l: "д",
  ";": "ж",
  "'": "э",
  z: "я",
  x: "ч",
  c: "с",
  v: "м",
  b: "и",
  n: "т",
  m: "ь",
  ",": "б",
  ".": "ю",
  "`": "ё",
};

const RU_TO_EN_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(EN_TO_RU_MAP).map(([en, ru]) => [ru, en])
);

const SYNONYM_GROUPS: string[][] = [
  ["кружка", "кружки", "чашка", "бокал", "mug", "mugs", "хамелеон", "термокружка"],
  ["футболка", "футболки", "майка", "тишка", "лонгслив", "tshirt", "t-shirt"],
  ["аниме", "анимэ", "anime", "геншин", "genshin", "наруто", "naruto", "клинок", "титан", "атака"],
  ["кпоп", "kpop", "k-pop", "кейпоп", "skzoo", "bts", "бтс", "стрэй", "stray", "blackpink"],
  ["блайндбокс", "блайндбоксы", "сюрприз", "skullpanda", "скаллпанда", "лабубу", "labubu", "popmart"],
  ["брелок", "брелки", "брелоки", "госномер", "жетон"],
  ["пазл", "пазлы", "puzzle", "мозаика"],
  ["диплом", "дипломы", "грамота", "плакетка", "рамка", "фоторамка", "метрика"],
  ["шоппер", "сумка", "тоут", "текстиль"],
  ["подушка", "подушки", "пайетки"],
  ["сладости", "шоколад", "рамен", "булдак", "buldak", "лапша", "конфеты", "снэк"],
  ["упаковка", "коробка", "коробочка", "пакет", "открытка", "бант"],
  ["значок", "значки", "стикер", "стикеры", "наклейки", "канцелярия", "блокнот", "тетрадь"],
];

const SYNONYM_LOOKUP = new Map<string, string[]>();
for (const group of SYNONYM_GROUPS) {
  for (const term of group) {
    SYNONYM_LOOKUP.set(term, group);
  }
}

/**
 * Converts mistyped QWERTY keyboard input to Russian ЙЦУКЕН (or vice versa).
 * For example `"rhe;rf"` -> `"кружка"`, `"aen,jkrf"` -> `"футболка"`.
 */
export function convertKeyboardLayout(raw: string): string {
  const lower = raw.toLowerCase();
  const latinCount = (lower.match(/[a-z;'\[\],.`]/g) ?? []).length;
  const cyrillicCount = (lower.match(/[а-яё]/g) ?? []).length;

  if (latinCount > cyrillicCount) {
    return Array.from(lower)
      .map((ch) => EN_TO_RU_MAP[ch] ?? ch)
      .join("");
  }
  if (cyrillicCount > latinCount) {
    return Array.from(lower)
      .map((ch) => RU_TO_EN_MAP[ch] ?? ch)
      .join("");
  }
  return lower;
}

function normalizeToken(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^a-zа-я0-9-]+/g, "")
    .trim();
}

function stemRussianWord(word: string): string {
  if (word.length < 5) return word;
  return word.replace(
    /(ами|ями|ому|ему|ого|его|ыми|ими|ах|ях|ов|ев|ей|ом|ем|ою|ею|ую|юю|ий|ый|ой|ая|яя|ое|ее|ие|ые|у|ю|а|я|е|и|о|ы)$/u,
    ""
  );
}

function tokenize(text: string): string[] {
  return text
    .split(/[\s/|,.;:!?()«»"']+/)
    .map(normalizeToken)
    .filter((t) => t.length >= 2);
}

/**
 * Bounded Damerau-Levenshtein distance (including adjacent transposition) for typo tolerance.
 */
function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 2) return 99;
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0)
  );
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      ) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
    }
  }
  return dp[m][n];
}

export type MatchReason = "exact" | "layout" | "typo" | "synonym" | null;

interface ScoredFields {
  title: string;
  shortLabel: string;
  categoryLabel: string;
  badge: string;
  variantsText: string;
  description: string;
}

function scoreSingleQueryAgainstItem(
  queryStr: string,
  fields: ScoredFields
): { score: number; reason: MatchReason } {
  const cleanQ = normalizeToken(queryStr);
  if (!cleanQ) return { score: 0, reason: null };

  const title = fields.title.toLowerCase().replace(/ё/g, "е");
  const shortLabel = fields.shortLabel.toLowerCase().replace(/ё/g, "е");
  const cat = fields.categoryLabel.toLowerCase().replace(/ё/g, "е");
  const badge = fields.badge.toLowerCase().replace(/ё/g, "е");
  const variants = fields.variantsText.toLowerCase().replace(/ё/g, "е");
  const desc = fields.description.toLowerCase().replace(/ё/g, "е");

  const tokens = tokenize(queryStr);
  if (tokens.length === 0) return { score: 0, reason: null };

  let totalScore = 0;
  let primaryReason: MatchReason = null;

  // Whole-phrase boost
  if (title.includes(cleanQ)) {
    totalScore += 55;
    primaryReason = "exact";
  } else if (shortLabel.includes(cleanQ)) {
    totalScore += 45;
    primaryReason = "exact";
  }

  const haystackWords = tokenize(
    `${title} ${shortLabel} ${cat} ${badge} ${variants}`
  );
  const descWords = tokenize(desc);

  for (const tok of tokens) {
    const stem = stemRussianWord(tok);
    let tokenBest = 0;
    let tokenReason: MatchReason = null;

    if (shortLabel.includes(tok) || title.includes(tok)) {
      tokenBest = 32;
      tokenReason = "exact";
    } else if (
      badge.includes(tok) ||
      cat.includes(tok) ||
      variants.includes(tok)
    ) {
      tokenBest = 22;
      tokenReason = "exact";
    } else if (desc.includes(tok)) {
      tokenBest = 14;
      tokenReason = "exact";
    } else if (
      stem.length >= 4 &&
      (title.includes(stem) || shortLabel.includes(stem) || desc.includes(stem))
    ) {
      tokenBest = 18;
      tokenReason = "exact";
    }

    // Synonym expansion
    if (tokenBest === 0) {
      const syns = SYNONYM_LOOKUP.get(tok) ?? SYNONYM_LOOKUP.get(stem);
      if (syns) {
        for (const syn of syns) {
          if (title.includes(syn) || shortLabel.includes(syn)) {
            tokenBest = 20;
            tokenReason = "synonym";
            break;
          }
          if (cat.includes(syn) || desc.includes(syn)) {
            tokenBest = 12;
            tokenReason = "synonym";
            break;
          }
        }
      }
    }

    // Fuzzy typo matching
    if (tokenBest === 0 && tok.length >= 4) {
      const maxDist = tok.length >= 7 ? 2 : 1;
      for (const word of haystackWords) {
        if (Math.abs(word.length - tok.length) > maxDist) continue;
        const d = damerauLevenshtein(tok, word);
        if (d <= maxDist) {
          tokenBest = Math.max(tokenBest, 24 - d * 6);
          tokenReason = "typo";
        }
      }
      if (tokenBest === 0) {
        for (const word of descWords) {
          if (Math.abs(word.length - tok.length) > maxDist) continue;
          const d = damerauLevenshtein(tok, word);
          if (d <= maxDist) {
            tokenBest = Math.max(tokenBest, 12 - d * 3);
            tokenReason = "typo";
          }
        }
      }
    }

    if (tokenBest === 0) {
      return { score: 0, reason: null };
    }
    totalScore += tokenBest;
    if (!primaryReason || tokenReason === "typo" || tokenReason === "synonym") {
      primaryReason = primaryReason ?? tokenReason;
    }
  }

  return { score: totalScore, reason: primaryReason };
}

export interface SmartSearchInput {
  services: ServiceItem[];
  products: ProductItem[];
  query?: string;
  kind?: "all" | "service" | "product";
  category?: ServiceCategory | ProductCategory | "all";
  onlyInStock?: boolean;
  minPrice?: number | null;
  maxPrice?: number | null;
  sort?: "default" | "price-asc" | "price-desc" | "title";
}

export interface SmartSearchResult {
  services: ServiceItem[];
  products: ProductItem[];
  correctedQuery: string | null;
  matchReason: MatchReason;
  totalMatches: number;
}

/**
 * Smart multi-domain search supporting keyboard layout conversion (QWERTY<->ЙЦУКЕН),
 * Damerau-Levenshtein typo tolerance, bilingual synonyms, price facets, and relevance ranking.
 */
export function smartSearchCatalog(input: SmartSearchInput): SmartSearchResult {
  const rawQuery = (input.query ?? "").trim();
  const kind = input.kind ?? "all";
  const sort = input.sort ?? "default";
  const minPrice =
    typeof input.minPrice === "number" && Number.isFinite(input.minPrice) && input.minPrice >= 0
      ? input.minPrice
      : null;
  const maxPrice =
    typeof input.maxPrice === "number" && Number.isFinite(input.maxPrice) && input.maxPrice >= 0
      ? input.maxPrice
      : null;

  const baseServices =
    kind === "product"
      ? []
      : input.services.filter((srv) => {
          if (!srv.active) return false;
          if (
            input.category &&
            input.category !== "all" &&
            srv.category !== input.category
          ) {
            return false;
          }
          const price = srv.priceStock ?? srv.priceOrder;
          if (minPrice !== null && price < minPrice) return false;
          if (maxPrice !== null && price > maxPrice) return false;
          return true;
        });

  const baseProducts =
    kind === "service"
      ? []
      : input.products.filter((prod) => {
          if (
            input.category &&
            input.category !== "all" &&
            prod.category !== input.category
          ) {
            return false;
          }
          if (input.onlyInStock && (!prod.inStock || prod.stockQty === 0)) {
            return false;
          }
          const price = extractBasePrice(prod.priceDisplay);
          if (minPrice !== null && (price === null || price < minPrice)) {
            return false;
          }
          if (maxPrice !== null && (price === null || price > maxPrice)) {
            return false;
          }
          return true;
        });

  const sortProducts = (list: ProductItem[]): ProductItem[] => {
    if (sort === "price-asc") {
      return [...list].sort((a, b) => getProductSortPrice(a) - getProductSortPrice(b));
    }
    if (sort === "price-desc") {
      return [...list].sort((a, b) => getProductSortPrice(b) - getProductSortPrice(a));
    }
    if (sort === "title") {
      return [...list].sort((a, b) => a.title.localeCompare(b.title, "ru"));
    }
    return list;
  };

  if (!rawQuery) {
    const sortedProds = sortProducts(baseProducts);
    return {
      services: baseServices,
      products: sortedProds,
      correctedQuery: null,
      matchReason: null,
      totalMatches: baseServices.length + sortedProds.length,
    };
  }

  const runPass = (q: string) => {
    const scoredServices: Array<{ item: ServiceItem; score: number; reason: MatchReason }> = [];
    for (const srv of baseServices) {
      const res = scoreSingleQueryAgainstItem(q, {
        title: srv.title,
        shortLabel: srv.shortLabel,
        categoryLabel: getServiceCategoryLabel(srv.category),
        badge: srv.badge ?? "",
        variantsText: (srv.variants ?? []).map((v) => v.label).join(" "),
        description: srv.description,
      });
      if (res.score > 0) {
        scoredServices.push({ item: srv, score: res.score, reason: res.reason });
      }
    }

    const scoredProducts: Array<{ item: ProductItem; score: number; reason: MatchReason }> = [];
    for (const prod of baseProducts) {
      const res = scoreSingleQueryAgainstItem(q, {
        title: prod.title,
        shortLabel: prod.shortLabel,
        categoryLabel: getProductCategoryLabel(prod.category),
        badge: prod.badge ?? "",
        variantsText: (prod.variants ?? []).map((v) => v.label).join(" "),
        description: prod.description,
      });
      if (res.score > 0) {
        scoredProducts.push({ item: prod, score: res.score, reason: res.reason });
      }
    }

    scoredServices.sort((a, b) => b.score - a.score);
    scoredProducts.sort((a, b) => b.score - a.score);

    return {
      services: scoredServices,
      products: scoredProducts,
      total: scoredServices.length + scoredProducts.length,
    };
  };

  const directPass = runPass(rawQuery);
  if (directPass.total > 0) {
    const firstReason =
      directPass.services[0]?.reason ?? directPass.products[0]?.reason ?? "exact";
    const servicesOut = directPass.services.map((e) => e.item);
    const productsOut =
      sort === "default"
        ? directPass.products.map((e) => e.item)
        : sortProducts(directPass.products.map((e) => e.item));

    return {
      services: servicesOut,
      products: productsOut,
      correctedQuery: null,
      matchReason: firstReason,
      totalMatches: directPass.total,
    };
  }

  // Try keyboard layout flip fallback (e.g. "rhe;rf" -> "кружка")
  const flipped = convertKeyboardLayout(rawQuery);
  if (flipped && flipped !== rawQuery.toLowerCase()) {
    const layoutPass = runPass(flipped);
    if (layoutPass.total > 0) {
      const servicesOut = layoutPass.services.map((e) => e.item);
      const productsOut =
        sort === "default"
          ? layoutPass.products.map((e) => e.item)
          : sortProducts(layoutPass.products.map((e) => e.item));

      return {
        services: servicesOut,
        products: productsOut,
        correctedQuery: flipped,
        matchReason: "layout",
        totalMatches: layoutPass.total,
      };
    }
  }

  return {
    services: [],
    products: [],
    correctedQuery: null,
    matchReason: null,
    totalMatches: 0,
  };
}
