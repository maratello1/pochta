"use client";

import { IS_STATIC_EXPORT } from "@/lib/asset-path";

export type AnalyticsEventType =
  | "view_item"
  | "add_to_cart"
  | "begin_checkout"
  | "search";

export interface TrackAnalyticsInput {
  eventType: AnalyticsEventType;
  itemKind?: "product" | "service";
  itemId?: string;
  itemTitle?: string;
  queryText?: string;
  resultsCount?: number;
  valueRub?: number;
}

/**
 * Fire-and-forget storefront telemetry helper logging anonymous funnel events
 * (product view, add-to-cart, checkout start, search query) to SQLite analytics.
 */
export function trackStoreEvent(input: TrackAnalyticsInput): void {
  if (typeof window === "undefined" || IS_STATIC_EXPORT) return;
  try {
    const rawCookieConsent = window.localStorage.getItem(
      "pochta_cookie_consent_v1"
    );
    if (rawCookieConsent) {
      const parsed = JSON.parse(rawCookieConsent) as { analytics?: unknown };
      if (parsed && parsed.analytics === false) {
        return;
      }
    }
    void fetch("/api/analytics/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Never block UX interactions on analytics telemetry
  }
}
