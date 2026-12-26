"use client";

export interface RecentOrderRecord {
  id: string;
  createdAt: string;
  estimatedTotal: number;
  serviceTitle: string;
  phoneLast4: string;
}

const RECENT_ORDERS_KEY = "pochta_recent_orders_v1";
const RECENT_ORDERS_EVENT = "pochta-recent-orders-change";
const EMPTY_SNAPSHOT = "[]";

export function subscribeRecentOrders(callback: () => void): () => void {
  window.addEventListener(RECENT_ORDERS_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(RECENT_ORDERS_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export function getClientRecentOrdersSnapshot(): string {
  try {
    return window.localStorage.getItem(RECENT_ORDERS_KEY) || EMPTY_SNAPSHOT;
  } catch {
    return EMPTY_SNAPSHOT;
  }
}

export function getServerRecentOrdersSnapshot(): string {
  return EMPTY_SNAPSHOT;
}

export function parseRecentOrders(raw: string): RecentOrderRecord[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];

    return parsed.filter(
      (entry): entry is RecentOrderRecord =>
        typeof entry === "object" &&
        entry !== null &&
        typeof (entry as RecentOrderRecord).id === "string" &&
        typeof (entry as RecentOrderRecord).phoneLast4 === "string" &&
        /^\d{4}$/.test((entry as RecentOrderRecord).phoneLast4)
    );
  } catch {
    return [];
  }
}

/**
 * Persists a minimal, device-local summary of a recently submitted order
 * so the buyer can jump directly to live production status tracking.
 */
export function saveRecentOrder(record: RecentOrderRecord): void {
  try {
    const cleanLast4 = record.phoneLast4.replace(/\D/g, "").slice(-4);
    if (!record.id || cleanLast4.length !== 4) return;

    const existing = readRecentOrders().filter((entry) => entry.id !== record.id);
    const next: RecentOrderRecord[] = [
      { ...record, phoneLast4: cleanLast4 },
      ...existing,
    ].slice(0, 5);

    window.localStorage.setItem(RECENT_ORDERS_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(RECENT_ORDERS_EVENT));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function readRecentOrders(): RecentOrderRecord[] {
  return parseRecentOrders(getClientRecentOrdersSnapshot());
}
