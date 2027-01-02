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

function isSafeRelativeOrHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== "string" || !raw) return false;
  if (raw.startsWith("/") && !raw.startsWith("//") && !raw.startsWith("/\\")) {
    return true;
  }
  return raw.startsWith("https://");
}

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
    return parsed
      .filter((item): item is RecentlyViewedEntry => {
        if (typeof item !== "object" || item === null) return false;
        const candidate = item as Partial<RecentlyViewedEntry>;
        return (
          (candidate.kind === "product" || candidate.kind === "service") &&
          typeof candidate.id === "string" &&
          candidate.id.length > 0 &&
          typeof candidate.shortLabel === "string" &&
          typeof candidate.priceDisplay === "string" &&
          typeof candidate.href === "string" &&
          candidate.href.startsWith("/") &&
          !candidate.href.startsWith("//") &&
          !candidate.href.startsWith("/\\")
        );
      })
      .map((item) => ({
        ...item,
        title: typeof item.title === "string" ? item.title : item.shortLabel,
        imageUrl: isSafeRelativeOrHttpsUrl(item.imageUrl) ? item.imageUrl : "",
        viewedAt:
          typeof item.viewedAt === "number" && Number.isFinite(item.viewedAt)
            ? item.viewedAt
            : 0,
      }));
  } catch {
    return [];
  }
}

/**
 * Stores a visited product or service (PDP or Quick View) into localStorage history (up to 8 unique items).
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

/**
 * Clears the local recently viewed history cleanly.
 */
export function clearRecentlyViewed(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new Event(RECENT_VIEWS_EVENT));
  } catch {
    // Ignore private-browsing storage errors
  }
}
