"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { trackStoreEvent } from "@/lib/analytics";
import { IS_STATIC_EXPORT } from "@/lib/asset-path";
import {
  computeDesignerAssistFee,
  isSafeImageDataUrl,
  resolveDesignerAssistMode,
  type DesignerAssistMode,
} from "@/lib/mockup";

export interface CartItem {
  key: string;
  kind: "product" | "service";
  itemId: string;
  title: string;
  shortLabel: string;
  imageUrl: string;
  priceDisplay: string;
  unitPrice: number;
  priceIsEstimate: boolean;
  variantMode?: "order" | "stock";
  variantId?: string;
  variantLabel: string;
  quantity: number;
  maxQty?: number;
  wholesaleEligible?: boolean;
  designerAssist?: DesignerAssistMode;
  customText?: string;
  customPhotoName?: string;
  customPhotoDataUrl?: string;
  originalPhotoId?: string;
  href: string;
}

export interface AddToCartInput {
  kind: "product" | "service";
  itemId: string;
  title: string;
  shortLabel: string;
  imageUrl: string;
  priceDisplay: string;
  unitPrice: number;
  priceIsEstimate: boolean;
  variantMode?: "order" | "stock";
  variantId?: string;
  variantLabel: string;
  quantity?: number;
  maxQty?: number;
  wholesaleEligible?: boolean;
  designerAssist?: DesignerAssistMode;
  customText?: string;
  customPhotoName?: string;
  customPhotoDataUrl?: string;
  originalPhotoId?: string;
  href: string;
}

export interface FavoriteItem {
  key: string;
  kind: "product" | "service";
  itemId: string;
  title: string;
  shortLabel: string;
  imageUrl: string;
  priceDisplay: string;
  unitPrice: number;
  priceIsEstimate: boolean;
  wholesaleEligible?: boolean;
  categoryLabel: string;
  href: string;
}

export type FavoriteInput = Omit<FavoriteItem, "key">;
export type CartDrawerTab = "cart" | "favorites";

interface AddedNotice {
  id: number;
  kind: "product" | "service";
  itemId: string;
  shortLabel: string;
  unitPrice: number;
  imageUrl: string;
}

interface CartTotals {
  totalCount: number;
  subtotal: number;
  wholesaleSavings: number;
  hasUnpricedItems: boolean;
}

interface CartContextValue {
  items: CartItem[];
  totalCount: number;
  addItem: (input: AddToCartInput) => void;
  updateQuantity: (key: string, nextQuantity: number) => void;
  removeItem: (key: string) => void;
  clearCart: () => void;
  favorites: FavoriteItem[];
  favoritesCount: number;
  isFavorite: (kind: "product" | "service", itemId: string) => boolean;
  toggleFavorite: (input: FavoriteInput) => boolean;
  clearFavorites: () => void;
  drawerOpen: boolean;
  drawerTab: CartDrawerTab;
  openDrawer: (tab?: CartDrawerTab) => void;
  closeDrawer: () => void;
  setDrawerTab: (tab: CartDrawerTab) => void;
  lastAddedNotice: AddedNotice | null;
  dismissAddedNotice: () => void;
  getLinePricing: (
    item: CartItem,
    discountPercent?: number
  ) => {
    lineBase: number;
    lineFinal: number;
    wholesaleApplied: boolean;
  };
  getTotals: (discountPercent?: number) => CartTotals;
}

const CART_STORAGE_KEY = "pochta_cart_v1";
const CART_EVENT = "pochta-cart-change";
const FAVORITES_STORAGE_KEY = "pochta_favorites_v1";
const FAVORITES_EVENT = "pochta-favorites-change";
export const CUSTOMER_AUTH_EVENT = "pochta-customer-auth-change";
const EMPTY_ARRAY_SNAPSHOT = "[]";

function subscribeCart(callback: () => void): () => void {
  window.addEventListener(CART_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(CART_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function subscribeFavorites(callback: () => void): () => void {
  window.addEventListener(FAVORITES_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(FAVORITES_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function getClientStorageSnapshot(key: string): string {
  try {
    return window.localStorage.getItem(key) || EMPTY_ARRAY_SNAPSHOT;
  } catch {
    return EMPTY_ARRAY_SNAPSHOT;
  }
}

function getClientCartSnapshot(): string {
  return getClientStorageSnapshot(CART_STORAGE_KEY);
}

function getClientFavoritesSnapshot(): string {
  return getClientStorageSnapshot(FAVORITES_STORAGE_KEY);
}

function getServerSnapshot(): string {
  return EMPTY_ARRAY_SNAPSHOT;
}

function sanitizeInternalHref(
  rawHref: unknown,
  kind: "product" | "service",
  itemId: string
): string {
  if (
    typeof rawHref === "string" &&
    rawHref.startsWith("/") &&
    !rawHref.startsWith("//") &&
    !rawHref.startsWith("/\\")
  ) {
    return rawHref;
  }
  return kind === "product" ? `/product/${itemId}` : `/services/${itemId}`;
}

function normalizeMaxQty(raw: unknown): number | undefined {
  if (typeof raw === "number" && Number.isFinite(raw) && raw >= 1) {
    return Math.min(500, Math.round(raw));
  }
  return undefined;
}

function parseCartItems(raw: string): CartItem[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (entry): entry is CartItem =>
          typeof entry === "object" &&
          entry !== null &&
          typeof (entry as CartItem).key === "string" &&
          typeof (entry as CartItem).itemId === "string"
      )
      .map((entry) => {
        const maxQty = normalizeMaxQty(entry.maxQty);
        const cap = maxQty ?? 500;
        return {
          ...entry,
          quantity: Math.max(
            1,
            Math.min(cap, Math.round(Number(entry.quantity) || 1))
          ),
          ...(maxQty !== undefined ? { maxQty } : {}),
          unitPrice: Math.max(0, Math.round(Number(entry.unitPrice) || 0)),
          designerAssist: resolveDesignerAssistMode(entry.designerAssist),
          customPhotoDataUrl: isSafeImageDataUrl(entry.customPhotoDataUrl)
            ? entry.customPhotoDataUrl
            : undefined,
          href: sanitizeInternalHref(
            entry.href,
            entry.kind === "service" ? "service" : "product",
            entry.itemId
          ),
        };
      });
  } catch {
    return [];
  }
}

function parseFavoriteItems(raw: string): FavoriteItem[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (entry): entry is FavoriteItem =>
          typeof entry === "object" &&
          entry !== null &&
          typeof (entry as FavoriteItem).key === "string" &&
          typeof (entry as FavoriteItem).itemId === "string" &&
          typeof (entry as FavoriteItem).title === "string"
      )
      .map((entry) => ({
        ...entry,
        href: sanitizeInternalHref(
          entry.href,
          entry.kind === "service" ? "service" : "product",
          entry.itemId
        ),
      }));
  } catch {
    return [];
  }
}

function persistCart(items: CartItem[]): void {
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new Event(CART_EVENT));
  } catch {
    try {
      const compact = items.map((entry) => ({
        ...entry,
        customPhotoDataUrl: undefined,
      }));
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(compact));
      window.dispatchEvent(new Event(CART_EVENT));
    } catch {
      // Ignore storage quota / private mode errors cleanly
    }
  }
}

function persistFavorites(favorites: FavoriteItem[]): void {
  try {
    window.localStorage.setItem(
      FAVORITES_STORAGE_KEY,
      JSON.stringify(favorites)
    );
    window.dispatchEvent(new Event(FAVORITES_EVENT));
  } catch {
    // Ignore storage quota / private mode errors cleanly
  }
}

export function buildCartItemKey(input: {
  kind: "product" | "service";
  itemId: string;
  variantMode?: "order" | "stock";
  variantId?: string;
  variantLabel: string;
  designerAssist?: DesignerAssistMode;
  customText?: string;
  customPhotoName?: string;
  customPhotoDataUrl?: string;
  originalPhotoId?: string;
}): string {
  const note = (input.customText ?? "").trim().toLowerCase().slice(0, 60);
  const variant =
    input.variantId ?? input.variantMode ?? input.variantLabel.trim().toLowerCase();
  const assist = resolveDesignerAssistMode(input.designerAssist);
  const photoSig = input.originalPhotoId
    ? input.originalPhotoId
    : input.customPhotoDataUrl
      ? `${input.customPhotoName ?? "img"}:${input.customPhotoDataUrl.length}:${input.customPhotoDataUrl.slice(-12)}`
      : "";
  return `${input.kind}:${input.itemId}:${variant}:${assist}:${note}:${photoSig}`;
}

export function buildFavoriteKey(
  kind: "product" | "service",
  itemId: string
): string {
  return `${kind}:${itemId}`;
}

export function calculateCartLinePricing(
  item: CartItem,
  discountPercent = 20
): {
  lineBase: number;
  lineFinal: number;
  wholesaleApplied: boolean;
} {
  const lineRawBase = Math.max(0, Math.round(item.unitPrice * item.quantity));
  const wholesaleApplied =
    item.kind === "service" &&
    Boolean(item.wholesaleEligible) &&
    item.quantity >= 10;
  const discountedBase = wholesaleApplied
    ? Math.max(0, Math.round(lineRawBase * ((100 - discountPercent) / 100)))
    : lineRawBase;
  const assistFee =
    item.kind === "service"
      ? computeDesignerAssistFee(item.designerAssist, discountedBase)
      : 0;

  return {
    lineBase: lineRawBase + assistFee,
    lineFinal: discountedBase + assistFee,
    wholesaleApplied,
  };
}

const CartContext = createContext<CartContextValue | null>(null);

/**
 * Provides persistent localStorage-backed shopping cart, favorites/wishlist state,
 * and shared slide-over CartDrawer state across all Next.js App Router pages.
 */
export function CartProvider({ children }: { children: React.ReactNode }) {
  const snapshot = useSyncExternalStore(
    subscribeCart,
    getClientCartSnapshot,
    getServerSnapshot
  );
  const favoritesSnapshot = useSyncExternalStore(
    subscribeFavorites,
    getClientFavoritesSnapshot,
    getServerSnapshot
  );

  const items = useMemo(() => parseCartItems(snapshot), [snapshot]);
  const favorites = useMemo(
    () => parseFavoriteItems(favoritesSnapshot),
    [favoritesSnapshot]
  );

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<CartDrawerTab>("cart");
  const [lastAddedNotice, setLastAddedNotice] = useState<AddedNotice | null>(
    null
  );
  const cloudSyncEnabledRef = useRef(false);
  const cloudHydratedRef = useRef(false);

  // 1. Hydrate & merge cloud cart/favorites if customer is signed in (guest returns 200 { authenticated: false })
  useEffect(() => {
    let cancelled = false;

    const hydrateFromCloud = () => {
      if (IS_STATIC_EXPORT) {
        cloudSyncEnabledRef.current = false;
        cloudHydratedRef.current = true;
        return;
      }
      fetch("/api/customer/cart", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then(
          (
            payload: {
              authenticated?: boolean;
              items?: unknown[];
              favorites?: unknown[];
            } | null
          ) => {
            if (cancelled) return;
            if (!payload || !payload.authenticated) {
              cloudSyncEnabledRef.current = false;
              cloudHydratedRef.current = true;
              return;
            }
            cloudSyncEnabledRef.current = true;

            const cloudItems = parseCartItems(
              JSON.stringify(payload.items ?? [])
            );
            const localItems = parseCartItems(getClientCartSnapshot());
            const mergedMap = new Map<string, CartItem>();
            for (const it of cloudItems) mergedMap.set(it.key, it);
            for (const it of localItems) mergedMap.set(it.key, it);
            const mergedItems = Array.from(mergedMap.values());
            if (mergedItems.length !== localItems.length) {
              persistCart(mergedItems);
            }

            const cloudFavs = parseFavoriteItems(
              JSON.stringify(payload.favorites ?? [])
            );
            const localFavs = parseFavoriteItems(getClientFavoritesSnapshot());
            const favMap = new Map<string, FavoriteItem>();
            for (const f of cloudFavs) favMap.set(f.key, f);
            for (const f of localFavs) favMap.set(f.key, f);
            const mergedFavs = Array.from(favMap.values());
            if (mergedFavs.length !== localFavs.length) {
              persistFavorites(mergedFavs);
            }
            cloudHydratedRef.current = true;
          }
        )
        .catch(() => {
          if (!cancelled) {
            cloudHydratedRef.current = true;
          }
        });
    };

    const handleAuthChange = (event: Event) => {
      const custom = event as CustomEvent<{ authenticated?: boolean }>;
      if (custom.detail?.authenticated === false) {
        cloudSyncEnabledRef.current = false;
        return;
      }
      hydrateFromCloud();
    };

    hydrateFromCloud();
    window.addEventListener(CUSTOMER_AUTH_EVENT, handleAuthChange);
    return () => {
      cancelled = true;
      window.removeEventListener(CUSTOMER_AUTH_EVENT, handleAuthChange);
    };
  }, []);

  // 2. Debounced sync of cart & favorites back to SQLite for signed-in customer
  useEffect(() => {
    if (IS_STATIC_EXPORT || !cloudSyncEnabledRef.current || !cloudHydratedRef.current) return;
    const timer = window.setTimeout(() => {
      void fetch("/api/customer/cart", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items, favorites }),
      }).catch(() => undefined);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [items, favorites]);

  const totalCount = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items]
  );
  const favoritesCount = favorites.length;

  useEffect(() => {
    if (!lastAddedNotice) return;
    const timer = window.setTimeout(() => {
      setLastAddedNotice(null);
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [lastAddedNotice]);

  const addItem = useCallback((input: AddToCartInput) => {
    const requestedQty = Math.max(
      1,
      Math.min(500, Math.round(input.quantity ?? 1))
    );
    const key = buildCartItemKey(input);
    const current = parseCartItems(getClientCartSnapshot());
    const existingIndex = current.findIndex((item) => item.key === key);
    const sameSkuLines = current.filter(
      (item) => item.kind === input.kind && item.itemId === input.itemId
    );
    const knownCap =
      normalizeMaxQty(input.maxQty) ??
      sameSkuLines.find((item) => item.maxQty !== undefined)?.maxQty;
    const currentSkuTotal = sameSkuLines.reduce(
      (sum, item) => sum + item.quantity,
      0
    );
    const remainingAllowance =
      knownCap !== undefined ? Math.max(0, knownCap - currentSkuTotal) : 500;
    if (remainingAllowance <= 0) {
      if (knownCap !== undefined) {
        persistCart(
          current.map((item) =>
            item.kind === input.kind && item.itemId === input.itemId
              ? { ...item, maxQty: knownCap }
              : item
          )
        );
      }
      return;
    }

    const qtyToAdd = Math.min(requestedQty, remainingAllowance);

    let nextItems: CartItem[];
    if (existingIndex >= 0) {
      nextItems = current.map((item, idx) =>
        idx === existingIndex
          ? {
              ...item,
              ...(knownCap !== undefined ? { maxQty: knownCap } : {}),
              quantity: Math.min(knownCap ?? 500, item.quantity + qtyToAdd),
            }
          : item.kind === input.kind &&
              item.itemId === input.itemId &&
              knownCap !== undefined
            ? { ...item, maxQty: knownCap }
            : item
      );
    } else {
      nextItems = [
        ...current.map((item) =>
          item.kind === input.kind &&
          item.itemId === input.itemId &&
          knownCap !== undefined
            ? { ...item, maxQty: knownCap }
            : item
        ),
        {
          key,
          kind: input.kind,
          itemId: input.itemId,
          title: input.title,
          shortLabel: input.shortLabel,
          imageUrl: input.imageUrl,
          priceDisplay: input.priceDisplay,
          unitPrice: Math.max(0, Math.round(input.unitPrice)),
          priceIsEstimate: input.priceIsEstimate,
          variantMode: input.variantMode,
          variantId: input.variantId,
          variantLabel: input.variantLabel,
          quantity: qtyToAdd,
          ...(knownCap !== undefined ? { maxQty: knownCap } : {}),
          wholesaleEligible: input.wholesaleEligible,
          designerAssist: resolveDesignerAssistMode(input.designerAssist),
          customText: input.customText?.trim() || undefined,
          customPhotoName: input.customPhotoName?.trim() || undefined,
          customPhotoDataUrl: isSafeImageDataUrl(input.customPhotoDataUrl)
            ? input.customPhotoDataUrl
            : undefined,
          originalPhotoId: input.originalPhotoId,
          href: sanitizeInternalHref(input.href, input.kind, input.itemId),
        },
      ];
    }

    persistCart(nextItems);
    trackStoreEvent({
      eventType: "add_to_cart",
      itemKind: input.kind,
      itemId: input.itemId,
      itemTitle: input.shortLabel,
      valueRub: Math.max(0, Math.round(input.unitPrice * qtyToAdd)),
    });
    setLastAddedNotice({
      id: Date.now(),
      kind: input.kind,
      itemId: input.itemId,
      shortLabel: input.shortLabel,
      unitPrice: Math.max(0, Math.round(input.unitPrice)),
      imageUrl: input.imageUrl,
    });
  }, []);

  const updateQuantity = useCallback((key: string, nextQuantity: number) => {
    const current = parseCartItems(getClientCartSnapshot());
    if (nextQuantity <= 0) {
      persistCart(current.filter((item) => item.key !== key));
      return;
    }

    const target = current.find((item) => item.key === key);
    if (!target) return;

    const otherSameSkuQty =
      target.maxQty !== undefined
        ? current
            .filter(
              (item) =>
                item.key !== key &&
                item.kind === target.kind &&
                item.itemId === target.itemId
            )
            .reduce((sum, item) => sum + item.quantity, 0)
        : 0;
    const lineCap =
      target.maxQty !== undefined
        ? Math.max(1, target.maxQty - otherSameSkuQty)
        : 500;
    const clamped = Math.max(1, Math.min(lineCap, Math.round(nextQuantity)));
    persistCart(
      current.map((item) =>
        item.key === key ? { ...item, quantity: clamped } : item
      )
    );
  }, []);

  const removeItem = useCallback((key: string) => {
    const current = parseCartItems(getClientCartSnapshot());
    persistCart(current.filter((item) => item.key !== key));
  }, []);

  const clearCart = useCallback(() => {
    persistCart([]);
  }, []);

  const favoriteKeys = useMemo(
    () => new Set(favorites.map((item) => item.key)),
    [favorites]
  );

  const isFavorite = useCallback(
    (kind: "product" | "service", itemId: string) =>
      favoriteKeys.has(buildFavoriteKey(kind, itemId)),
    [favoriteKeys]
  );

  const toggleFavorite = useCallback((input: FavoriteInput): boolean => {
    const key = buildFavoriteKey(input.kind, input.itemId);
    const current = parseFavoriteItems(getClientFavoritesSnapshot());
    const exists = current.some((entry) => entry.key === key);

    if (exists) {
      persistFavorites(current.filter((entry) => entry.key !== key));
      return false;
    }

    persistFavorites([{ ...input, key }, ...current]);
    return true;
  }, []);

  const clearFavorites = useCallback(() => {
    persistFavorites([]);
  }, []);

  const openDrawer = useCallback((tab: CartDrawerTab = "cart") => {
    setDrawerTab(tab);
    setDrawerOpen(true);
    setLastAddedNotice(null);
  }, []);

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
  }, []);

  const dismissAddedNotice = useCallback(() => {
    setLastAddedNotice(null);
  }, []);

  const getLinePricing = useCallback(
    (item: CartItem, discountPercent = 20) =>
      calculateCartLinePricing(item, discountPercent),
    []
  );

  const getTotals = useCallback(
    (discountPercent = 20): CartTotals => {
      let baseSum = 0;
      let finalSum = 0;
      let count = 0;
      let hasUnpricedItems = false;

      for (const item of items) {
        count += item.quantity;
        if (item.unitPrice <= 0) {
          hasUnpricedItems = true;
        }
        const { lineBase, lineFinal } = calculateCartLinePricing(
          item,
          discountPercent
        );
        baseSum += lineBase;
        finalSum += lineFinal;
      }

      return {
        totalCount: count,
        subtotal: finalSum,
        wholesaleSavings: Math.max(0, baseSum - finalSum),
        hasUnpricedItems,
      };
    },
    [items]
  );

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      totalCount,
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
      favorites,
      favoritesCount,
      isFavorite,
      toggleFavorite,
      clearFavorites,
      drawerOpen,
      drawerTab,
      openDrawer,
      closeDrawer,
      setDrawerTab,
      lastAddedNotice,
      dismissAddedNotice,
      getLinePricing,
      getTotals,
    }),
    [
      items,
      totalCount,
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
      favorites,
      favoritesCount,
      isFavorite,
      toggleFavorite,
      clearFavorites,
      drawerOpen,
      drawerTab,
      openDrawer,
      closeDrawer,
      lastAddedNotice,
      dismissAddedNotice,
      getLinePricing,
      getTotals,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

const NOOP_CART: CartContextValue = {
  items: [],
  totalCount: 0,
  addItem: () => {},
  updateQuantity: () => {},
  removeItem: () => {},
  clearCart: () => {},
  favorites: [],
  favoritesCount: 0,
  isFavorite: () => false,
  toggleFavorite: () => false,
  clearFavorites: () => {},
  drawerOpen: false,
  drawerTab: "cart",
  openDrawer: () => {},
  closeDrawer: () => {},
  setDrawerTab: () => {},
  lastAddedNotice: null,
  dismissAddedNotice: () => {},
  getLinePricing: (item, discount = 20) =>
    calculateCartLinePricing(item, discount),
  getTotals: () => ({
    totalCount: 0,
    subtotal: 0,
    wholesaleSavings: 0,
    hasUnpricedItems: false,
  }),
};

export function useCart(): CartContextValue {
  return useContext(CartContext) ?? NOOP_CART;
}
