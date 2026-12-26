/**
 * Static-export flags and subpath helper for dual-mode hosting:
 * full Node.js + SQLite WAL server (default) vs GitHub Pages static showcase (/pochta/).
 */
export const IS_STATIC_EXPORT =
  process.env.NEXT_PUBLIC_STATIC_EXPORT === "1";

export const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(
  /\/$/,
  ""
);

/**
 * Prepends NEXT_PUBLIC_BASE_PATH to root-relative asset URLs (e.g. `/images/a.jpg` -> `/pochta/images/a.jpg`).
 * Leaves external URLs, data/blob URIs, and already-prefixed paths untouched.
 */
export function withBasePath(src: string): string {
  if (!src) return src;
  if (!BASE_PATH) return src;
  if (!src.startsWith("/") || src.startsWith("//")) return src;
  if (src === BASE_PATH || src.startsWith(`${BASE_PATH}/`)) return src;
  return `${BASE_PATH}${src}`;
}

/**
 * Generates a deterministic-format client order preview ID for static GitHub Pages showcase mode.
 */
export function generateStaticOrderId(): string {
  const short = crypto.randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase();
  return `ORD-GH-${short}`;
}
