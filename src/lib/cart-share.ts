import type { AddToCartInput, CartItem } from "@/components/CartProvider";
import { extractBasePrice, formatRub, isPriceEstimate } from "@/lib/catalog";
import type { StoreDatabase } from "@/types/cms";

const MAX_SHARED_ITEMS = 20;
const SAFE_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * Encodes a cart snapshot into a compact URL-safe token referencing only real catalog IDs
 * and quantities (never trusting client prices during decode).
 */
export function encodeSharedCart(items: CartItem[]): string {
  const parts: string[] = [];
  for (const item of items.slice(0, MAX_SHARED_ITEMS)) {
    const prefix = item.kind === "service" ? "s" : "p";
    if (!SAFE_ID_RE.test(item.itemId)) continue;
    const qty = Math.max(1, Math.min(99, Math.round(item.quantity)));
    const varPart =
      item.variantId && SAFE_ID_RE.test(item.variantId) ? `:${item.variantId}` : "";
    parts.push(`${prefix}:${item.itemId}:${qty}${varPart}`);
  }
  return parts.join(",");
}

/**
 * Strictly validates a `?share=` cart token against authentic catalog entries,
 * recomputing real prices and respecting stock limits.
 */
export function decodeSharedCart(
  raw: string,
  db: Pick<StoreDatabase, "products" | "services">
): AddToCartInput[] {
  if (!raw || typeof raw !== "string") return [];
  const tokens = raw.split(",").slice(0, MAX_SHARED_ITEMS);
  const result: AddToCartInput[] = [];

  for (const token of tokens) {
    const pieces = token.trim().split(":");
    if (pieces.length < 3) continue;
    const [prefix, itemId, qtyRaw, variantId] = pieces;
    if (!SAFE_ID_RE.test(itemId)) continue;
    const parsedQty = Number.parseInt(qtyRaw, 10);
    if (!Number.isFinite(parsedQty) || parsedQty < 1) continue;
    const qty = Math.min(99, parsedQty);

    if (prefix === "p") {
      const product = db.products.find((p) => p.id === itemId);
      if (!product) continue;
      if (!product.inStock || product.stockQty === 0) continue;
      const variant = variantId
        ? product.variants?.find((v) => v.id === variantId)
        : undefined;
      const unitPrice = variant?.price ?? extractBasePrice(product.priceDisplay) ?? 0;
      const hasStock =
        typeof product.stockQty === "number" && Number.isFinite(product.stockQty);
      const boundedQty =
        hasStock && product.stockQty! > 0 ? Math.min(qty, product.stockQty!) : qty;
      result.push({
        kind: "product",
        itemId: product.id,
        title: product.title,
        shortLabel: product.shortLabel,
        imageUrl: product.imageUrl,
        priceDisplay: variant
          ? `${formatRub(variant.price)} (${variant.label})`
          : product.priceDisplay,
        unitPrice,
        priceIsEstimate: !variant && isPriceEstimate(product.priceDisplay),
        variantId: variant?.id,
        variantLabel: variant ? variant.label : "Готовый товар из зала",
        quantity: boundedQty,
        ...(hasStock && product.stockQty! > 0
          ? { maxQty: product.stockQty! }
          : {}),
        href: `/product/${product.id}`,
      });
    } else if (prefix === "s") {
      const service = db.services.find((s) => s.id === itemId && s.active);
      if (!service) continue;
      const variant = variantId
        ? service.variants?.find((v) => v.id === variantId)
        : undefined;
      const unitPrice = variant?.price ?? service.priceOrder;
      result.push({
        kind: "service",
        itemId: service.id,
        title: service.title,
        shortLabel: service.shortLabel,
        imageUrl: service.imageUrl,
        priceDisplay: variant
          ? `${formatRub(variant.price)} (${variant.label})`
          : `${service.priceOrder} ₽ на заказ`,
        unitPrice,
        priceIsEstimate: false,
        variantMode: variant?.mode ?? "order",
        variantId: variant?.id,
        variantLabel: variant ? variant.label : "На заказ с вашим фото/текстом",
        quantity: qty,
        wholesaleEligible: service.wholesaleEligible,
        href: `/services/${service.id}`,
      });
    }
  }

  return result;
}
