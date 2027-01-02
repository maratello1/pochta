import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { DEFAULT_STOREFRONT_LAYOUT } from "@/data/initial-data";
import {
  getCustomerTokenVersionSync,
  getOrInitDbSessionSecretSync,
  getOwnerPasswordStateSync,
  getStaffTokenVersionSync,
  isTokenJtiRevokedSync,
  revokeTokenJtiSync,
  verifyActiveStaffSessionSync,
} from "@/lib/db";
import type {
  AdminActor,
  AdminRole,
  AuditEvent,
  CatalogVariant,
  CustomerReview,
  HomepageSectionConfig,
  HomepageSectionId,
  OrderLead,
  OrderLineItem,
  OrderStatus,
  OrderStatusHistoryEntry,
  PortfolioCategory,
  PortfolioItem,
  ProductCategory,
  ProductItem,
  PromoCode,
  ServiceCategory,
  ServiceItem,
  ShopSettings,
  SocialChannel,
  StoreDatabase,
  StorefrontLayoutConfig,
} from "@/types/cms";

export const ADMIN_COOKIE_NAME = "pochta_admin_session";
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;

export const CUSTOMER_COOKIE_NAME = "pochta_customer_session";
export const CUSTOMER_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

interface AdminSessionPayload {
  sub: "admin";
  role?: AdminRole;
  login?: string;
  name?: string;
  tv?: number;
  iat: number;
  exp: number;
  jti: string;
}

export interface CustomerSessionActor {
  phoneNormalized: string;
  phoneLast4: string;
  displayName: string;
}

interface CustomerSessionPayload {
  sub: "customer";
  phoneNormalized: string;
  phoneLast4: string;
  displayName: string;
  tv?: number;
  iat: number;
  exp: number;
  jti: string;
}

interface DerivedHkdfKeys {
  master: string;
  adminKey: Buffer;
  customerKey: Buffer;
}

interface SecurityGlobalState {
  hkdfKeys?: DerivedHkdfKeys;
  revokedJtis?: Set<string>;
  passwordSalt?: Buffer;
  rateLimits?: Map<string, number[]>;
}

const globalForSecurity = globalThis as unknown as {
  __pochtaSecurity?: SecurityGlobalState;
};

function getSecurityState(): SecurityGlobalState {
  if (!globalForSecurity.__pochtaSecurity) {
    globalForSecurity.__pochtaSecurity = {};
  }
  return globalForSecurity.__pochtaSecurity;
}

function getMasterSessionSecret(): string {
  const configured = process.env.ADMIN_SESSION_SECRET;
  if (configured && configured.trim().length >= 32) {
    return configured.trim();
  }
  return getOrInitDbSessionSecretSync();
}

function getSigningKeys(): { adminKey: Buffer; customerKey: Buffer } {
  const master = getMasterSessionSecret();
  const state = getSecurityState();
  if (!state.hkdfKeys || state.hkdfKeys.master !== master) {
    const adminKey = Buffer.from(
      crypto.hkdfSync(
        "sha256",
        master,
        "pochta-radosti-hkdf-salt-v2",
        "pochta-admin-session-v2",
        32
      )
    );
    const customerKey = Buffer.from(
      crypto.hkdfSync(
        "sha256",
        master,
        "pochta-radosti-hkdf-salt-v2",
        "pochta-customer-session-v2",
        32
      )
    );
    state.hkdfKeys = { master, adminKey, customerKey };
  }
  return state.hkdfKeys;
}

function getRevokedJtis(): Set<string> {
  const state = getSecurityState();
  if (!state.revokedJtis) {
    state.revokedJtis = new Set<string>();
  }
  return state.revokedJtis;
}

function getPasswordSalt(): Buffer {
  const state = getSecurityState();
  if (!state.passwordSalt) {
    state.passwordSalt = crypto.randomBytes(16);
  }
  return state.passwordSalt;
}

function signAdminPayload(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getSigningKeys().adminKey)
    .update(payloadB64)
    .digest("base64url");
}

function signCustomerPayload(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getSigningKeys().customerKey)
    .update(payloadB64)
    .digest("base64url");
}

/**
 * Normalizes a customer phone string to canonical digits (e.g. +7 (928) 000-11-22 -> 79280001122).
 */
export function normalizePhoneKey(raw: unknown): string {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.length === 11 && (digits.startsWith("7") || digits.startsWith("8"))) {
    return `7${digits.slice(1)}`;
  }
  if (digits.length === 10) {
    return `7${digits}`;
  }
  if (digits.length >= 7 && digits.length <= 15) {
    return digits;
  }
  return "";
}

/**
 * Formats a normalized phone key into a masked label (+7 (•••) •••-11-22) without exposing raw digits.
 */
export function maskPhoneDisplay(phoneNormalized: string): string {
  const clean = phoneNormalized.replace(/\D/g, "");
  const last4 = clean.slice(-4).padStart(4, "•");
  return `+7 (•••) •••-${last4.slice(0, 2)}-${last4.slice(2, 4)}`;
}

/**
 * Hashes a staff password or customer PIN with a random 16-byte salt using scrypt.
 */
export function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${derived.toString("hex")}`;
}

/**
 * Verifies a candidate password/PIN against a scrypt$salt$hash digest using timingSafeEqual.
 */
export function verifyPasswordScrypt(
  candidate: unknown,
  storedHash: string
): boolean {
  if (typeof candidate !== "string") return false;
  if (candidate.length === 0 || candidate.length > 256) return false;
  if (typeof storedHash !== "string") return false;

  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;

  try {
    const salt = Buffer.from(parts[1], "hex");
    const expected = Buffer.from(parts[2], "hex");
    if (salt.length !== 16 || expected.length !== 64) return false;

    const derived = crypto.scryptSync(candidate, salt, 64);
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function safeSigMatches(providedSig: string, expectedSig: string): boolean {
  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (providedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

/**
 * Issues an HMAC-SHA256 signed admin/staff session token valid for 8 hours,
 * bound to a domain-separated HKDF admin key and live SQLite token_version.
 */
export function createAdminSessionToken(
  actor?: Partial<AdminActor> & { tokenVersion?: number }
): string {
  const now = Date.now();
  const role: AdminRole =
    actor?.role === "master" || actor?.role === "cashier" ? actor.role : "owner";
  const login =
    typeof actor?.login === "string" && actor.login.trim().length > 0
      ? actor.login.trim().slice(0, 40)
      : "owner";
  const name =
    typeof actor?.name === "string" && actor.name.trim().length > 0
      ? actor.name.trim().slice(0, 80)
      : "Владелец студии";

  const tv =
    typeof actor?.tokenVersion === "number" &&
    Number.isFinite(actor.tokenVersion) &&
    actor.tokenVersion >= 1
      ? Math.floor(actor.tokenVersion)
      : login === "owner"
      ? getOwnerPasswordStateSync().tokenVersion
      : getStaffTokenVersionSync(login);

  const payload: AdminSessionPayload = {
    sub: "admin",
    role,
    login,
    name,
    tv,
    iat: now,
    exp: now + SESSION_TTL_MS,
    jti: crypto.randomUUID(),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sigB64 = signAdminPayload(payloadB64);
  return `${payloadB64}.${sigB64}`;
}

/**
 * Verifies an admin session token against the HKDF admin key, SQLite revoked_tokens,
 * and live staff/owner token_version so deactivations or password changes take effect immediately.
 */
export function getAdminSessionActor(token?: string | null): AdminActor | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [payloadB64, providedSig] = parts;
  if (!payloadB64 || !providedSig) return null;

  if (!safeSigMatches(providedSig, signAdminPayload(payloadB64))) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as Partial<AdminSessionPayload>;

    if (decoded.sub !== "admin") return null;
    if (typeof decoded.jti !== "string" || decoded.jti.length === 0) {
      return null;
    }
    if (typeof decoded.exp !== "number" || !Number.isFinite(decoded.exp)) {
      return null;
    }
    if (decoded.exp <= Date.now()) {
      return null;
    }
    if (getRevokedJtis().has(decoded.jti) || isTokenJtiRevokedSync(decoded.jti)) {
      return null;
    }

    const login =
      typeof decoded.login === "string" && decoded.login.trim().length > 0
        ? decoded.login.trim().slice(0, 40)
        : "owner";
    const tokenVersion =
      typeof decoded.tv === "number" && Number.isFinite(decoded.tv)
        ? Math.floor(decoded.tv)
        : 1;

    if (login !== "owner") {
      return verifyActiveStaffSessionSync(login, tokenVersion);
    }

    const ownerState = getOwnerPasswordStateSync();
    if (tokenVersion !== ownerState.tokenVersion) {
      return null;
    }

    const name =
      typeof decoded.name === "string" && decoded.name.trim().length > 0
        ? decoded.name.trim().slice(0, 80)
        : "Владелец студии";

    return { role: "owner", login: "owner", name };
  } catch {
    return null;
  }
}

/**
 * Verifies an admin session token's HMAC-SHA256 signature and expiration using timingSafeEqual.
 */
export function verifyAdminSessionToken(token?: string | null): boolean {
  return getAdminSessionActor(token) !== null;
}

/**
 * Revokes any signed admin or customer session token ID (jti) persistently in SQLite upon logout.
 */
export function revokeAdminSessionToken(token?: string | null): void {
  if (!token || typeof token !== "string") return;
  const parts = token.split(".");
  if (parts.length !== 2) return;

  const [payloadB64, providedSig] = parts;
  if (!payloadB64 || !providedSig) return;

  const validAdmin = safeSigMatches(providedSig, signAdminPayload(payloadB64));
  const validCustomer =
    !validAdmin && safeSigMatches(providedSig, signCustomerPayload(payloadB64));
  if (!validAdmin && !validCustomer) return;

  try {
    const decoded = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as Partial<{ jti: string; exp: number }>;
    if (typeof decoded.jti === "string" && decoded.jti.length > 0) {
      const revoked = getRevokedJtis();
      if (revoked.size >= 500) {
        const oldest = revoked.values().next().value;
        if (oldest) revoked.delete(oldest);
      }
      revoked.add(decoded.jti);
      const exp =
        typeof decoded.exp === "number" && Number.isFinite(decoded.exp)
          ? decoded.exp
          : Date.now() + SESSION_TTL_MS;
      revokeTokenJtiSync(decoded.jti, exp);
    }
  } catch {
    // Ignore malformed token payload
  }
}

export const revokeSessionToken = revokeAdminSessionToken;

/**
 * Extracts authenticated staff/admin actor from NextRequest cookies.
 */
export function getRequestAdminActor(request: NextRequest): AdminActor | null {
  const token = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
  return getAdminSessionActor(token);
}

/**
 * Checks whether an authenticated admin/staff actor has one of the allowed RBAC roles.
 */
export function hasAdminRole(
  actor: AdminActor | null,
  allowed: AdminRole[]
): boolean {
  return actor !== null && allowed.includes(actor.role);
}

/**
 * Checks whether the incoming NextRequest carries a valid signed admin cookie.
 */
export function isRequestAdminAuthenticated(request: NextRequest): boolean {
  return getRequestAdminActor(request) !== null;
}

/**
 * Redacts StoreDatabase collections according to least-privilege RBAC role.
 */
export function redactDbForActor(
  db: StoreDatabase,
  actor: AdminActor | null
): StoreDatabase {
  if (!actor) {
    return {
      ...db,
      orders: [],
      promos: [],
      auditLog: [],
    };
  }
  if (actor.role === "owner") {
    return db;
  }
  if (actor.role === "master") {
    return {
      ...db,
      promos: [],
      auditLog: [],
    };
  }
  // cashier: strip promos, auditLog, and 300 DPI originalPhotoId identifiers
  return {
    ...db,
    promos: [],
    auditLog: [],
    orders: db.orders.map((order) => {
      const sanitizedOrder: OrderLead = { ...order };
      delete sanitizedOrder.originalPhotoId;
      if (Array.isArray(order.items)) {
        sanitizedOrder.items = order.items.map((item) => {
          const copy: OrderLineItem = { ...item };
          delete copy.originalPhotoId;
          return copy;
        });
      }
      return sanitizedOrder;
    }),
  };
}

/**
 * Issues a 30-day signed HMAC-SHA256 customer cabinet session token using the dedicated customer HKDF key.
 */
export function createCustomerSessionToken(
  actor: CustomerSessionActor & { tokenVersion?: number }
): string {
  const now = Date.now();
  const tv =
    typeof actor.tokenVersion === "number" &&
    Number.isFinite(actor.tokenVersion) &&
    actor.tokenVersion >= 1
      ? Math.floor(actor.tokenVersion)
      : getCustomerTokenVersionSync(actor.phoneNormalized);
  const payload: CustomerSessionPayload = {
    sub: "customer",
    phoneNormalized: actor.phoneNormalized,
    phoneLast4: actor.phoneLast4,
    displayName: actor.displayName.slice(0, 60) || "Покупатель",
    tv,
    iat: now,
    exp: now + CUSTOMER_SESSION_TTL_MS,
    jti: crypto.randomUUID(),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sigB64 = signCustomerPayload(payloadB64);
  return `${payloadB64}.${sigB64}`;
}

/**
 * Verifies a customer cabinet session token and returns normalized phone identity.
 */
export function getCustomerSessionActor(
  token?: string | null
): CustomerSessionActor | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [payloadB64, providedSig] = parts;
  if (!payloadB64 || !providedSig) return null;

  if (!safeSigMatches(providedSig, signCustomerPayload(payloadB64))) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as Partial<CustomerSessionPayload>;

    if (decoded.sub !== "customer") return null;
    if (typeof decoded.jti !== "string" || decoded.jti.length === 0) {
      return null;
    }
    if (typeof decoded.exp !== "number" || !Number.isFinite(decoded.exp)) {
      return null;
    }
    if (decoded.exp <= Date.now()) {
      return null;
    }
    if (getRevokedJtis().has(decoded.jti) || isTokenJtiRevokedSync(decoded.jti)) {
      return null;
    }
    if (
      typeof decoded.phoneNormalized !== "string" ||
      decoded.phoneNormalized.length < 7 ||
      typeof decoded.phoneLast4 !== "string" ||
      !/^\d{4}$/.test(decoded.phoneLast4)
    ) {
      return null;
    }

    const tokenVersion =
      typeof decoded.tv === "number" && Number.isFinite(decoded.tv)
        ? Math.floor(decoded.tv)
        : 1;
    if (tokenVersion !== getCustomerTokenVersionSync(decoded.phoneNormalized)) {
      return null;
    }

    return {
      phoneNormalized: decoded.phoneNormalized,
      phoneLast4: decoded.phoneLast4,
      displayName:
        typeof decoded.displayName === "string" &&
        decoded.displayName.trim().length > 0
          ? decoded.displayName.trim().slice(0, 60)
          : "Покупатель",
    };
  } catch {
    return null;
  }
}

/**
 * Extracts verified customer cabinet actor from NextRequest cookies.
 */
export function getRequestCustomerActor(
  request: NextRequest
): CustomerSessionActor | null {
  const token = request.cookies.get(CUSTOMER_COOKIE_NAME)?.value;
  return getCustomerSessionActor(token);
}

/**
 * Verifies the submitted password against SQLite owner_password_hash (if rotated via UI)
 * or ADMIN_PASSWORD env var using scrypt and timingSafeEqual.
 */
export function verifyAdminPassword(candidate: unknown): boolean {
  if (typeof candidate !== "string") return false;
  if (candidate.length === 0 || candidate.length > 256) return false;

  const ownerState = getOwnerPasswordStateSync();
  if (ownerState.passwordHash) {
    return verifyPasswordScrypt(candidate, ownerState.passwordHash);
  }

  const envPass = process.env.ADMIN_PASSWORD;
  const isStrictEnv = Boolean(
    process.env.RAILWAY_ENVIRONMENT ||
      process.env.VERCEL ||
      (process.env.NODE_ENV === "production" &&
        process.env.ALLOW_DEFAULT_ADMIN_PASSWORD !== "1")
  );

  if (!envPass || envPass.length === 0) {
    if (isStrictEnv) {
      return false;
    }
  }

  const configured = envPass && envPass.length > 0 ? envPass : "pochta2026";
  const salt = getPasswordSalt();
  const candidateHash = crypto.scryptSync(candidate, salt, 64);
  const expectedHash = crypto.scryptSync(configured, salt, 64);

  return crypto.timingSafeEqual(candidateHash, expectedHash);
}

/**
 * Determines whether the incoming request arrived over HTTPS without trusting
 * client-spoofable X-Forwarded-Proto unless behind a configured proxy.
 */
export function isSecureTransport(request: NextRequest): boolean {
  const trustProxy = Boolean(
    process.env.RAILWAY_ENVIRONMENT ||
      process.env.VERCEL ||
      process.env.TRUST_PROXY_XFF === "1"
  );
  if (trustProxy) {
    const forwardedProto = request.headers.get("x-forwarded-proto");
    if (forwardedProto) {
      const hops = forwardedProto
        .split(",")
        .map((h) => h.trim().toLowerCase())
        .filter((h) => h.length > 0);
      const rightmost = hops[hops.length - 1];
      if (rightmost === "https") return true;
      if (rightmost === "http" && process.env.ALLOW_INSECURE_COOKIES === "1") {
        return false;
      }
    }
  }
  if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_INSECURE_COOKIES !== "1"
  ) {
    return true;
  }
  return request.url.startsWith("https://");
}

/**
 * Validates same-origin request headers (Sec-Fetch-Site, Origin, Referer) to prevent CSRF,
 * including blocking header-stripped browser form submissions.
 */
export function verifySameOrigin(request: NextRequest): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
    return false;
  }

  const allowedHosts = new Set<string>();
  const hostHeader = request.headers.get("host");
  if (hostHeader) {
    allowedHosts.add(hostHeader.trim().toLowerCase());
  }
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (siteUrl) {
    try {
      allowedHosts.add(new URL(siteUrl).host.toLowerCase());
    } catch {
      // Ignore malformed env var
    }
  }
  const trustProxy = Boolean(
    process.env.RAILWAY_ENVIRONMENT ||
      process.env.VERCEL ||
      process.env.TRUST_PROXY_XFF === "1"
  );
  if (trustProxy) {
    const forwardedHost = request.headers.get("x-forwarded-host");
    if (forwardedHost) {
      const hops = forwardedHost
        .split(",")
        .map((h) => h.trim().toLowerCase())
        .filter((h) => h.length > 0);
      const rightmost = hops[hops.length - 1];
      if (rightmost) allowedHosts.add(rightmost);
    }
  }

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      return allowedHosts.has(originHost);
    } catch {
      return false;
    }
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      const refererHost = new URL(referer).host.toLowerCase();
      return allowedHosts.has(refererHost);
    } catch {
      return false;
    }
  }

  if (secFetchSite === "same-origin" || secFetchSite === "none") {
    return true;
  }

  // All three origin indicators are absent: block HTML <form> content types and browsers
  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  if (
    contentType.startsWith("application/x-www-form-urlencoded") ||
    contentType.startsWith("text/plain")
  ) {
    return false;
  }
  const userAgent = request.headers.get("user-agent") ?? "";
  if (userAgent.includes("Mozilla/")) {
    return false;
  }

  return true;
}

/**
 * Extracts client IP safely without trusting spoofable client headers:
 * - Only trusts CF-Connecting-IP when TRUST_CLOUDFLARE_HEADERS=1.
 * - Behind Railway/Vercel or TRUST_PROXY_XFF=1, reads the rightmost (proxy-appended) X-Forwarded-For hop.
 * - On direct local sockets, ignores client-supplied X-Forwarded-For / X-Real-IP headers.
 */
export function getClientIp(request: NextRequest): string {
  if (process.env.TRUST_CLOUDFLARE_HEADERS === "1") {
    const cfIp = request.headers.get("cf-connecting-ip")?.trim();
    if (cfIp) return cfIp.slice(0, 64);
  }

  const trustProxy = Boolean(
    process.env.RAILWAY_ENVIRONMENT ||
      process.env.VERCEL ||
      process.env.TRUST_PROXY_XFF === "1"
  );
  if (trustProxy) {
    const forwarded = request.headers.get("x-forwarded-for");
    if (forwarded && forwarded.trim()) {
      const hops = forwarded
        .split(",")
        .map((h) => h.trim())
        .filter((h) => h.length > 0);
      const rightmost = hops[hops.length - 1];
      if (rightmost) return rightmost.slice(0, 64);
    }
  }

  return "direct";
}

/**
 * Safely parses JSON request body while enforcing a hard UTF-8 byte ceiling (HTTP 413).
 */
export async function readJsonBodyWithLimit<T>(
  request: NextRequest,
  maxBytes: number
): Promise<
  | { ok: true; data: T }
  | { ok: false; status: 400 | 413; error: string }
> {
  const headerLen = request.headers.get("content-length");
  if (headerLen) {
    const parsedLen = Number.parseInt(headerLen, 10);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      return {
        ok: false,
        status: 413,
        error: "Размер запроса превышает допустимый лимит.",
      };
    }
  }

  let rawText: string;
  try {
    if (request.body) {
      const reader = request.body.getReader();
      const chunks: Uint8Array[] = [];
      let totalBytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > maxBytes) {
            await reader.cancel().catch(() => undefined);
            return {
              ok: false,
              status: 413,
              error: "Размер запроса превышает допустимый лимит.",
            };
          }
          chunks.push(value);
        }
      }
      rawText = Buffer.concat(chunks, totalBytes).toString("utf8");
    } else {
      rawText = await request.text();
    }
  } catch {
    return {
      ok: false,
      status: 400,
      error: "Не удалось прочитать тело запроса.",
    };
  }

  if (Buffer.byteLength(rawText, "utf8") > maxBytes) {
    return {
      ok: false,
      status: 413,
      error: "Размер запроса превышает допустимый лимит.",
    };
  }

  try {
    const data = JSON.parse(rawText) as T;
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      status: 400,
      error: "Ожидался валидный JSON.",
    };
  }
}

/**
 * Produces a privacy-preserving masked identifier for an IP address in audit logs.
 */
export function maskIpAddress(ip: string): string {
  const trimmed = ip.trim();
  if (!trimmed || trimmed === "unknown") return "ip:unknown";
  const digest = crypto
    .createHash("sha256")
    .update(`pochta-audit:${trimmed}`)
    .digest("hex")
    .slice(0, 10);
  return `ip:${digest}`;
}

/**
 * Prepends an administrative or security event to the persistent audit log (capped at 100).
 */
export function appendAuditEvent(
  current: AuditEvent[] | undefined,
  action: string,
  ip: string,
  detail: string
): AuditEvent[] {
  const safeCurrent = Array.isArray(current) ? current : [];
  const nextEvent: AuditEvent = {
    id: `aud-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
    at: new Date().toISOString(),
    action: sanitizeText(action, 40) || "event",
    ipMask: maskIpAddress(ip),
    detail: sanitizeText(detail, 140),
  };
  return [nextEvent, ...safeCurrent].slice(0, 100);
}

function getRateLimitMap(): Map<string, number[]> {
  const state = getSecurityState();
  if (!state.rateLimits) {
    state.rateLimits = new Map<string, number[]>();
  }
  return state.rateLimits;
}

/**
 * Evaluates sliding-window limit without recording a failure yet.
 */
export function isRateLimited(
  key: string,
  maxAttempts: number,
  windowMs: number
): { limited: boolean; retryAfterSec: number } {
  const map = getRateLimitMap();
  const now = Date.now();
  if (map.size > 1000) {
    for (const [entryKey, timestamps] of map.entries()) {
      const validTs = timestamps.filter((ts) => ts > now - windowMs);
      if (validTs.length === 0) {
        map.delete(entryKey);
      } else {
        map.set(entryKey, validTs);
      }
    }
  }
  const active = (map.get(key) ?? []).filter((ts) => ts > now - windowMs);
  map.set(key, active);

  if (active.length >= maxAttempts) {
    const oldest = active[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    return { limited: true, retryAfterSec };
  }

  return { limited: false, retryAfterSec: 0 };
}

/**
 * Records a rate-limit event and returns whether the quota has been exceeded.
 */
export function consumeRateLimit(
  key: string,
  maxAttempts: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const status = isRateLimited(key, maxAttempts, windowMs);
  if (status.limited) {
    return { allowed: false, retryAfterSec: status.retryAfterSec };
  }

  const map = getRateLimitMap();
  const now = Date.now();
  const active = (map.get(key) ?? []).filter((ts) => ts > now - windowMs);
  active.push(now);
  map.set(key, active);
  return { allowed: true, retryAfterSec: 0 };
}

/**
 * Clears recorded hits for a rate-limit bucket (e.g. after successful admin login).
 */
export function resetRateLimit(key: string): void {
  getRateLimitMap().delete(key);
}

/**
 * Removes script blocks, HTML tags, null bytes, and dangerous schemes from untrusted strings.
 */
export function sanitizeText(value: unknown, maxLength = 500): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/\0/g, "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, "")
    .trim()
    .slice(0, maxLength);
}

/**
 * Allowlists http:, https:, or single-slash relative URLs; rejects javascript:, data:, and vbscript:.
 */
export function sanitizeUrl(value: unknown, fallback = ""): string {
  if (typeof value !== "string") return fallback;
  const cleaned = value.replace(/[\u0000-\u001F\u007F]/g, "").trim();
  if (!cleaned) return "";

  if (
    cleaned.startsWith("/") &&
    !cleaned.startsWith("//") &&
    !cleaned.startsWith("/\\")
  ) {
    return cleaned.slice(0, 500);
  }

  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString().slice(0, 500);
    }
    return fallback;
  } catch {
    return fallback;
  }
}

/**
 * Sanitizes incoming CMS settings fields prior to persistence.
 */
const ALLOWED_HOMEPAGE_SECTION_IDS = new Set<HomepageSectionId>([
  "services",
  "gift_finder",
  "calculator",
  "portfolio",
  "catalog",
  "socials",
]);

const DEFAULT_SECTION_MAP = new Map<HomepageSectionId, HomepageSectionConfig>(
  DEFAULT_STOREFRONT_LAYOUT.sections.map((s) => [s.id, s])
);

/**
 * Sanitizes homepage layout configuration (Hero copy/CTA visibility, showcase IDs,
 * and ordered list of all 6 homepage sections) stripping HTML/scripts.
 */
export function sanitizeStorefrontLayout(
  raw: unknown,
  current?: StorefrontLayoutConfig
): StorefrontLayoutConfig {
  const base = current ?? DEFAULT_STOREFRONT_LAYOUT;
  const obj =
    typeof raw === "object" && raw !== null && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};

  const rawHero =
    typeof obj.hero === "object" && obj.hero !== null && !Array.isArray(obj.hero)
      ? (obj.hero as Record<string, unknown>)
      : {};

  const rawShowcase = Array.isArray(rawHero.showcaseServiceIds)
    ? rawHero.showcaseServiceIds
    : base.hero.showcaseServiceIds;

  const cleanShowcase: string[] = [];
  for (const id of rawShowcase) {
    const cleanId = sanitizeText(id, 64);
    if (
      /^[a-zA-Z0-9_-]{2,64}$/.test(cleanId) &&
      !cleanShowcase.includes(cleanId)
    ) {
      cleanShowcase.push(cleanId);
      if (cleanShowcase.length >= 4) break;
    }
  }

  const hero = {
    badgeTop:
      sanitizeText(rawHero.badgeTop, 60) ||
      base.hero.badgeTop ||
      DEFAULT_STOREFRONT_LAYOUT.hero.badgeTop,
    titleMain:
      sanitizeText(rawHero.titleMain, 120) ||
      base.hero.titleMain ||
      DEFAULT_STOREFRONT_LAYOUT.hero.titleMain,
    titleAccent:
      sanitizeText(rawHero.titleAccent, 60) ||
      base.hero.titleAccent ||
      DEFAULT_STOREFRONT_LAYOUT.hero.titleAccent,
    subtitle:
      sanitizeText(rawHero.subtitle, 320) ||
      base.hero.subtitle ||
      DEFAULT_STOREFRONT_LAYOUT.hero.subtitle,
    primaryCtaText:
      sanitizeText(rawHero.primaryCtaText, 60) ||
      base.hero.primaryCtaText ||
      DEFAULT_STOREFRONT_LAYOUT.hero.primaryCtaText,
    secondaryCtaVisible:
      typeof rawHero.secondaryCtaVisible === "boolean"
        ? rawHero.secondaryCtaVisible
        : base.hero.secondaryCtaVisible,
    expressCtaVisible:
      typeof rawHero.expressCtaVisible === "boolean"
        ? rawHero.expressCtaVisible
        : base.hero.expressCtaVisible,
    showcaseServiceIds:
      cleanShowcase.length > 0
        ? cleanShowcase
        : [...DEFAULT_STOREFRONT_LAYOUT.hero.showcaseServiceIds],
  };

  const submittedSections = Array.isArray(obj.sections)
    ? obj.sections
    : base.sections;
  const cleanSections: HomepageSectionConfig[] = [];
  const seen = new Set<HomepageSectionId>();

  for (const item of submittedSections) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      continue;
    }
    const rec = item as Record<string, unknown>;
    const id = sanitizeText(rec.id, 32) as HomepageSectionId;
    if (!ALLOWED_HOMEPAGE_SECTION_IDS.has(id) || seen.has(id)) {
      continue;
    }
    seen.add(id);
    const defSec = DEFAULT_SECTION_MAP.get(id)!;
    cleanSections.push({
      id,
      visible: typeof rec.visible === "boolean" ? rec.visible : defSec.visible,
      badgeText: sanitizeText(rec.badgeText, 80) || defSec.badgeText,
      title: sanitizeText(rec.title, 140) || defSec.title,
      subtitle: sanitizeText(rec.subtitle, 340) || defSec.subtitle,
    });
  }

  for (const defSec of DEFAULT_STOREFRONT_LAYOUT.sections) {
    if (!seen.has(defSec.id)) {
      cleanSections.push({ ...defSec });
    }
  }

  return { hero, sections: cleanSections };
}

export function sanitizeSettingsPatch(
  patch: Partial<ShopSettings>,
  current: ShopSettings
): ShopSettings {
  const nextDiscount =
    typeof patch.discountPercent === "number" &&
    Number.isFinite(patch.discountPercent)
      ? Math.max(0, Math.min(80, Math.round(patch.discountPercent)))
      : current.discountPercent;

  return {
    shopName: patch.shopName !== undefined ? sanitizeText(patch.shopName, 80) : current.shopName,
    tagline: patch.tagline !== undefined ? sanitizeText(patch.tagline, 180) : current.tagline,
    promoBannerText:
      patch.promoBannerText !== undefined
        ? sanitizeText(patch.promoBannerText, 240)
        : current.promoBannerText,
    promoActive:
      typeof patch.promoActive === "boolean" ? patch.promoActive : current.promoActive,
    discountPercent: nextDiscount,
    address: patch.address !== undefined ? sanitizeText(patch.address, 200) : current.address,
    floor: patch.floor !== undefined ? sanitizeText(patch.floor, 80) : current.floor,
    postalCode:
      patch.postalCode !== undefined ? sanitizeText(patch.postalCode, 16) : current.postalCode,
    landmark:
      patch.landmark !== undefined ? sanitizeText(patch.landmark, 160) : current.landmark,
    parkingText:
      patch.parkingText !== undefined ? sanitizeText(patch.parkingText, 160) : current.parkingText,
    hours: patch.hours !== undefined ? sanitizeText(patch.hours, 80) : current.hours,
    phoneDisplay:
      patch.phoneDisplay !== undefined
        ? sanitizeText(patch.phoneDisplay, 40)
        : current.phoneDisplay,
    phoneRaw:
      patch.phoneRaw !== undefined
        ? sanitizeText(patch.phoneRaw, 20).replace(/\D/g, "")
        : current.phoneRaw,
    whatsappUrl:
      patch.whatsappUrl !== undefined
        ? sanitizeUrl(patch.whatsappUrl, current.whatsappUrl)
        : current.whatsappUrl,
    telegramManagerHandle:
      patch.telegramManagerHandle !== undefined
        ? sanitizeText(patch.telegramManagerHandle, 64)
        : current.telegramManagerHandle,
    telegramManagerUrl:
      patch.telegramManagerUrl !== undefined
        ? sanitizeUrl(patch.telegramManagerUrl, current.telegramManagerUrl)
        : current.telegramManagerUrl,
    telegramMainUrl:
      patch.telegramMainUrl !== undefined
        ? sanitizeUrl(patch.telegramMainUrl, current.telegramMainUrl)
        : current.telegramMainUrl,
    telegramServicesUrl:
      patch.telegramServicesUrl !== undefined
        ? sanitizeUrl(patch.telegramServicesUrl, current.telegramServicesUrl)
        : current.telegramServicesUrl,
    email: patch.email !== undefined ? sanitizeText(patch.email, 120) : current.email,
    ozonNote:
      patch.ozonNote !== undefined ? sanitizeText(patch.ozonNote, 240) : current.ozonNote,
    legalForm:
      patch.legalForm !== undefined ? sanitizeText(patch.legalForm, 40) : current.legalForm,
    legalName:
      patch.legalName !== undefined ? sanitizeText(patch.legalName, 180) : current.legalName,
    inn: patch.inn !== undefined ? sanitizeText(patch.inn, 64) : current.inn,
    ogrn: patch.ogrn !== undefined ? sanitizeText(patch.ogrn, 64) : current.ogrn,
    legalAddress:
      patch.legalAddress !== undefined
        ? sanitizeText(patch.legalAddress, 240)
        : current.legalAddress,
    rknNoticeStatus:
      patch.rknNoticeStatus !== undefined
        ? sanitizeText(patch.rknNoticeStatus, 240)
        : current.rknNoticeStatus,
    kktInfo: patch.kktInfo !== undefined ? sanitizeText(patch.kktInfo, 240) : current.kktInfo,
    returnPolicySummary:
      patch.returnPolicySummary !== undefined
        ? sanitizeText(patch.returnPolicySummary, 600)
        : current.returnPolicySummary,
    promoAdErid:
      patch.promoAdErid !== undefined
        ? sanitizeText(patch.promoAdErid, 80)
        : current.promoAdErid,
    layout:
      patch.layout !== undefined
        ? sanitizeStorefrontLayout(patch.layout, current.layout)
        : sanitizeStorefrontLayout(current.layout),
  };
}

const SAFE_UPLOAD_ID_REGEX =
  /^(print|catalog|img)-[0-9]{10,16}-[a-f0-9]{6,16}\.(jpg|png|webp)$/;

export function sanitizeUploadId(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const cleaned = value.trim();
  if (
    !cleaned ||
    cleaned.includes("..") ||
    cleaned.includes("/") ||
    cleaned.includes("\\")
  ) {
    return undefined;
  }
  return SAFE_UPLOAD_ID_REGEX.test(cleaned) ? cleaned : undefined;
}

export function sanitizeVariantsList(
  variants: unknown
): CatalogVariant[] | undefined {
  if (!Array.isArray(variants) || variants.length === 0) return undefined;
  const cleaned = variants
    .slice(0, 16)
    .map((variant, idx): CatalogVariant | null => {
      if (typeof variant !== "object" || variant === null) return null;
      const candidate = variant as Partial<CatalogVariant>;
      const id = sanitizeText(candidate.id, 40) || `var-${idx + 1}`;
      const label = sanitizeText(candidate.label, 80);
      if (!label) return null;
      const price =
        typeof candidate.price === "number" && Number.isFinite(candidate.price)
          ? Math.max(0, Math.round(candidate.price))
          : 0;
      return {
        id,
        label,
        price,
        mode:
          candidate.mode === "stock" || candidate.mode === "order"
            ? candidate.mode
            : undefined,
      };
    })
    .filter((entry): entry is CatalogVariant => entry !== null);

  return cleaned.length > 0 ? cleaned : undefined;
}

export function sanitizePromosList(list: unknown): PromoCode[] {
  if (!Array.isArray(list)) return [];
  const seenCodes = new Set<string>();
  return list
    .slice(0, 50)
    .map((entry, idx): PromoCode | null => {
      if (typeof entry !== "object" || entry === null) return null;
      const candidate = entry as Partial<PromoCode>;
      const rawCode = sanitizeText(candidate.code, 24)
        .toUpperCase()
        .replace(/[^A-ZА-ЯЁ0-9_-]/g, "");
      if (rawCode.length < 3 || seenCodes.has(rawCode)) return null;
      seenCodes.add(rawCode);

      const discountType: "percent" | "fixed" =
        candidate.discountType === "fixed" ? "fixed" : "percent";
      const rawVal =
        typeof candidate.value === "number" && Number.isFinite(candidate.value)
          ? Math.round(candidate.value)
          : 5;
      const value =
        discountType === "percent"
          ? Math.max(1, Math.min(80, rawVal))
          : Math.max(1, Math.min(50_000, rawVal));
      const minOrderTotal =
        typeof candidate.minOrderTotal === "number" &&
        Number.isFinite(candidate.minOrderTotal)
          ? Math.max(0, Math.min(500_000, Math.round(candidate.minOrderTotal)))
          : 0;

      return {
        id: sanitizeText(candidate.id, 40) || `promo-${idx + 1}`,
        code: rawCode,
        label: sanitizeText(candidate.label, 120) || `Скидка по коду ${rawCode}`,
        discountType,
        value,
        minOrderTotal,
        active: Boolean(candidate.active),
      };
    })
    .filter((entry): entry is PromoCode => entry !== null);
}

const VALID_SERVICE_CATEGORIES = new Set<ServiceCategory>([
  "mugs",
  "textile",
  "frames_diplomas",
  "souvenirs_puzzles",
  "photo_print",
]);

const VALID_PORTFOLIO_CATEGORIES = new Set<PortfolioCategory>([
  "mugs",
  "textile",
  "frames_diplomas",
  "souvenirs",
  "store",
]);

const VALID_PRODUCT_CATEGORIES = new Set<ProductCategory>([
  "anime_kpop",
  "blindboxes_toys",
  "games_antistress",
  "packaging_sweets",
  "stationery",
]);

/**
 * Sanitizes CMS entity collections (services, portfolio, products, orders) against XSS and bad URLs.
 */
export function sanitizeServicesList(list: ServiceItem[]): ServiceItem[] {
  return list
    .filter((item): item is ServiceItem => typeof item === "object" && item !== null)
    .slice(0, 200)
    .map((item) => {
      const category: ServiceCategory = VALID_SERVICE_CATEGORIES.has(item.category)
        ? item.category
        : "souvenirs_puzzles";

      return {
        id: sanitizeText(item.id, 80),
        title: sanitizeText(item.title, 180),
        shortLabel: sanitizeText(item.shortLabel, 80),
        category,
        priceOrder:
          typeof item.priceOrder === "number" && Number.isFinite(item.priceOrder)
            ? Math.max(0, Math.round(item.priceOrder))
            : 0,
        priceStock:
          typeof item.priceStock === "number" && Number.isFinite(item.priceStock)
            ? Math.max(0, Math.round(item.priceStock))
            : null,
        priceDisplay: sanitizeText(item.priceDisplay, 120),
        turnaround: sanitizeText(item.turnaround, 80),
        description: sanitizeText(item.description, 500),
        specs: Array.isArray(item.specs)
          ? item.specs.slice(0, 12).map((spec) => ({
              label: sanitizeText(spec?.label, 80),
              value: sanitizeText(spec?.value, 120),
            }))
          : [],
        variants: sanitizeVariantsList(item.variants),
        badge: item.badge ? sanitizeText(item.badge, 60) : null,
        featured: Boolean(item.featured),
        active: item.active !== false,
        wholesaleEligible: Boolean(item.wholesaleEligible),
        mockupType: sanitizeText(item.mockupType, 40) || "mug",
        imageUrl: sanitizeUrl(item.imageUrl, ""),
      };
    });
}

export function sanitizePortfolioList(list: PortfolioItem[]): PortfolioItem[] {
  return list
    .filter((item): item is PortfolioItem => typeof item === "object" && item !== null)
    .slice(0, 200)
    .map((item) => {
      const category: PortfolioCategory = VALID_PORTFOLIO_CATEGORIES.has(item.category)
        ? item.category
        : "mugs";

      return {
        id: sanitizeText(item.id, 80),
        title: sanitizeText(item.title, 180),
        shortLabel: sanitizeText(item.shortLabel, 80),
        category,
        description: sanitizeText(item.description, 500),
        priceTag: sanitizeText(item.priceTag, 60),
        turnaroundTag: sanitizeText(item.turnaroundTag, 60),
        imageUrl: sanitizeUrl(item.imageUrl, ""),
        sourcePlatform: sanitizeText(item.sourcePlatform, 80),
        sourceUrl: sanitizeUrl(item.sourceUrl, ""),
        featured: Boolean(item.featured),
      };
    });
}

export function sanitizeProductsList(list: ProductItem[]): ProductItem[] {
  return list
    .filter((item): item is ProductItem => typeof item === "object" && item !== null)
    .slice(0, 200)
    .map((item) => {
      const category: ProductCategory = VALID_PRODUCT_CATEGORIES.has(item.category)
        ? item.category
        : "anime_kpop";

      const stockQty =
        typeof item.stockQty === "number" && Number.isFinite(item.stockQty)
          ? Math.max(0, Math.min(9999, Math.round(item.stockQty)))
          : item.stockQty === null
            ? null
            : undefined;
      const inStock = stockQty === 0 ? false : Boolean(item.inStock);

      return {
        id: sanitizeText(item.id, 80),
        title: sanitizeText(item.title, 180),
        shortLabel: sanitizeText(item.shortLabel, 80),
        category,
        priceDisplay: sanitizeText(item.priceDisplay, 80),
        inStock,
        ...(stockQty !== undefined ? { stockQty } : {}),
        description: sanitizeText(item.description, 500),
        variants: sanitizeVariantsList(item.variants),
        badge: item.badge ? sanitizeText(item.badge, 60) : null,
        imageUrl: sanitizeUrl(item.imageUrl, ""),
      };
    });
}

const SAFE_RASTER_DATA_URL_REGEX =
  /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

/**
 * Validates strictly a compressed JPEG/PNG/WebP data URI uploaded from the mockup editor.
 * Never permits SVG or active script schemes.
 */
export function sanitizeUploadedPhotoDataUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const cleaned = value.trim();
  if (cleaned.length === 0 || cleaned.length > 90_000) return undefined;
  return SAFE_RASTER_DATA_URL_REGEX.test(cleaned) ? cleaned : undefined;
}

export function sanitizeOrdersList(list: OrderLead[]): OrderLead[] {
  const validStatuses = new Set<OrderStatus>(["new", "printing", "ready", "done"]);
  const sanitizeStatusHistory = (
    history?: OrderStatusHistoryEntry[]
  ): OrderStatusHistoryEntry[] | undefined => {
    if (!Array.isArray(history) || history.length === 0) return undefined;
    const cleaned = history
      .filter(
        (entry): entry is OrderStatusHistoryEntry =>
          typeof entry === "object" &&
          entry !== null &&
          validStatuses.has(entry.status) &&
          typeof entry.at === "string"
      )
      .slice(0, 20)
      .map((entry) => ({
        status: entry.status,
        at: sanitizeText(entry.at, 64),
      }))
      .filter((entry) => entry.at.length > 0);
    return cleaned.length > 0 ? cleaned : undefined;
  };
  const sanitizeLineItems = (
    items?: OrderLineItem[]
  ): OrderLineItem[] | undefined => {
    if (!Array.isArray(items) || items.length === 0) return undefined;
    return items
      .filter((item): item is OrderLineItem => typeof item === "object" && item !== null)
      .slice(0, 50)
      .map((item) => {
        const qty =
          typeof item.quantity === "number" && Number.isFinite(item.quantity)
            ? Math.max(1, Math.min(500, Math.round(item.quantity)))
            : 1;
        const unitPrice =
          typeof item.unitPrice === "number" && Number.isFinite(item.unitPrice)
            ? Math.max(0, Math.round(item.unitPrice))
            : 0;
        const lineTotal =
          typeof item.lineTotal === "number" && Number.isFinite(item.lineTotal)
            ? Math.max(0, Math.round(item.lineTotal))
            : unitPrice * qty;

        return {
          kind: item.kind === "product" ? "product" : "service",
          itemId: sanitizeText(item.itemId, 80),
          title: sanitizeText(item.title, 180),
          variantMode:
            item.variantMode === "stock" || item.variantMode === "order"
              ? item.variantMode
              : undefined,
          variantId: item.variantId ? sanitizeText(item.variantId, 40) : undefined,
          variantLabel: sanitizeText(item.variantLabel, 80),
          quantity: qty,
          unitPrice,
          lineTotal,
          wholesaleApplied: Boolean(item.wholesaleApplied),
          customText: item.customText
            ? sanitizeText(item.customText, 240)
            : undefined,
          customPhotoName: item.customPhotoName
            ? sanitizeText(item.customPhotoName, 80)
            : undefined,
          customPhotoDataUrl: sanitizeUploadedPhotoDataUrl(item.customPhotoDataUrl),
          originalPhotoId: sanitizeUploadId(item.originalPhotoId),
        };
      });
  };

  return list
    .filter((order): order is OrderLead => typeof order === "object" && order !== null)
    .slice(0, 500)
    .map((order) => ({
      id: sanitizeText(order.id, 40),
      createdAt: sanitizeText(order.createdAt, 64),
      customerName: sanitizeText(order.customerName, 80),
      customerPhone: sanitizeText(order.customerPhone, 40),
      serviceId: sanitizeText(order.serviceId, 80),
      serviceTitle: sanitizeText(order.serviceTitle, 180),
      variantId: order.variantId ? sanitizeText(order.variantId, 40) : undefined,
      variantLabel: sanitizeText(order.variantLabel, 80),
      quantity:
        typeof order.quantity === "number" && Number.isFinite(order.quantity)
          ? Math.max(1, Math.min(500, Math.round(order.quantity)))
          : 1,
      customText: sanitizeText(order.customText, 240),
      deliveryMethod: sanitizeText(order.deliveryMethod, 120),
      estimatedTotal:
        typeof order.estimatedTotal === "number" &&
        Number.isFinite(order.estimatedTotal)
          ? Math.max(0, Math.round(order.estimatedTotal))
          : 0,
      promoCode: order.promoCode ? sanitizeText(order.promoCode, 24) : undefined,
      promoDiscount:
        typeof order.promoDiscount === "number" &&
        Number.isFinite(order.promoDiscount)
          ? Math.max(0, Math.round(order.promoDiscount))
          : undefined,
      bonusSpent:
        typeof order.bonusSpent === "number" && Number.isFinite(order.bonusSpent)
          ? Math.max(0, Math.round(order.bonusSpent))
          : undefined,
      bonusEarned:
        typeof order.bonusEarned === "number" && Number.isFinite(order.bonusEarned)
          ? Math.max(0, Math.round(order.bonusEarned))
          : undefined,
      status: validStatuses.has(order.status) ? order.status : "new",
      statusUpdatedAt: order.statusUpdatedAt
        ? sanitizeText(order.statusUpdatedAt, 64)
        : undefined,
      statusHistory: sanitizeStatusHistory(order.statusHistory),
      comment: order.comment ? sanitizeText(order.comment, 300) : undefined,
      customPhotoName: order.customPhotoName
        ? sanitizeText(order.customPhotoName, 80)
        : undefined,
      customPhotoDataUrl: sanitizeUploadedPhotoDataUrl(order.customPhotoDataUrl),
      originalPhotoId: sanitizeUploadId(order.originalPhotoId),
      items: sanitizeLineItems(order.items),
    }));
}

const SAFE_HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Sanitizes customer reviews managed via the admin panel.
 */
export function sanitizeReviewsList(list: unknown): CustomerReview[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter((item): item is CustomerReview => typeof item === "object" && item !== null)
    .slice(0, 50)
    .map((item, idx): CustomerReview | null => {
      const author = sanitizeText(item.author, 80);
      const text = sanitizeText(item.text, 500);
      if (!author || !text) return null;

      const rawRating =
        typeof item.rating === "number" && Number.isFinite(item.rating)
          ? Math.round(item.rating)
          : 5;

      return {
        id: sanitizeText(item.id, 40) || `rev-${idx + 1}`,
        author,
        badge: sanitizeText(item.badge, 80) || "Покупатель студии",
        date: sanitizeText(item.date, 40) || new Date().toLocaleDateString("ru-RU"),
        rating: Math.max(1, Math.min(5, rawRating)),
        source: sanitizeText(item.source, 60) || "Яндекс Карты",
        text,
        serviceTag: sanitizeText(item.serviceTag, 80) || "Фотопечать и подарки",
      };
    })
    .filter((entry): entry is CustomerReview => entry !== null);
}

/**
 * Sanitizes official social media channels managed via the admin panel.
 */
export function sanitizeSocialsList(list: unknown): SocialChannel[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter((item): item is SocialChannel => typeof item === "object" && item !== null)
    .slice(0, 12)
    .map((item, idx): SocialChannel | null => {
      const platform = sanitizeText(item.platform, 60);
      const title = sanitizeText(item.title, 100);
      if (!platform || !title) return null;

      const accentCandidate = sanitizeText(item.accentColor, 16);
      return {
        id: sanitizeText(item.id, 40) || `soc-${idx + 1}`,
        platform,
        title,
        shortLabel: sanitizeText(item.shortLabel, 60) || platform,
        handle: sanitizeText(item.handle, 80),
        url: sanitizeUrl(item.url, "https://t.me/pochtaradosti"),
        subscribers: sanitizeText(item.subscribers, 40),
        metricsText: sanitizeText(item.metricsText, 120),
        description: sanitizeText(item.description, 300),
        accentColor: SAFE_HEX_COLOR_REGEX.test(accentCandidate)
          ? accentCandidate
          : "#0F172A",
      };
    })
    .filter((entry): entry is SocialChannel => entry !== null);
}
