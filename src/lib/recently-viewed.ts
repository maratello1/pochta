"use client";

export interface RecentlyViewedEntry {
  kind: "product" | "service";
  id: string;
  title: string;
  shortLabel: string;
  priceDisplay: string;
  imageUrl: string;
  href: string;
  viewedAt: number;
}

const STORAGE_KEY = "pochta_recent_views_v1";
const RECENT_VIEWS_EVENT = "pochta-recent-views-change";
const MAX_ITEMS = 8;

export function subscribeRecentlyViewed(callback: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener(RECENT_VIEWS_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(RECENT_VIEWS_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export function getClientRecentViewsSnapshot(): string {
  if (typeof window === "undefined") return "[]";
  try {
    return window.localStorage.getItem(STORAGE_KEY) || "[]";
  } catch {
    return "[]";
  }
}

export function getServerRecentViewsSnapshot(): string {
  return "[]";
}

export function parseRecentlyViewed(raw: string): RecentlyViewedEntry[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RecentlyViewedEntry =>
        typeof item === "object" &&
        item !== null &&
        (item as RecentlyViewedEntry).kind !== undefined &&
        typeof (item as RecentlyViewedEntry).id === "string" &&
        typeof (item as RecentlyViewedEntry).href === "string" &&
        (item as RecentlyViewedEntry).href.startsWith("/") &&
        !(item as RecentlyViewedEntry).href.startsWith("//")
    );
  } catch {
    return [];
  }
}

/**
 * Stores a visited product or service PDP into localStorage history (up to 8 unique items).
 */
export function recordRecentlyViewed(
  entry: Omit<RecentlyViewedEntry, "viewedAt">
): void {
  if (typeof window === "undefined") return;
  try {
    const current = parseRecentlyViewed(getClientRecentViewsSnapshot());
    const filtered = current.filter(
      (item) => !(item.kind === entry.kind && item.id === entry.id)
    );
    const next: RecentlyViewedEntry[] = [
      { ...entry, viewedAt: Date.now() },
      ...filtered,
    ].slice(0, MAX_ITEMS);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(RECENT_VIEWS_EVENT));
  } catch {
    // Ignore private-browsing quota limits
  }
}
