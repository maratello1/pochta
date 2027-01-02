import crypto from "node:crypto";
import fsSync, { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { INITIAL_STORE_DB } from "@/data/initial-data";
import {
  hashPasswordScrypt,
  normalizePhoneKey,
  verifyPasswordScrypt,
} from "@/lib/security";
import type {
  AdminActor,
  AdminRole,
  AuditEvent,
  CatalogVariant,
  CustomerCloudDraft,
  CustomerReview,
  ItemQuestion,
  ItemRatingStats,
  ItemReview,
  LoyaltyEntry,
  LoyaltySummary,
  OrderLead,
  OrderLineItem,
  OrderStatus,
  OrderStatusHistoryEntry,
  OutboxEventRow,
  PortfolioCategory,
  PortfolioItem,
  ProductCategory,
  ProductItem,
  PromoCode,
  ServiceCategory,
  ServiceItem,
  ServiceSpec,
  ShopSettings,
  SocialChannel,
  StaffMember,
  StockWaitlistEntry,
  StoreDatabase,
} from "@/types/cms";

export interface DatabaseDiagnostics {
  engine: "sqlite-wal";
  sqliteVersion: string;
  journalMode: string;
  schemaVersion: string;
  fileName: string;
  dbBytes: number;
  walBytes: number;
  migratedFromJson: string | null;
  migratedAt: string | null;
  counts: {
    services: number;
    products: number;
    portfolio: number;
    orders: number;
    promos: number;
    auditLog: number;
  };
}

const SEED_JSON_PATH = path.join(process.cwd(), "src", "data", "store-db.json");

function resolveSqlitePath(): string {
  const explicitPath = process.env.STORE_SQLITE_PATH?.trim();
  if (explicitPath) {
    return path.resolve(explicitPath);
  }

  const volumeDir = process.env.RAILWAY_VOLUME_MOUNT_PATH?.trim();
  if (volumeDir) {
    return path.join(path.resolve(volumeDir), "pochta.sqlite");
  }

  return path.join(process.cwd(), "src", "data", "pochta.sqlite");
}

function resolveLegacyJsonPath(): string {
  const explicitPath = process.env.STORE_DB_PATH?.trim();
  if (explicitPath) {
    return path.resolve(explicitPath);
  }

  const volumeDir = process.env.RAILWAY_VOLUME_MOUNT_PATH?.trim();
  if (volumeDir) {
    return path.join(path.resolve(volumeDir), "store-db.json");
  }

  return SEED_JSON_PATH;
}

function cloneInitialDb(): StoreDatabase {
  return JSON.parse(JSON.stringify(INITIAL_STORE_DB)) as StoreDatabase;
}

function normalizeStoreDb(parsed: Partial<StoreDatabase>): StoreDatabase {
  const fallback = cloneInitialDb();
  const fallbackServiceVariants = new Map(
    fallback.services.map((srv) => [srv.id, srv.variants])
  );
  const fallbackProductVariants = new Map(
    fallback.products.map((prod) => [prod.id, prod.variants])
  );
  const fallbackProductStockQty = new Map(
    fallback.products.map((prod) => [prod.id, prod.stockQty])
  );

  const services = Array.isArray(parsed.services)
    ? parsed.services.map((srv) =>
        srv.variants === undefined && fallbackServiceVariants.get(srv.id)
          ? { ...srv, variants: fallbackServiceVariants.get(srv.id) }
          : srv
      )
    : fallback.services;

  const products = Array.isArray(parsed.products)
    ? parsed.products.map((prod) => {
        const next: ProductItem =
          prod.variants === undefined && fallbackProductVariants.get(prod.id)
            ? { ...prod, variants: fallbackProductVariants.get(prod.id) }
            : { ...prod };
        if (
          next.stockQty === undefined &&
          fallbackProductStockQty.get(prod.id) !== undefined
        ) {
          next.stockQty = fallbackProductStockQty.get(prod.id);
        }
        return next;
      })
    : fallback.products;

  return {
    settings: {
      ...fallback.settings,
      ...(parsed.settings ?? {}),
    },
    services,
    portfolio: Array.isArray(parsed.portfolio) ? parsed.portfolio : fallback.portfolio,
    products,
    socials: Array.isArray(parsed.socials) ? parsed.socials : fallback.socials,
    reviews: Array.isArray(parsed.reviews) ? parsed.reviews : fallback.reviews,
    orders: Array.isArray(parsed.orders) ? parsed.orders : fallback.orders,
    promos: Array.isArray(parsed.promos)
      ? parsed.promos
      : (fallback.promos ?? []),
    auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : [],
  };
}

function loadLegacySeedSync(): { data: StoreDatabase; source: string } {
  const legacyPath = resolveLegacyJsonPath();
  for (const candidate of [legacyPath, SEED_JSON_PATH]) {
    try {
      if (fsSync.existsSync(/*turbopackIgnore: true*/ candidate)) {
        const raw = fsSync.readFileSync(/*turbopackIgnore: true*/ candidate, "utf-8");
        const parsed = JSON.parse(raw) as Partial<StoreDatabase>;
        return { data: normalizeStoreDb(parsed), source: path.basename(candidate) };
      }
    } catch {
      // Try next fallback seed source
    }
  }
  return { data: cloneInitialDb(), source: "initial-data.ts" };
}

function extractPhoneLast4(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 4 ? digits.slice(-4) : "";
}

function parseJsonSafe<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

interface SqliteGlobalHolder {
  dbPath: string;
  db: DatabaseSync;
  shutdownHooksInstalled?: boolean;
}

const globalForSqlite = globalThis as unknown as {
  __pochtaSqlite?: SqliteGlobalHolder;
};

/**
 * Flushes SQLite WAL frames cleanly and closes the active connection.
 * Safe to invoke multiple times during graceful SIGTERM/SIGINT shutdown.
 */
export function closeSqliteDb(): void {
  const holder = globalForSqlite.__pochtaSqlite;
  if (!holder) return;
  try {
    holder.db.exec("PRAGMA wal_checkpoint(TRUNCATE);");
  } catch {
    // Ignore checkpoint error during shutdown
  }
  try {
    holder.db.close();
  } catch {
    // Ignore close error during shutdown
  }
  delete globalForSqlite.__pochtaSqlite;
}

function ensureShutdownHooks(): void {
  const holder = globalForSqlite.__pochtaSqlite;
  if (!holder || holder.shutdownHooksInstalled) return;
  holder.shutdownHooksInstalled = true;
  if (typeof process !== "undefined" && typeof process.once === "function") {
    const handleStop = () => {
      closeSqliteDb();
    };
    process.once("SIGTERM", handleStop);
    process.once("SIGINT", handleStop);
  }
}

function withWriteTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // Ignore rollback errors
    }
    throw err;
  }
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    PRAGMA temp_store = MEMORY;

    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      data_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS services (
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL,
      title TEXT NOT NULL,
      short_label TEXT NOT NULL,
      category TEXT NOT NULL,
      price_order INTEGER NOT NULL,
      price_stock INTEGER,
      price_display TEXT NOT NULL,
      turnaround TEXT NOT NULL,
      description TEXT NOT NULL,
      specs_json TEXT NOT NULL,
      variants_json TEXT,
      badge TEXT,
      featured INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      wholesale_eligible INTEGER NOT NULL DEFAULT 0,
      mockup_type TEXT NOT NULL,
      image_url TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_services_active_sort ON services(active, sort_order);
    CREATE INDEX IF NOT EXISTS idx_services_category ON services(category);

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL,
      title TEXT NOT NULL,
      short_label TEXT NOT NULL,
      category TEXT NOT NULL,
      price_display TEXT NOT NULL,
      in_stock INTEGER NOT NULL DEFAULT 1,
      description TEXT NOT NULL,
      variants_json TEXT,
      badge TEXT,
      image_url TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_products_category_sort ON products(category, sort_order);
    CREATE INDEX IF NOT EXISTS idx_products_in_stock ON products(in_stock);

    CREATE TABLE IF NOT EXISTS portfolio (
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL,
      title TEXT NOT NULL,
      short_label TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      price_tag TEXT NOT NULL,
      turnaround_tag TEXT NOT NULL,
      image_url TEXT NOT NULL,
      source_platform TEXT NOT NULL,
      source_url TEXT NOT NULL,
      featured INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_portfolio_sort ON portfolio(sort_order);

    CREATE TABLE IF NOT EXISTS socials (
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL,
      data_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL,
      data_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS promos (
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL,
      code TEXT NOT NULL UNIQUE COLLATE NOCASE,
      label TEXT NOT NULL,
      discount_type TEXT NOT NULL,
      value INTEGER NOT NULL,
      min_order_total INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1
    );
    CREATE INDEX IF NOT EXISTS idx_promos_code ON promos(code);

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      seq INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      phone_last4 TEXT NOT NULL,
      service_id TEXT NOT NULL,
      service_title TEXT NOT NULL,
      variant_id TEXT,
      variant_label TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      custom_text TEXT NOT NULL,
      delivery_method TEXT NOT NULL,
      estimated_total INTEGER NOT NULL,
      promo_code TEXT,
      promo_discount INTEGER,
      status TEXT NOT NULL,
      status_updated_at TEXT,
      comment TEXT,
      custom_photo_name TEXT,
      custom_photo_data_url TEXT,
      original_photo_id TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_orders_seq_desc ON orders(seq DESC);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    CREATE INDEX IF NOT EXISTS idx_orders_lookup ON orders(id, phone_last4);

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      position INTEGER NOT NULL,
      kind TEXT NOT NULL,
      item_id TEXT NOT NULL,
      title TEXT NOT NULL,
      variant_mode TEXT,
      variant_id TEXT,
      variant_label TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit_price INTEGER NOT NULL,
      line_total INTEGER NOT NULL,
      wholesale_applied INTEGER NOT NULL DEFAULT 0,
      custom_text TEXT,
      custom_photo_name TEXT,
      custom_photo_data_url TEXT,
      original_photo_id TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id, position);

    CREATE TABLE IF NOT EXISTS order_status_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_order_history_order ON order_status_history(order_id, id);

    CREATE TABLE IF NOT EXISTS audit_log (
      id TEXT PRIMARY KEY,
      seq INTEGER NOT NULL,
      at TEXT NOT NULL,
      action TEXT NOT NULL,
      ip_mask TEXT NOT NULL,
      detail TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_audit_seq_desc ON audit_log(seq DESC);

    CREATE TABLE IF NOT EXISTS staff_users (
      id TEXT PRIMARY KEY,
      login TEXT NOT NULL UNIQUE COLLATE NOCASE,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      token_version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS revoked_tokens (
      jti TEXT PRIMARY KEY,
      exp INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_revoked_tokens_exp ON revoked_tokens(exp);

    CREATE TABLE IF NOT EXISTS customer_profiles (
      phone_normalized TEXT PRIMARY KEY,
      phone_last4 TEXT NOT NULL,
      display_name TEXT NOT NULL,
      pin_hash TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customer_drafts (
      id TEXT PRIMARY KEY,
      phone_normalized TEXT NOT NULL,
      title TEXT NOT NULL,
      service_id TEXT,
      service_label TEXT NOT NULL,
      custom_text TEXT NOT NULL,
      customization_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_customer_drafts_phone ON customer_drafts(phone_normalized, updated_at DESC);

    CREATE TABLE IF NOT EXISTS idempotency_keys (
      key TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      response_json TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_idempotency_created ON idempotency_keys(created_at);

    CREATE TABLE IF NOT EXISTS loyalty_ledger (
      id TEXT PRIMARY KEY,
      phone_normalized TEXT NOT NULL,
      order_id TEXT,
      delta INTEGER NOT NULL,
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_loyalty_phone ON loyalty_ledger(phone_normalized, created_at DESC);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_loyalty_order_earn ON loyalty_ledger(order_id, reason) WHERE order_id IS NOT NULL;

    CREATE TABLE IF NOT EXISTS stock_waitlist (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      product_title TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      contact TEXT NOT NULL,
      created_at TEXT NOT NULL,
      notified INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_waitlist_prod ON stock_waitlist(product_id, notified);

    CREATE TABLE IF NOT EXISTS item_reviews (
      id TEXT PRIMARY KEY,
      target_kind TEXT NOT NULL,
      target_id TEXT NOT NULL,
      author_name TEXT NOT NULL,
      rating INTEGER NOT NULL,
      pros TEXT,
      cons TEXT,
      text TEXT NOT NULL,
      verified_purchase INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      admin_reply TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_item_reviews_target ON item_reviews(target_kind, target_id, status);

    CREATE TABLE IF NOT EXISTS item_questions (
      id TEXT PRIMARY KEY,
      target_kind TEXT NOT NULL,
      target_id TEXT NOT NULL,
      author_name TEXT NOT NULL,
      question TEXT NOT NULL,
      answer TEXT,
      answered_at TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_item_questions_target ON item_questions(target_kind, target_id, status);

    CREATE TABLE IF NOT EXISTS customer_carts (
      phone_normalized TEXT PRIMARY KEY,
      cart_json TEXT NOT NULL,
      favorites_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS analytics_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_type TEXT NOT NULL,
      item_kind TEXT,
      item_id TEXT,
      item_title TEXT,
      query_text TEXT,
      results_count INTEGER,
      value_rub INTEGER,
      session_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_analytics_type_date ON analytics_events(event_type, created_at DESC);

    CREATE TABLE IF NOT EXISTS event_outbox (
      id TEXT PRIMARY KEY,
      topic TEXT NOT NULL,
      order_id TEXT,
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      created_at TEXT NOT NULL,
      processed_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_outbox_created ON event_outbox(created_at DESC);
  `);

  const productColumns = db.prepare("PRAGMA table_info(products)").all() as Array<{
    name?: string;
  }>;
  if (!productColumns.some((col) => col.name === "stock_qty")) {
    db.exec("ALTER TABLE products ADD COLUMN stock_qty INTEGER");
  }

  const staffColumns = db.prepare("PRAGMA table_info(staff_users)").all() as Array<{
    name?: string;
  }>;
  if (!staffColumns.some((col) => col.name === "token_version")) {
    db.exec(
      "ALTER TABLE staff_users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1"
    );
  }

  const customerColumns = db
    .prepare("PRAGMA table_info(customer_profiles)")
    .all() as Array<{ name?: string }>;
  if (!customerColumns.some((col) => col.name === "token_version")) {
    db.exec(
      "ALTER TABLE customer_profiles ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1"
    );
  }

  const orderColumns = db.prepare("PRAGMA table_info(orders)").all() as Array<{
    name?: string;
  }>;
  if (!orderColumns.some((col) => col.name === "phone_normalized")) {
    db.exec(
      "ALTER TABLE orders ADD COLUMN phone_normalized TEXT NOT NULL DEFAULT ''"
    );
  }
  if (!orderColumns.some((col) => col.name === "bonus_spent")) {
    db.exec(
      "ALTER TABLE orders ADD COLUMN bonus_spent INTEGER NOT NULL DEFAULT 0"
    );
  }
  if (!orderColumns.some((col) => col.name === "bonus_earned")) {
    db.exec(
      "ALTER TABLE orders ADD COLUMN bonus_earned INTEGER NOT NULL DEFAULT 0"
    );
  }
  db.exec(
    "CREATE INDEX IF NOT EXISTS idx_orders_phone_norm ON orders(phone_normalized, seq DESC)"
  );

  const missingPhoneRows = db
    .prepare("SELECT id, customer_phone FROM orders WHERE phone_normalized = ''")
    .all() as Array<{ id: string; customer_phone: string }>;
  if (missingPhoneRows.length > 0) {
    const patchStmt = db.prepare(
      "UPDATE orders SET phone_normalized = ? WHERE id = ?"
    );
    for (const row of missingPhoneRows) {
      patchStmt.run(normalizePhoneKey(row.customer_phone), row.id);
    }
  }

  db.prepare(
    "INSERT OR IGNORE INTO meta (key, value) VALUES ('session_hmac_secret', ?)"
  ).run(crypto.randomBytes(32).toString("hex"));

  db.prepare(
    "INSERT OR IGNORE INTO meta (key, value) VALUES ('owner_token_version', '1')"
  ).run();

  seedEngagementIfNeededSync(db);

  db.prepare(
    `INSERT INTO meta (key, value) VALUES ('schema_version', '4')
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  ).run();
}

function seedEngagementIfNeededSync(db: DatabaseSync): void {
  const seededRow = db
    .prepare("SELECT value FROM meta WHERE key = 'engagement_seeded' LIMIT 1")
    .get() as { value?: string } | undefined;
  if (seededRow?.value === "1") return;

  const revCountRow = db
    .prepare("SELECT COUNT(*) AS c FROM item_reviews")
    .get() as { c?: number } | undefined;
  if (Number(revCountRow?.c ?? 0) === 0) {
    const now = Date.now();
    const seedReviews: Array<{
      id: string;
      kind: "product" | "service";
      targetId: string;
      author: string;
      rating: number;
      pros: string;
      cons: string | null;
      text: string;
      verified: number;
      reply: string | null;
      offsetDays: number;
    }> = [
      {
        id: "rev-seed-1",
        kind: "service",
        targetId: "srv-mug-classic",
        author: "Мадина К.",
        rating: 5,
        pros: "Яркая печать, сделали ровно за 30 минут в Галерее",
        cons: null,
        text: "Заказала кружку с фото семьи на подарок. Цвета сочные, глянец ровный, сразу упаковали в коробочку.",
        verified: 1,
        reply: "Спасибо, Мадина! Рады, что кружка понравилась — ждём снова в ТРК «Галерея»!",
        offsetDays: 14,
      },
      {
        id: "rev-seed-2",
        kind: "service",
        targetId: "srv-mug-classic",
        author: "Артур Б.",
        rating: 5,
        pros: "Не смывается в тёплой воде, удобное превью на сайте",
        cons: null,
        text: "Сначала примерил надпись прямо в конструкторе на сайте, потом забрал через час на цокольном этаже.",
        verified: 1,
        reply: null,
        offsetDays: 9,
      },
      {
        id: "rev-seed-3",
        kind: "service",
        targetId: "srv-tshirt-turnkey",
        author: "Алина Р.",
        rating: 5,
        pros: "Плотный хлопок, принт не трескается после стирки",
        cons: null,
        text: "Брали футболки на выпускной классу (14 шт.) — сработала оптовая скидка 20%, сделали за один день.",
        verified: 1,
        reply: "Благодарим за оптовый заказ! Скидка −20% всегда активна от 10 штук.",
        offsetDays: 11,
      },
      {
        id: "rev-seed-4",
        kind: "product",
        targetId: "prod-skullpanda",
        author: "Лейла Т.",
        rating: 5,
        pros: "Оригинальная коробочка, в наличии прямо в Нальчике",
        cons: null,
        text: "Дочка давно искала Skullpanda, не пришлось ждать доставку две недели — забрали в тот же день!",
        verified: 1,
        reply: "Спасибо за отзыв! Новые коллекции блайндбоксов привозим каждую неделю.",
        offsetDays: 7,
      },
      {
        id: "rev-seed-5",
        kind: "product",
        targetId: "prod-genshin-wallet",
        author: "Дамир Ш.",
        rating: 5,
        pros: "Аккуратный принт, недорогая цена",
        cons: null,
        text: "Взял в подарок другу вместе со значками и раменом. Отличное качество за 300 рублей.",
        verified: 1,
        reply: null,
        offsetDays: 5,
      },
      {
        id: "rev-seed-6",
        kind: "service",
        targetId: "srv-diploma-metal",
        author: "Зарина М.",
        rating: 5,
        pros: "Солидный металл, красивая деревянная плакетка",
        cons: null,
        text: "Заказывали наградной диплом тренеру к турниру. Выглядит намного дороже своей цены!",
        verified: 1,
        reply: null,
        offsetDays: 4,
      },
    ];

    const stmt = db.prepare(
      `INSERT INTO item_reviews (
        id, target_kind, target_id, author_name, rating, pros, cons, text, verified_purchase, status, admin_reply, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?)`
    );
    for (const r of seedReviews) {
      const dt = new Date(now - r.offsetDays * 86_400_000).toISOString();
      stmt.run(
        r.id,
        r.kind,
        r.targetId,
        r.author,
        r.rating,
        r.pros,
        r.cons,
        r.text,
        r.verified,
        r.reply,
        dt
      );
    }

    db.prepare(
      `INSERT INTO item_questions (
        id, target_kind, target_id, author_name, question, answer, answered_at, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'published', ?)`
    ).run(
      "q-seed-1",
      "service",
      "srv-mug-classic",
      "Тимур",
      "Можно ли печатать фото прямо с телефона, если оно с мессенджера?",
      "Да! Загрузите фото в конструктор на странице или перешлите документом в WhatsApp/Telegram — мастер бесплатно поправит яркость и кадрирование.",
      new Date(now - 6 * 86_400_000).toISOString(),
      new Date(now - 6 * 86_400_000).toISOString()
    );
  }

  db.prepare(
    `INSERT INTO meta (key, value) VALUES ('engagement_seeded', '1')
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  ).run();
}

function writeSettingsTx(db: DatabaseSync, settings: ShopSettings): void {
  db.prepare(
    `INSERT INTO settings (id, data_json, updated_at)
     VALUES (1, ?, ?)
     ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`
  ).run(JSON.stringify(settings), new Date().toISOString());
}

function replaceServicesTx(db: DatabaseSync, services: ServiceItem[]): void {
  db.exec("DELETE FROM services");
  const stmt = db.prepare(
    `INSERT INTO services (
      id, sort_order, title, short_label, category, price_order, price_stock,
      price_display, turnaround, description, specs_json, variants_json,
      badge, featured, active, wholesale_eligible, mockup_type, image_url
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  services.forEach((srv, idx) => {
    stmt.run(
      srv.id,
      idx,
      srv.title,
      srv.shortLabel,
      srv.category,
      srv.priceOrder,
      srv.priceStock ?? null,
      srv.priceDisplay,
      srv.turnaround,
      srv.description,
      JSON.stringify(srv.specs ?? []),
      srv.variants && srv.variants.length > 0 ? JSON.stringify(srv.variants) : null,
      srv.badge ?? null,
      srv.featured ? 1 : 0,
      srv.active ? 1 : 0,
      srv.wholesaleEligible ? 1 : 0,
      srv.mockupType,
      srv.imageUrl
    );
  });
}

function replaceProductsTx(db: DatabaseSync, products: ProductItem[]): void {
  db.exec("DELETE FROM products");
  const stmt = db.prepare(
    `INSERT INTO products (
      id, sort_order, title, short_label, category, price_display,
      in_stock, stock_qty, description, variants_json, badge, image_url
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  products.forEach((prod, idx) => {
    const cleanQty =
      typeof prod.stockQty === "number" && Number.isFinite(prod.stockQty)
        ? Math.max(0, Math.min(9999, Math.round(prod.stockQty)))
        : null;
    const effectiveInStock = cleanQty === 0 ? 0 : prod.inStock ? 1 : 0;
    stmt.run(
      prod.id,
      idx,
      prod.title,
      prod.shortLabel,
      prod.category,
      prod.priceDisplay,
      effectiveInStock,
      cleanQty,
      prod.description,
      prod.variants && prod.variants.length > 0 ? JSON.stringify(prod.variants) : null,
      prod.badge ?? null,
      prod.imageUrl
    );
  });
}

function replacePortfolioTx(db: DatabaseSync, portfolio: PortfolioItem[]): void {
  db.exec("DELETE FROM portfolio");
  const stmt = db.prepare(
    `INSERT INTO portfolio (
      id, sort_order, title, short_label, category, description,
      price_tag, turnaround_tag, image_url, source_platform, source_url, featured
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  portfolio.forEach((item, idx) => {
    stmt.run(
      item.id,
      idx,
      item.title,
      item.shortLabel,
      item.category,
      item.description,
      item.priceTag,
      item.turnaroundTag,
      item.imageUrl,
      item.sourcePlatform,
      item.sourceUrl,
      item.featured ? 1 : 0
    );
  });
}

function replaceSocialsTx(db: DatabaseSync, socials: SocialChannel[]): void {
  db.exec("DELETE FROM socials");
  const stmt = db.prepare(
    "INSERT INTO socials (id, sort_order, data_json) VALUES (?, ?, ?)"
  );
  socials.forEach((item, idx) => {
    stmt.run(item.id, idx, JSON.stringify(item));
  });
}

function replaceReviewsTx(db: DatabaseSync, reviews: CustomerReview[]): void {
  db.exec("DELETE FROM reviews");
  const stmt = db.prepare(
    "INSERT INTO reviews (id, sort_order, data_json) VALUES (?, ?, ?)"
  );
  reviews.forEach((item, idx) => {
    stmt.run(item.id, idx, JSON.stringify(item));
  });
}

function replacePromosTx(db: DatabaseSync, promos: PromoCode[]): void {
  db.exec("DELETE FROM promos");
  const stmt = db.prepare(
    `INSERT INTO promos (
      id, sort_order, code, label, discount_type, value, min_order_total, active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  promos.forEach((promo, idx) => {
    stmt.run(
      promo.id,
      idx,
      promo.code,
      promo.label,
      promo.discountType,
      promo.value,
      promo.minOrderTotal ?? 0,
      promo.active ? 1 : 0
    );
  });
}

function insertOrderRowsTx(
  db: DatabaseSync,
  order: OrderLead,
  seq: number
): void {
  db.prepare(
    `INSERT INTO orders (
      id, seq, created_at, customer_name, customer_phone, phone_last4, phone_normalized,
      service_id, service_title, variant_id, variant_label, quantity,
      custom_text, delivery_method, estimated_total, promo_code, promo_discount,
      bonus_spent, bonus_earned,
      status, status_updated_at, comment, custom_photo_name,
      custom_photo_data_url, original_photo_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    order.id,
    seq,
    order.createdAt,
    order.customerName,
    order.customerPhone,
    extractPhoneLast4(order.customerPhone),
    normalizePhoneKey(order.customerPhone),
    order.serviceId,
    order.serviceTitle,
    order.variantId ?? null,
    order.variantLabel,
    order.quantity,
    order.customText,
    order.deliveryMethod,
    order.estimatedTotal,
    order.promoCode ?? null,
    order.promoDiscount ?? null,
    order.bonusSpent ?? 0,
    order.bonusEarned ?? 0,
    order.status,
    order.statusUpdatedAt ?? order.createdAt,
    order.comment ?? null,
    order.customPhotoName ?? null,
    order.customPhotoDataUrl ?? null,
    order.originalPhotoId ?? null
  );

  if (Array.isArray(order.items) && order.items.length > 0) {
    const itemStmt = db.prepare(
      `INSERT INTO order_items (
        order_id, position, kind, item_id, title, variant_mode, variant_id,
        variant_label, quantity, unit_price, line_total, wholesale_applied,
        custom_text, custom_photo_name, custom_photo_data_url, original_photo_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    order.items.forEach((line, pos) => {
      itemStmt.run(
        order.id,
        pos,
        line.kind,
        line.itemId,
        line.title,
        line.variantMode ?? null,
        line.variantId ?? null,
        line.variantLabel,
        line.quantity,
        line.unitPrice,
        line.lineTotal,
        line.wholesaleApplied ? 1 : 0,
        line.customText ?? null,
        line.customPhotoName ?? null,
        line.customPhotoDataUrl ?? null,
        line.originalPhotoId ?? null
      );
    });
  }

  const history =
    order.statusHistory && order.statusHistory.length > 0
      ? order.statusHistory
      : [{ status: order.status, at: order.createdAt }];
  const histStmt = db.prepare(
    "INSERT INTO order_status_history (order_id, status, at) VALUES (?, ?, ?)"
  );
  for (const entry of history) {
    histStmt.run(order.id, entry.status, entry.at);
  }
}

function replaceOrdersTx(db: DatabaseSync, orders: OrderLead[]): void {
  db.exec("DELETE FROM orders");
  orders.forEach((order, idx) => {
    const seq = orders.length - idx;
    insertOrderRowsTx(db, order, seq);
  });
}

function replaceAuditLogTx(db: DatabaseSync, auditLog: AuditEvent[]): void {
  db.exec("DELETE FROM audit_log");
  const stmt = db.prepare(
    "INSERT INTO audit_log (id, seq, at, action, ip_mask, detail) VALUES (?, ?, ?, ?, ?, ?)"
  );
  auditLog.forEach((ev, idx) => {
    const seq = auditLog.length - idx;
    stmt.run(ev.id, seq, ev.at, ev.action, ev.ipMask, ev.detail);
  });
}

function persistFullDatabaseTx(db: DatabaseSync, data: StoreDatabase): void {
  writeSettingsTx(db, data.settings);
  replaceServicesTx(db, data.services);
  replaceProductsTx(db, data.products);
  replacePortfolioTx(db, data.portfolio);
  replaceSocialsTx(db, data.socials);
  replaceReviewsTx(db, data.reviews);
  replacePromosTx(db, data.promos ?? []);
  replaceOrdersTx(db, data.orders);
  replaceAuditLogTx(db, data.auditLog ?? []);
}

function bootstrapIfNeeded(db: DatabaseSync): void {
  const hasSettings = db
    .prepare("SELECT 1 AS present FROM settings WHERE id = 1")
    .get() as { present?: number } | undefined;

  if (hasSettings?.present) return;

  const { data, source } = loadLegacySeedSync();
  const nowIso = new Date().toISOString();

  withWriteTransaction(db, () => {
    const recheck = db
      .prepare("SELECT 1 AS present FROM settings WHERE id = 1")
      .get() as { present?: number } | undefined;
    if (recheck?.present) return;

    const initialAudit: AuditEvent[] = [
      {
        id: `aud-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
        at: nowIso,
        action: "db_migrated",
        ipMask: "system:init",
        detail: `Миграция БД в SQLite WAL из ${source} (${data.services.length} услуг, ${data.orders.length} заявок)`,
      },
      ...(data.auditLog ?? []),
    ].slice(0, 100);

    persistFullDatabaseTx(db, { ...data, auditLog: initialAudit });

    const setMeta = db.prepare(
      `INSERT INTO meta (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    );
    setMeta.run("schema_version", "4");
    setMeta.run("migrated_from_json", source);
    setMeta.run("migrated_at", nowIso);
  });
}

function getSqliteDb(): DatabaseSync {
  const dbPath = resolveSqlitePath();
  const existing = globalForSqlite.__pochtaSqlite;
  if (existing && existing.dbPath === dbPath) {
    return existing.db;
  }
  if (existing) {
    try {
      existing.db.close();
    } catch {
      // Ignore close error during path switch
    }
  }

  fsSync.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  initSchema(db);
  bootstrapIfNeeded(db);

  globalForSqlite.__pochtaSqlite = { dbPath, db };
  ensureShutdownHooks();
  return db;
}

interface RawOrderRow {
  id: string;
  created_at: string;
  customer_name: string;
  customer_phone: string;
  service_id: string;
  service_title: string;
  variant_id: string | null;
  variant_label: string;
  quantity: number;
  custom_text: string;
  delivery_method: string;
  estimated_total: number;
  promo_code: string | null;
  promo_discount: number | null;
  bonus_spent?: number;
  bonus_earned?: number;
  status: OrderStatus;
  status_updated_at: string | null;
  comment: string | null;
  custom_photo_name: string | null;
  custom_photo_data_url: string | null;
  original_photo_id: string | null;
}

interface RawOrderItemRow {
  order_id: string;
  kind: "product" | "service";
  item_id: string;
  title: string;
  variant_mode: "order" | "stock" | null;
  variant_id: string | null;
  variant_label: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  wholesale_applied: number;
  custom_text: string | null;
  custom_photo_name: string | null;
  custom_photo_data_url: string | null;
  original_photo_id: string | null;
}

interface RawHistoryRow {
  order_id: string;
  status: OrderStatus;
  at: string;
}

function hydrateOrderRows(
  row: RawOrderRow,
  itemsByOrder: Map<string, OrderLineItem[]>,
  historyByOrder: Map<string, OrderStatusHistoryEntry[]>
): OrderLead {
  const lineItems = itemsByOrder.get(row.id);
  const history = historyByOrder.get(row.id);
  return {
    id: row.id,
    createdAt: row.created_at,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    serviceId: row.service_id,
    serviceTitle: row.service_title,
    variantId: row.variant_id ?? undefined,
    variantLabel: row.variant_label,
    quantity: row.quantity,
    customText: row.custom_text,
    deliveryMethod: row.delivery_method,
    estimatedTotal: row.estimated_total,
    promoCode: row.promo_code ?? undefined,
    promoDiscount: row.promo_discount ?? undefined,
    bonusSpent: row.bonus_spent && row.bonus_spent > 0 ? row.bonus_spent : undefined,
    bonusEarned: row.bonus_earned && row.bonus_earned > 0 ? row.bonus_earned : undefined,
    status: row.status,
    statusUpdatedAt: row.status_updated_at ?? undefined,
    statusHistory: history && history.length > 0 ? history : undefined,
    comment: row.comment ?? undefined,
    customPhotoName: row.custom_photo_name ?? undefined,
    customPhotoDataUrl: row.custom_photo_data_url ?? undefined,
    originalPhotoId: row.original_photo_id ?? undefined,
    items: lineItems && lineItems.length > 0 ? lineItems : undefined,
  };
}

function readAllOrdersSync(db: DatabaseSync): OrderLead[] {
  const orderRows = db
    .prepare("SELECT * FROM orders ORDER BY seq DESC")
    .all() as unknown as RawOrderRow[];
  const itemRows = db
    .prepare("SELECT * FROM order_items ORDER BY order_id, position ASC")
    .all() as unknown as RawOrderItemRow[];
  const histRows = db
    .prepare("SELECT * FROM order_status_history ORDER BY id ASC")
    .all() as unknown as RawHistoryRow[];

  const itemsByOrder = new Map<string, OrderLineItem[]>();
  for (const r of itemRows) {
    const arr = itemsByOrder.get(r.order_id) ?? [];
    arr.push({
      kind: r.kind === "product" ? "product" : "service",
      itemId: r.item_id,
      title: r.title,
      variantMode: r.variant_mode ?? undefined,
      variantId: r.variant_id ?? undefined,
      variantLabel: r.variant_label,
      quantity: r.quantity,
      unitPrice: r.unit_price,
      lineTotal: r.line_total,
      wholesaleApplied: r.wholesale_applied === 1,
      customText: r.custom_text ?? undefined,
      customPhotoName: r.custom_photo_name ?? undefined,
      customPhotoDataUrl: r.custom_photo_data_url ?? undefined,
      originalPhotoId: r.original_photo_id ?? undefined,
    });
    itemsByOrder.set(r.order_id, arr);
  }

  const historyByOrder = new Map<string, OrderStatusHistoryEntry[]>();
  for (const h of histRows) {
    const arr = historyByOrder.get(h.order_id) ?? [];
    arr.push({ status: h.status, at: h.at });
    historyByOrder.set(h.order_id, arr);
  }

  return orderRows.map((row) =>
    hydrateOrderRows(row, itemsByOrder, historyByOrder)
  );
}

/**
 * Reads the complete storefront database from relational SQLite tables.
 */
export async function readStoreDb(): Promise<StoreDatabase> {
  if (process.env.GITHUB_PAGES === "1") {
    const seed = cloneInitialDb();
    return { ...seed, orders: [], promos: [], auditLog: [] };
  }
  const db = getSqliteDb();
  const fallback = cloneInitialDb();

  const settingsRow = db
    .prepare("SELECT data_json FROM settings WHERE id = 1")
    .get() as { data_json?: string } | undefined;
  const settings: ShopSettings = {
    ...fallback.settings,
    ...parseJsonSafe<Partial<ShopSettings>>(settingsRow?.data_json, {}),
  };
  if (
    settings.legalForm &&
    settings.legalName.startsWith(`${settings.legalForm} `)
  ) {
    settings.legalName = settings.legalName
      .slice(settings.legalForm.length + 1)
      .trim();
  }

  const serviceRows = db
    .prepare("SELECT * FROM services ORDER BY sort_order ASC")
    .all() as Array<{
      id: string;
      title: string;
      short_label: string;
      category: ServiceCategory;
      price_order: number;
      price_stock: number | null;
      price_display: string;
      turnaround: string;
      description: string;
      specs_json: string;
      variants_json: string | null;
      badge: string | null;
      featured: number;
      active: number;
      wholesale_eligible: number;
      mockup_type: string;
      image_url: string;
    }>;

  const services: ServiceItem[] = serviceRows.map((r) => {
    const variants = parseJsonSafe<CatalogVariant[] | undefined>(
      r.variants_json,
      undefined
    );
    return {
      id: r.id,
      title: r.title,
      shortLabel: r.short_label,
      category: r.category,
      priceOrder: r.price_order,
      priceStock: r.price_stock,
      priceDisplay: r.price_display,
      turnaround: r.turnaround,
      description: r.description,
      specs: parseJsonSafe<ServiceSpec[]>(r.specs_json, []),
      ...(variants && variants.length > 0 ? { variants } : {}),
      badge: r.badge,
      featured: r.featured === 1,
      active: r.active === 1,
      wholesaleEligible: r.wholesale_eligible === 1,
      mockupType: r.mockup_type,
      imageUrl: r.image_url,
    };
  });

  const productRows = db
    .prepare("SELECT * FROM products ORDER BY sort_order ASC")
    .all() as Array<{
      id: string;
      title: string;
      short_label: string;
      category: ProductCategory;
      price_display: string;
      in_stock: number;
      stock_qty?: number | null;
      description: string;
      variants_json: string | null;
      badge: string | null;
      image_url: string;
    }>;

  const products: ProductItem[] = productRows.map((r) => {
    const variants = parseJsonSafe<CatalogVariant[] | undefined>(
      r.variants_json,
      undefined
    );
    const hasStockQty = r.stock_qty !== null && r.stock_qty !== undefined;
    return {
      id: r.id,
      title: r.title,
      shortLabel: r.short_label,
      category: r.category,
      priceDisplay: r.price_display,
      inStock: hasStockQty && Number(r.stock_qty) <= 0 ? false : r.in_stock === 1,
      ...(hasStockQty ? { stockQty: Number(r.stock_qty) } : {}),
      description: r.description,
      ...(variants && variants.length > 0 ? { variants } : {}),
      badge: r.badge,
      imageUrl: r.image_url,
    };
  });

  const portfolioRows = db
    .prepare("SELECT * FROM portfolio ORDER BY sort_order ASC")
    .all() as Array<{
      id: string;
      title: string;
      short_label: string;
      category: PortfolioCategory;
      description: string;
      price_tag: string;
      turnaround_tag: string;
      image_url: string;
      source_platform: string;
      source_url: string;
      featured: number;
    }>;

  const portfolio: PortfolioItem[] = portfolioRows.map((r) => ({
    id: r.id,
    title: r.title,
    shortLabel: r.short_label,
    category: r.category,
    description: r.description,
    priceTag: r.price_tag,
    turnaroundTag: r.turnaround_tag,
    imageUrl: r.image_url,
    sourcePlatform: r.source_platform,
    sourceUrl: r.source_url,
    featured: r.featured === 1,
  }));

  const socials = (
    db
      .prepare("SELECT data_json FROM socials ORDER BY sort_order ASC")
      .all() as Array<{ data_json: string }>
  )
    .map((r) => parseJsonSafe<SocialChannel | null>(r.data_json, null))
    .filter((item): item is SocialChannel => item !== null);

  const reviews = (
    db
      .prepare("SELECT data_json FROM reviews ORDER BY sort_order ASC")
      .all() as Array<{ data_json: string }>
  )
    .map((r) => parseJsonSafe<CustomerReview | null>(r.data_json, null))
    .filter((item): item is CustomerReview => item !== null);

  const promoRows = db
    .prepare("SELECT * FROM promos ORDER BY sort_order ASC")
    .all() as Array<{
      id: string;
      code: string;
      label: string;
      discount_type: "percent" | "fixed";
      value: number;
      min_order_total: number;
      active: number;
    }>;

  const promos: PromoCode[] = promoRows.map((r) => ({
    id: r.id,
    code: r.code,
    label: r.label,
    discountType: r.discount_type === "fixed" ? "fixed" : "percent",
    value: r.value,
    minOrderTotal: r.min_order_total,
    active: r.active === 1,
  }));

  const orders = readAllOrdersSync(db);

  const auditRows = db
    .prepare("SELECT id, at, action, ip_mask, detail FROM audit_log ORDER BY seq DESC LIMIT 100")
    .all() as Array<{
      id: string;
      at: string;
      action: string;
      ip_mask: string;
      detail: string;
    }>;

  const auditLog: AuditEvent[] = auditRows.map((r) => ({
    id: r.id,
    at: r.at,
    action: r.action,
    ipMask: r.ip_mask,
    detail: r.detail,
  }));

  return {
    settings,
    services,
    portfolio,
    products,
    socials,
    reviews,
    orders,
    promos,
    auditLog,
  };
}

/**
 * Replaces the full SQLite store database atomically inside an IMMEDIATE transaction.
 */
export async function writeStoreDb(data: StoreDatabase): Promise<StoreDatabase> {
  const db = getSqliteDb();
  withWriteTransaction(db, () => {
    persistFullDatabaseTx(db, data);
  });
  return readStoreDb();
}

/**
 * Restores SQLite tables back to INITIAL_STORE_DB defaults while preserving audit trail continuity.
 */
export async function resetStoreDb(): Promise<StoreDatabase> {
  const db = getSqliteDb();
  const initial = cloneInitialDb();
  withWriteTransaction(db, () => {
    const existingAudit = db
      .prepare("SELECT id, at, action, ip_mask, detail FROM audit_log ORDER BY seq DESC LIMIT 99")
      .all() as Array<{
        id: string;
        at: string;
        action: string;
        ip_mask: string;
        detail: string;
      }>;
    persistFullDatabaseTx(db, {
      ...initial,
      auditLog: existingAudit.map((r) => ({
        id: r.id,
        at: r.at,
        action: r.action,
        ipMask: r.ip_mask,
        detail: r.detail,
      })),
    });
  });
  return readStoreDb();
}

export class StockConflictError extends Error {
  productId: string;
  available: number;
  constructor(productId: string, title: string, available: number) {
    super(
      available > 0
        ? `Товар «${title}» доступен только в количестве ${available} шт.`
        : `Товар «${title}» временно закончился в зале.`
    );
    this.name = "StockConflictError";
    this.productId = productId;
    this.available = available;
  }
}

export class BonusUnauthorizedError extends Error {
  constructor() {
    super("Для списания бонусов войдите в личный кабинет с тем же номером телефона.");
    this.name = "BonusUnauthorizedError";
  }
}

export class IdempotencyConflictError extends Error {
  constructor() {
    super("Ключ идемпотентности уже использован для другого заказа.");
    this.name = "IdempotencyConflictError";
  }
}

function computeTierFromSpentSync(totalSpentRub: number): {
  tier: LoyaltySummary["tier"];
  cashbackPercent: 5 | 7 | 10;
  nextTierAtRub: number | null;
} {
  if (totalSpentRub >= 15000) {
    return { tier: "VIP Почты", cashbackPercent: 10, nextTierAtRub: null };
  }
  if (totalSpentRub >= 5000) {
    return { tier: "Друг студии", cashbackPercent: 7, nextTierAtRub: 15000 };
  }
  return { tier: "Старт", cashbackPercent: 5, nextTierAtRub: 5000 };
}

/**
 * Atomically inserts a new customer order with idempotency key deduplication,
 * SQLite product stock reservation/decrement, server-verified loyalty bonus spend,
 * monotonic ORD-XXXX numbering, and Transactional Outbox event creation.
 */
export async function insertOrderAtomic(
  draft: Omit<OrderLead, "id"> & { id?: string },
  options?: {
    idempotencyKey?: string;
    spendBonusPoints?: number;
    authenticatedPhoneNormalized?: string;
    enforceStock?: boolean;
  }
): Promise<{
  order: OrderLead;
  outboxEventId: string | null;
  idempotentReplay: boolean;
}> {
  const db = getSqliteDb();

  return withWriteTransaction(db, () => {
    const nowMs = Date.now();
    const idemKey = options?.idempotencyKey?.trim();
    if (idemKey) {
      db.prepare("DELETE FROM idempotency_keys WHERE created_at < ?").run(
        nowMs - 24 * 60 * 60 * 1000
      );
      const cached = db
        .prepare("SELECT response_json FROM idempotency_keys WHERE key = ? LIMIT 1")
        .get(idemKey) as { response_json?: string } | undefined;
      if (cached?.response_json) {
        const parsedOrder = parseJsonSafe<OrderLead | null>(
          cached.response_json,
          null
        );
        if (parsedOrder?.id) {
          const cachedPhone = normalizePhoneKey(parsedOrder.customerPhone);
          const draftPhone = normalizePhoneKey(draft.customerPhone);
          if (
            !cachedPhone ||
            cachedPhone !== draftPhone ||
            parsedOrder.serviceId !== draft.serviceId ||
            parsedOrder.quantity !== draft.quantity
          ) {
            throw new IdempotencyConflictError();
          }
          return {
            order: parsedOrder,
            outboxEventId: null,
            idempotentReplay: true,
          };
        }
      }
    }

    // 1. Atomic stock verification & decrement
    if (
      options?.enforceStock !== false &&
      Array.isArray(draft.items) &&
      draft.items.length > 0
    ) {
      const requestedByProd = new Map<string, { qty: number; title: string }>();
      for (const item of draft.items) {
        if (item.kind !== "product") continue;
        const prev = requestedByProd.get(item.itemId);
        requestedByProd.set(item.itemId, {
          qty: (prev?.qty ?? 0) + Math.max(1, Math.round(item.quantity)),
          title: item.title,
        });
      }

      for (const [prodId, req] of requestedByProd.entries()) {
        const prodRow = db
          .prepare(
            "SELECT id, title, stock_qty, in_stock FROM products WHERE id = ? LIMIT 1"
          )
          .get(prodId) as
          | {
              id?: string;
              title?: string;
              stock_qty?: number | null;
              in_stock?: number;
            }
          | undefined;
        if (prodRow?.id) {
          if (prodRow.stock_qty !== null && prodRow.stock_qty !== undefined) {
            const avail = Math.max(0, Number(prodRow.stock_qty));
            if (avail < req.qty) {
              throw new StockConflictError(
                prodId,
                prodRow.title || req.title,
                avail
              );
            }
          } else if (prodRow.in_stock === 0) {
            throw new StockConflictError(prodId, prodRow.title || req.title, 0);
          }
        }
      }

      const decStmt = db.prepare(
        `UPDATE products
         SET stock_qty = CASE WHEN stock_qty IS NOT NULL THEN MAX(0, stock_qty - ?) ELSE NULL END,
             in_stock = CASE WHEN stock_qty IS NOT NULL AND stock_qty - ? <= 0 THEN 0 ELSE in_stock END
         WHERE id = ? AND stock_qty IS NOT NULL`
      );
      for (const [prodId, req] of requestedByProd.entries()) {
        decStmt.run(req.qty, req.qty, prodId);
      }
    }

    // 2. Server-verified loyalty bonus redemption (max 30% of payable total)
    const phoneNorm = normalizePhoneKey(draft.customerPhone);
    let bonusSpent = 0;
    let finalTotal = Math.max(0, Math.round(draft.estimatedTotal));
    const requestedBonus =
      typeof options?.spendBonusPoints === "number" &&
      Number.isFinite(options.spendBonusPoints)
        ? Math.max(0, Math.floor(options.spendBonusPoints))
        : 0;

    if (requestedBonus > 0) {
      if (!phoneNorm || options?.authenticatedPhoneNormalized !== phoneNorm) {
        throw new BonusUnauthorizedError();
      }
      const balRow = db
        .prepare(
          "SELECT COALESCE(SUM(delta), 0) AS bal FROM loyalty_ledger WHERE phone_normalized = ?"
        )
        .get(phoneNorm) as { bal?: number } | undefined;
      const balance = Math.max(0, Math.floor(Number(balRow?.bal ?? 0)));
      const maxByOrderCap = Math.floor(finalTotal * 0.3);
      bonusSpent = Math.min(balance, maxByOrderCap, requestedBonus);
      finalTotal = Math.max(0, finalTotal - bonusSpent);
    }

    // 3. Monotonic ORD-XXXX assignment
    const idRows = db.prepare("SELECT id FROM orders").all() as Array<{
      id: string;
    }>;
    let maxNumber = 1041;
    for (const r of idRows) {
      const m = /^ORD-(\d+)$/.exec(r.id);
      if (m) {
        const parsed = Number.parseInt(m[1], 10);
        if (Number.isFinite(parsed) && parsed > maxNumber) {
          maxNumber = parsed;
        }
      }
    }

    const assignedId =
      draft.id && /^ORD-\d{1,8}$/.test(draft.id)
        ? draft.id
        : `ORD-${maxNumber + 1}`;
    const maxSeqRow = db
      .prepare("SELECT COALESCE(MAX(seq), 0) AS maxSeq FROM orders")
      .get() as { maxSeq?: number } | undefined;
    const nextSeq = Number(maxSeqRow?.maxSeq ?? 0) + 1;

    const fullOrder: OrderLead = {
      ...draft,
      id: assignedId,
      estimatedTotal: finalTotal,
      ...(bonusSpent > 0 ? { bonusSpent } : {}),
      statusUpdatedAt: draft.statusUpdatedAt ?? draft.createdAt,
      statusHistory:
        draft.statusHistory && draft.statusHistory.length > 0
          ? draft.statusHistory
          : [{ status: draft.status, at: draft.createdAt }],
    };

    insertOrderRowsTx(db, fullOrder, nextSeq);

    if (bonusSpent > 0 && phoneNorm) {
      db.prepare(
        `INSERT INTO loyalty_ledger (id, phone_normalized, order_id, delta, reason, created_at)
         VALUES (?, ?, ?, ?, 'order_spend', ?)`
      ).run(
        `loy-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
        phoneNorm,
        assignedId,
        -bonusSpent,
        fullOrder.createdAt
      );
    }

    // 4. Transactional Outbox event
    const outboxEventId = `out-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    db.prepare(
      `INSERT INTO event_outbox (id, topic, order_id, payload_json, status, attempts, created_at)
       VALUES (?, 'order.created', ?, ?, 'pending', 0, ?)`
    ).run(
      outboxEventId,
      assignedId,
      JSON.stringify({
        orderId: assignedId,
        estimatedTotal: fullOrder.estimatedTotal,
        quantity: fullOrder.quantity,
      }),
      fullOrder.createdAt
    );

    if (idemKey) {
      db.prepare(
        `INSERT INTO idempotency_keys (key, order_id, response_json, created_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(key) DO NOTHING`
      ).run(idemKey, assignedId, JSON.stringify(fullOrder), nowMs);
    }

    return { order: fullOrder, outboxEventId, idempotentReplay: false };
  });
}

/**
 * Atomically inserts a new order (e.g., manual hall orders from /admin) without requiring stock decrement.
 */
export async function insertOrder(
  draft: Omit<OrderLead, "id"> & { id?: string }
): Promise<OrderLead> {
  const { order } = await insertOrderAtomic(draft, { enforceStock: false });
  return order;
}

function hydrateSingleOrderSync(db: DatabaseSync, orderId: string): OrderLead | null {
  const row = db
    .prepare("SELECT * FROM orders WHERE UPPER(id) = UPPER(?) LIMIT 1")
    .get(orderId) as RawOrderRow | undefined;
  if (!row) return null;

  const itemRows = db
    .prepare("SELECT * FROM order_items WHERE order_id = ? ORDER BY position ASC")
    .all(row.id) as unknown as RawOrderItemRow[];
  const histRows = db
    .prepare("SELECT * FROM order_status_history WHERE order_id = ? ORDER BY id ASC")
    .all(row.id) as unknown as RawHistoryRow[];

  const itemsMap = new Map<string, OrderLineItem[]>();
  if (itemRows.length > 0) {
    itemsMap.set(
      row.id,
      itemRows.map((r) => ({
        kind: r.kind === "product" ? "product" : "service",
        itemId: r.item_id,
        title: r.title,
        variantMode: r.variant_mode ?? undefined,
        variantId: r.variant_id ?? undefined,
        variantLabel: r.variant_label,
        quantity: r.quantity,
        unitPrice: r.unit_price,
        lineTotal: r.line_total,
        wholesaleApplied: r.wholesale_applied === 1,
        customText: r.custom_text ?? undefined,
        customPhotoName: r.custom_photo_name ?? undefined,
        customPhotoDataUrl: r.custom_photo_data_url ?? undefined,
        originalPhotoId: r.original_photo_id ?? undefined,
      }))
    );
  }

  const histMap = new Map<string, OrderStatusHistoryEntry[]>();
  if (histRows.length > 0) {
    histMap.set(
      row.id,
      histRows.map((h) => ({ status: h.status, at: h.at }))
    );
  }

  return hydrateOrderRows(row, itemsMap, histMap);
}

/**
 * Performs indexed order status lookup verifying both exact Order ID and last 4 phone digits.
 */
export async function findOrderByIdAndPhoneLast4(
  orderId: string,
  phoneLast4: string
): Promise<OrderLead | null> {
  const db = getSqliteDb();
  const row = db
    .prepare(
      "SELECT id FROM orders WHERE UPPER(id) = UPPER(?) AND phone_last4 = ? LIMIT 1"
    )
    .get(orderId, phoneLast4) as { id?: string } | undefined;

  if (!row?.id) return null;
  return hydrateSingleOrderSync(db, row.id);
}

/**
 * Atomically updates an order's production status and/or workshop comment,
 * appending status history, issuing single-grant loyalty cashback when transitioned to 'done',
 * and logging an outbox event inside the same transaction.
 */
export async function updateOrderStatusAndComment(
  orderId: string,
  patch: { status?: OrderStatus; comment?: string }
): Promise<OrderLead | null> {
  const db = getSqliteDb();
  return withWriteTransaction(db, () => {
    const existing = db
      .prepare(
        "SELECT id, status, comment, estimated_total, phone_normalized, bonus_earned FROM orders WHERE UPPER(id) = UPPER(?) LIMIT 1"
      )
      .get(orderId) as
      | {
          id: string;
          status: OrderStatus;
          comment: string | null;
          estimated_total: number;
          phone_normalized: string;
          bonus_earned?: number;
        }
      | undefined;
    if (!existing) return null;

    const nextStatus = patch.status ?? existing.status;
    const nextComment =
      patch.comment !== undefined
        ? patch.comment.trim() || null
        : existing.comment;
    const nowIso = new Date().toISOString();

    if (nextStatus !== existing.status) {
      db.prepare(
        "UPDATE orders SET status = ?, status_updated_at = ?, comment = ? WHERE id = ?"
      ).run(nextStatus, nowIso, nextComment, existing.id);
      db.prepare(
        "INSERT INTO order_status_history (order_id, status, at) VALUES (?, ?, ?)"
      ).run(existing.id, nextStatus, nowIso);

      db.prepare(
        `INSERT INTO event_outbox (id, topic, order_id, payload_json, status, attempts, created_at, processed_at)
         VALUES (?, 'order.status_changed', ?, ?, 'sent', 1, ?, ?)`
      ).run(
        `out-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
        existing.id,
        JSON.stringify({ from: existing.status, to: nextStatus }),
        nowIso,
        nowIso
      );

      // Revoke earned loyalty cashback if an admin moves a completed order back out of 'done'
      if (existing.status === "done" && nextStatus !== "done") {
        db.prepare(
          "DELETE FROM loyalty_ledger WHERE order_id = ? AND reason = 'order_earn'"
        ).run(existing.id);
        db.prepare("UPDATE orders SET bonus_earned = 0 WHERE id = ?").run(
          existing.id
        );
      }

      // Award loyalty cashback ONCE upon completion ('done')
      if (
        nextStatus === "done" &&
        existing.phone_normalized &&
        existing.estimated_total > 0 &&
        (existing.status !== "done" || Number(existing.bonus_earned ?? 0) === 0)
      ) {
        const spentRow = db
          .prepare(
            "SELECT COALESCE(SUM(estimated_total), 0) AS totalSpent FROM orders WHERE phone_normalized = ? AND status = 'done'"
          )
          .get(existing.phone_normalized) as { totalSpent?: number } | undefined;
        const { cashbackPercent } = computeTierFromSpentSync(
          Number(spentRow?.totalSpent ?? 0)
        );
        const earned = Math.max(
          10,
          Math.round(existing.estimated_total * (cashbackPercent / 100))
        );

        const ins = db
          .prepare(
            `INSERT OR IGNORE INTO loyalty_ledger (id, phone_normalized, order_id, delta, reason, created_at)
             VALUES (?, ?, ?, ?, 'order_earn', ?)`
          )
          .run(
            `loy-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
            existing.phone_normalized,
            existing.id,
            earned,
            nowIso
          );

        if (Number(ins.changes) > 0) {
          db.prepare("UPDATE orders SET bonus_earned = ? WHERE id = ?").run(
            earned,
            existing.id
          );
        }
      }
    } else if (patch.comment !== undefined) {
      db.prepare("UPDATE orders SET comment = ? WHERE id = ?").run(
        nextComment,
        existing.id
      );
    }

    return hydrateSingleOrderSync(db, existing.id);
  });
}

/**
 * Deletes an order (cascading to order_items and order_status_history),
 * atomically restoring reserved product stock_qty and refunding any spent bonuses.
 */
export async function deleteOrderById(orderId: string): Promise<boolean> {
  const db = getSqliteDb();
  return withWriteTransaction(db, () => {
    const existing = db
      .prepare(
        "SELECT id, status, phone_normalized, bonus_spent FROM orders WHERE UPPER(id) = UPPER(?) LIMIT 1"
      )
      .get(orderId) as
      | {
          id: string;
          status: OrderStatus;
          phone_normalized: string;
          bonus_spent?: number;
        }
      | undefined;

    if (!existing) return false;

    if (existing.status !== "done") {
      const items = db
        .prepare(
          "SELECT item_id, quantity FROM order_items WHERE order_id = ? AND kind = 'product'"
        )
        .all(existing.id) as Array<{ item_id: string; quantity: number }>;
      const restockStmt = db.prepare(
        `UPDATE products
         SET stock_qty = stock_qty + ?,
             in_stock = 1
         WHERE id = ? AND stock_qty IS NOT NULL`
      );
      for (const item of items) {
        restockStmt.run(Math.max(1, item.quantity), item.item_id);
      }
    }

    // Revoke any earned cashback points if a completed ('done') order is deleted
    db.prepare(
      "DELETE FROM loyalty_ledger WHERE order_id = ? AND reason = 'order_earn'"
    ).run(existing.id);

    const spent = Number(existing.bonus_spent ?? 0);
    if (spent > 0 && existing.phone_normalized) {
      db.prepare(
        `INSERT OR IGNORE INTO loyalty_ledger (id, phone_normalized, order_id, delta, reason, created_at)
         VALUES (?, ?, ?, ?, 'order_refund', ?)`
      ).run(
        `loy-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
        existing.phone_normalized,
        existing.id,
        spent,
        new Date().toISOString()
      );
    }

    const res = db.prepare("DELETE FROM orders WHERE id = ?").run(existing.id);
    return Number(res.changes) > 0;
  });
}

export async function updateSettings(
  settings: ShopSettings
): Promise<ShopSettings> {
  const db = getSqliteDb();
  withWriteTransaction(db, () => {
    writeSettingsTx(db, settings);
  });
  return settings;
}

export async function replaceServices(
  services: ServiceItem[]
): Promise<ServiceItem[]> {
  const db = getSqliteDb();
  withWriteTransaction(db, () => {
    replaceServicesTx(db, services);
  });
  return services;
}

export async function replaceProducts(
  products: ProductItem[]
): Promise<ProductItem[]> {
  const db = getSqliteDb();
  withWriteTransaction(db, () => {
    replaceProductsTx(db, products);
  });
  return products;
}

export async function replacePortfolio(
  portfolio: PortfolioItem[]
): Promise<PortfolioItem[]> {
  const db = getSqliteDb();
  withWriteTransaction(db, () => {
    replacePortfolioTx(db, portfolio);
  });
  return portfolio;
}

/**
 * Replaces the published customer reviews collection in SQLite transactionally.
 */
export async function replaceReviews(
  reviews: CustomerReview[]
): Promise<CustomerReview[]> {
  const db = getSqliteDb();
  withWriteTransaction(db, () => {
    replaceReviewsTx(db, reviews);
  });
  return reviews;
}

/**
 * Replaces the official social channels collection in SQLite transactionally.
 */
export async function replaceSocials(
  socials: SocialChannel[]
): Promise<SocialChannel[]> {
  const db = getSqliteDb();
  withWriteTransaction(db, () => {
    replaceSocialsTx(db, socials);
  });
  return socials;
}

export async function replacePromos(promos: PromoCode[]): Promise<PromoCode[]> {
  const db = getSqliteDb();
  withWriteTransaction(db, () => {
    replacePromosTx(db, promos);
  });
  return promos;
}

export async function replaceOrders(orders: OrderLead[]): Promise<OrderLead[]> {
  const db = getSqliteDb();
  withWriteTransaction(db, () => {
    replaceOrdersTx(db, orders);
  });
  return orders;
}

export async function findPromoByCode(
  code: string
): Promise<PromoCode | null> {
  const db = getSqliteDb();
  const row = db
    .prepare("SELECT * FROM promos WHERE UPPER(code) = UPPER(?) LIMIT 1")
    .get(code) as
    | {
        id: string;
        code: string;
        label: string;
        discount_type: "percent" | "fixed";
        value: number;
        min_order_total: number;
        active: number;
      }
    | undefined;
  if (!row) return null;
  return {
    id: row.id,
    code: row.code,
    label: row.label,
    discountType: row.discount_type === "fixed" ? "fixed" : "percent",
    value: row.value,
    minOrderTotal: row.min_order_total,
    active: row.active === 1,
  };
}

/**
 * Appends a single administrative or security audit event in O(1) without rewriting the store.
 */
export async function appendAuditLogRow(
  action: string,
  ipMask: string,
  detail: string
): Promise<AuditEvent> {
  const db = getSqliteDb();
  const event: AuditEvent = {
    id: `aud-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
    at: new Date().toISOString(),
    action: action.slice(0, 40) || "event",
    ipMask: ipMask.slice(0, 32) || "ip:unknown",
    detail: detail.slice(0, 140),
  };

  withWriteTransaction(db, () => {
    const maxRow = db
      .prepare("SELECT COALESCE(MAX(seq), 0) AS maxSeq FROM audit_log")
      .get() as { maxSeq?: number } | undefined;
    const nextSeq = Number(maxRow?.maxSeq ?? 0) + 1;

    db.prepare(
      "INSERT INTO audit_log (id, seq, at, action, ip_mask, detail) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(
      event.id,
      nextSeq,
      event.at,
      event.action,
      event.ipMask,
      event.detail
    );

    db.exec(
      "DELETE FROM audit_log WHERE seq NOT IN (SELECT seq FROM audit_log ORDER BY seq DESC LIMIT 100)"
    );
  });

  return event;
}

/**
 * Reports SQLite engine status, WAL file sizes, migration metadata, and table row counts.
 */
export async function getDatabaseDiagnostics(): Promise<DatabaseDiagnostics> {
  const db = getSqliteDb();
  const dbPath = resolveSqlitePath();

  const verRow = db.prepare("SELECT sqlite_version() AS v").get() as
    | { v?: string }
    | undefined;
  const modeRow = db.prepare("PRAGMA journal_mode").get() as
    | { journal_mode?: string }
    | undefined;
  const metaRows = db.prepare("SELECT key, value FROM meta").all() as Array<{
    key: string;
    value: string;
  }>;
  const metaMap = new Map(metaRows.map((m) => [m.key, m.value]));

  const countOf = (table: string): number => {
    const r = db.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get() as
      | { c?: number }
      | undefined;
    return Number(r?.c ?? 0);
  };

  let dbBytes = 0;
  let walBytes = 0;
  try {
    dbBytes = (await fs.stat(/*turbopackIgnore: true*/ dbPath)).size;
  } catch {
    // Ignore stat error
  }
  try {
    walBytes = (await fs.stat(/*turbopackIgnore: true*/ `${dbPath}-wal`)).size;
  } catch {
    // WAL absent when checkpointed cleanly
  }

  return {
    engine: "sqlite-wal",
    sqliteVersion: String(verRow?.v ?? "3"),
    journalMode: String(modeRow?.journal_mode ?? "wal"),
    schemaVersion: metaMap.get("schema_version") ?? "2",
    fileName: path.basename(dbPath),
    dbBytes,
    walBytes,
    migratedFromJson: metaMap.get("migrated_from_json") ?? null,
    migratedAt: metaMap.get("migrated_at") ?? null,
    counts: {
      services: countOf("services"),
      products: countOf("products"),
      portfolio: countOf("portfolio"),
      orders: countOf("orders"),
      promos: countOf("promos"),
      auditLog: countOf("audit_log"),
    },
  };
}

/**
 * Creates a transactionally consistent online SQLite snapshot via VACUUM INTO.
 */
export async function createSqliteBackupSnapshot(): Promise<{
  buffer: Buffer;
  filename: string;
}> {
  const db = getSqliteDb();
  const stamp = new Date().toISOString().slice(0, 10);
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "pochta-bak-"));
  await fs.chmod(tmpDir, 0o700);
  const tmpFile = path.join(tmpDir, "snapshot.sqlite");
  const escapedPath = tmpFile.replace(/'/g, "''");

  try {
    db.exec(`VACUUM INTO '${escapedPath}'`);
    await fs.chmod(tmpFile, 0o600);
    const buffer = await fs.readFile(tmpFile);
    return {
      buffer,
      filename: `pochta-radosti-${stamp}.sqlite`,
    };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

interface RawStaffRow {
  id: string;
  login: string;
  name: string;
  role: string;
  password_hash: string;
  active: number;
  token_version?: number;
  created_at: string;
}

function normalizeAdminRoleValue(raw: string): AdminRole {
  return raw === "owner" || raw === "master" || raw === "cashier"
    ? raw
    : "cashier";
}

function mapStaffRow(row: RawStaffRow): StaffMember {
  return {
    id: row.id,
    login: row.login,
    name: row.name,
    role: normalizeAdminRoleValue(row.role),
    active: row.active === 1,
    createdAt: row.created_at,
  };
}

/**
 * Returns a persistent 256-bit random HMAC secret stored in SQLite meta (never derived from password).
 */
export function getOrInitDbSessionSecretSync(): string {
  const db = getSqliteDb();
  const row = db
    .prepare("SELECT value FROM meta WHERE key = 'session_hmac_secret' LIMIT 1")
    .get() as { value?: string } | undefined;
  if (row?.value && row.value.length >= 64) {
    return row.value;
  }
  const fresh = crypto.randomBytes(32).toString("hex");
  withWriteTransaction(db, () => {
    db.prepare(
      `INSERT INTO meta (key, value) VALUES ('session_hmac_secret', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    ).run(fresh);
  });
  return fresh;
}

/**
 * Reads optional owner scrypt password hash and current owner token version from SQLite meta.
 */
export function getOwnerPasswordStateSync(): {
  passwordHash: string | null;
  tokenVersion: number;
} {
  const db = getSqliteDb();
  const rows = db
    .prepare(
      "SELECT key, value FROM meta WHERE key IN ('owner_password_hash', 'owner_token_version')"
    )
    .all() as Array<{ key: string; value: string }>;

  let passwordHash: string | null = null;
  let tokenVersion = 1;
  for (const r of rows) {
    if (r.key === "owner_password_hash" && r.value.startsWith("scrypt$")) {
      passwordHash = r.value;
    } else if (r.key === "owner_token_version") {
      const parsed = Number.parseInt(r.value, 10);
      if (Number.isFinite(parsed) && parsed >= 1) {
        tokenVersion = parsed;
      }
    }
  }
  return { passwordHash, tokenVersion };
}

/**
 * Rotates the studio owner's password in SQLite (scrypt) and increments owner_token_version,
 * immediately invalidating any previously issued owner session cookies across other devices.
 */
export async function setOwnerPassword(newPassword: string): Promise<number> {
  const db = getSqliteDb();
  const nextHash = hashPasswordScrypt(newPassword);

  return withWriteTransaction(db, () => {
    const currentTvRow = db
      .prepare("SELECT value FROM meta WHERE key = 'owner_token_version' LIMIT 1")
      .get() as { value?: string } | undefined;
    const prevTv = Number.parseInt(currentTvRow?.value ?? "1", 10);
    const nextTv = (Number.isFinite(prevTv) && prevTv >= 1 ? prevTv : 1) + 1;

    const upsert = db.prepare(
      `INSERT INTO meta (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    );
    upsert.run("owner_password_hash", nextHash);
    upsert.run("owner_token_version", String(nextTv));
    return nextTv;
  });
}

/**
 * Persists a revoked JWT/HMAC session token ID (jti) in SQLite until its expiration timestamp.
 */
export function revokeTokenJtiSync(jti: string, exp: number): void {
  if (!jti || !Number.isFinite(exp)) return;
  const now = Date.now();
  if (exp <= now) return;
  const db = getSqliteDb();
  withWriteTransaction(db, () => {
    db.prepare("DELETE FROM revoked_tokens WHERE exp <= ?").run(now);
    db.prepare(
      `INSERT INTO revoked_tokens (jti, exp) VALUES (?, ?)
       ON CONFLICT(jti) DO UPDATE SET exp = excluded.exp`
    ).run(jti, Math.ceil(exp));
  });
}

/**
 * Checks whether a session token ID (jti) has been revoked in SQLite (survives server restarts).
 */
export function isTokenJtiRevokedSync(jti: string): boolean {
  if (!jti) return true;
  const db = getSqliteDb();
  const row = db
    .prepare("SELECT exp FROM revoked_tokens WHERE jti = ? LIMIT 1")
    .get(jti) as { exp?: number } | undefined;
  if (!row || typeof row.exp !== "number") return false;
  if (row.exp <= Date.now()) {
    try {
      db.prepare("DELETE FROM revoked_tokens WHERE jti = ?").run(jti);
    } catch {
      // Ignore opportunistic cleanup failure
    }
    return false;
  }
  return true;
}

/**
 * Synchronously validates a non-owner staff session against live SQLite state
 * (active = 1 and matching token_version) so disabling/deleting/rotating revokes immediately.
 */
export function verifyActiveStaffSessionSync(
  login: string,
  tokenVersion?: number
): AdminActor | null {
  const cleanLogin = login.trim().toLowerCase();
  if (!cleanLogin) return null;
  const db = getSqliteDb();
  const row = db
    .prepare(
      "SELECT id, login, name, role, '' AS password_hash, active, token_version, created_at FROM staff_users WHERE LOWER(login) = LOWER(?) LIMIT 1"
    )
    .get(cleanLogin) as RawStaffRow | undefined;

  if (!row || row.active !== 1) return null;
  const expectedTv = Number(row.token_version ?? 1);
  if ((tokenVersion ?? 1) !== expectedTv) return null;

  return {
    role: normalizeAdminRoleValue(row.role),
    login: row.login,
    name: row.name,
  };
}

export function getStaffTokenVersionSync(login: string): number {
  const cleanLogin = login.trim().toLowerCase();
  if (!cleanLogin) return 1;
  const db = getSqliteDb();
  const row = db
    .prepare(
      "SELECT token_version FROM staff_users WHERE LOWER(login) = LOWER(?) LIMIT 1"
    )
    .get(cleanLogin) as { token_version?: number } | undefined;
  return Number(row?.token_version ?? 1);
}

/**
 * Lists all staff accounts without ever returning password hashes.
 */
export async function listStaffMembers(): Promise<StaffMember[]> {
  const db = getSqliteDb();
  const rows = db
    .prepare(
      "SELECT id, login, name, role, '' AS password_hash, active, token_version, created_at FROM staff_users ORDER BY created_at DESC"
    )
    .all() as unknown as RawStaffRow[];
  return rows.map(mapStaffRow);
}

/**
 * Authenticates an active staff user by login and scrypt password hash.
 */
export async function authenticateStaffMember(
  login: string,
  password: string
): Promise<(AdminActor & { tokenVersion: number }) | null> {
  const cleanLogin = login.trim().toLowerCase();
  if (!cleanLogin || !password) return null;

  const db = getSqliteDb();
  const row = db
    .prepare(
      "SELECT id, login, name, role, password_hash, active, token_version, created_at FROM staff_users WHERE LOWER(login) = LOWER(?) LIMIT 1"
    )
    .get(cleanLogin) as RawStaffRow | undefined;

  if (!row || row.active !== 1) return null;
  if (!verifyPasswordScrypt(password, row.password_hash)) return null;

  return {
    role: normalizeAdminRoleValue(row.role),
    login: row.login,
    name: row.name,
    tokenVersion: Number(row.token_version ?? 1),
  };
}

/**
 * Creates a new staff account in SQLite with scrypt password hashing.
 */
export async function createStaffMember(input: {
  login: string;
  name: string;
  role: AdminRole;
  password: string;
}): Promise<StaffMember> {
  const db = getSqliteDb();
  const cleanLogin = input.login.trim().toLowerCase();
  const existing = db
    .prepare("SELECT id FROM staff_users WHERE LOWER(login) = LOWER(?) LIMIT 1")
    .get(cleanLogin) as { id?: string } | undefined;

  if (existing?.id) {
    throw new Error("Сотрудник с таким логином уже существует.");
  }

  const member: StaffMember = {
    id: `stf-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
    login: cleanLogin,
    name: input.name.trim(),
    role: input.role,
    active: true,
    createdAt: new Date().toISOString(),
  };
  const passwordHash = hashPasswordScrypt(input.password);

  withWriteTransaction(db, () => {
    db.prepare(
      `INSERT INTO staff_users (id, login, name, role, password_hash, active, token_version, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
    ).run(
      member.id,
      member.login,
      member.name,
      member.role,
      passwordHash,
      1,
      member.createdAt
    );
  });

  return member;
}

/**
 * Updates a staff account's name, role, active state, or password.
 * Increments token_version whenever role, active status, or password changes.
 */
export async function updateStaffMember(
  id: string,
  patch: { name?: string; role?: AdminRole; active?: boolean; password?: string }
): Promise<StaffMember | null> {
  const db = getSqliteDb();
  return withWriteTransaction(db, () => {
    const existing = db
      .prepare("SELECT * FROM staff_users WHERE id = ? LIMIT 1")
      .get(id) as RawStaffRow | undefined;
    if (!existing) return null;

    const existingRole = normalizeAdminRoleValue(existing.role);
    const nextName =
      patch.name !== undefined && patch.name.trim().length > 0
        ? patch.name.trim()
        : existing.name;
    const nextRole = patch.role ?? existingRole;
    const nextActive =
      patch.active !== undefined ? (patch.active ? 1 : 0) : existing.active;
    const passwordRotated = Boolean(patch.password && patch.password.length > 0);
    const nextHash = passwordRotated
      ? hashPasswordScrypt(patch.password!)
      : existing.password_hash;

    const securityChanged =
      nextRole !== existingRole ||
      nextActive !== existing.active ||
      passwordRotated;
    const nextTokenVersion =
      Number(existing.token_version ?? 1) + (securityChanged ? 1 : 0);

    db.prepare(
      "UPDATE staff_users SET name = ?, role = ?, active = ?, password_hash = ?, token_version = ? WHERE id = ?"
    ).run(nextName, nextRole, nextActive, nextHash, nextTokenVersion, id);

    return {
      id: existing.id,
      login: existing.login,
      name: nextName,
      role: nextRole,
      active: nextActive === 1,
      createdAt: existing.created_at,
    };
  });
}

/**
 * Deletes a staff account from SQLite by ID.
 */
export async function deleteStaffMember(id: string): Promise<boolean> {
  const db = getSqliteDb();
  return withWriteTransaction(db, () => {
    const res = db.prepare("DELETE FROM staff_users WHERE id = ?").run(id);
    return Number(res.changes) > 0;
  });
}

function hydrateOrdersWhereSync(
  db: DatabaseSync,
  orderRows: RawOrderRow[]
): OrderLead[] {
  if (orderRows.length === 0) return [];
  const itemRows = db
    .prepare("SELECT * FROM order_items ORDER BY order_id, position ASC")
    .all() as unknown as RawOrderItemRow[];
  const histRows = db
    .prepare("SELECT * FROM order_status_history ORDER BY id ASC")
    .all() as unknown as RawHistoryRow[];

  const orderIdSet = new Set(orderRows.map((o) => o.id));
  const itemsByOrder = new Map<string, OrderLineItem[]>();
  for (const r of itemRows) {
    if (!orderIdSet.has(r.order_id)) continue;
    const arr = itemsByOrder.get(r.order_id) ?? [];
    arr.push({
      kind: r.kind === "product" ? "product" : "service",
      itemId: r.item_id,
      title: r.title,
      variantMode: r.variant_mode ?? undefined,
      variantId: r.variant_id ?? undefined,
      variantLabel: r.variant_label,
      quantity: r.quantity,
      unitPrice: r.unit_price,
      lineTotal: r.line_total,
      wholesaleApplied: r.wholesale_applied === 1,
      customText: r.custom_text ?? undefined,
      customPhotoName: r.custom_photo_name ?? undefined,
      customPhotoDataUrl: r.custom_photo_data_url ?? undefined,
      originalPhotoId: r.original_photo_id ?? undefined,
    });
    itemsByOrder.set(r.order_id, arr);
  }

  const historyByOrder = new Map<string, OrderStatusHistoryEntry[]>();
  for (const h of histRows) {
    if (!orderIdSet.has(h.order_id)) continue;
    const arr = historyByOrder.get(h.order_id) ?? [];
    arr.push({ status: h.status, at: h.at });
    historyByOrder.set(h.order_id, arr);
  }

  return orderRows.map((row) =>
    hydrateOrderRows(row, itemsByOrder, historyByOrder)
  );
}

/**
 * Returns all orders matching a normalized customer phone key, newest first.
 */
export async function findOrdersByPhoneNormalized(
  phoneNormalized: string
): Promise<OrderLead[]> {
  const db = getSqliteDb();
  const rows = db
    .prepare("SELECT * FROM orders WHERE phone_normalized = ? ORDER BY seq DESC")
    .all(phoneNormalized) as unknown as RawOrderRow[];
  return hydrateOrdersWhereSync(db, rows);
}

/**
 * Verifies a customer by normalized phone + any owned Order ID and upserts their profile.
 */
export async function verifyCustomerByPhoneAndOrder(
  phoneNormalized: string,
  orderId: string,
  displayNameHint?: string
): Promise<{ displayName: string; phoneLast4: string } | null> {
  if (!phoneNormalized || !orderId) return null;
  const db = getSqliteDb();
  const orderRow = db
    .prepare(
      "SELECT customer_name, phone_last4 FROM orders WHERE UPPER(id) = UPPER(?) AND phone_normalized = ? LIMIT 1"
    )
    .get(orderId, phoneNormalized) as
    | { customer_name?: string; phone_last4?: string }
    | undefined;

  if (!orderRow?.phone_last4) return null;

  const fallbackFirstName =
    (displayNameHint?.trim() || orderRow.customer_name?.trim() || "Покупатель")
      .split(/\s+/)[0]
      .slice(0, 40) || "Покупатель";
  const nowIso = new Date().toISOString();

  return withWriteTransaction(db, () => {
    const existingProfile = db
      .prepare(
        "SELECT display_name FROM customer_profiles WHERE phone_normalized = ? LIMIT 1"
      )
      .get(phoneNormalized) as { display_name?: string } | undefined;

    const resolvedName = existingProfile?.display_name || fallbackFirstName;

    db.prepare(
      `INSERT INTO customer_profiles (phone_normalized, phone_last4, display_name, pin_hash, created_at, updated_at)
       VALUES (?, ?, ?, NULL, ?, ?)
       ON CONFLICT(phone_normalized) DO UPDATE SET
         phone_last4 = excluded.phone_last4,
         updated_at = excluded.updated_at`
    ).run(
      phoneNormalized,
      orderRow.phone_last4!,
      resolvedName,
      nowIso,
      nowIso
    );

    return {
      displayName: resolvedName,
      phoneLast4: orderRow.phone_last4!,
    };
  });
}

/**
 * Authenticates a returning customer with a 4-digit PIN, or registers a new profile PIN
 * ONLY when no unprotected existing order history exists for that phone (prevents takeover).
 */
export async function authenticateOrRegisterCustomerPin(
  phoneNormalized: string,
  pin: string,
  displayNameHint?: string
): Promise<
  | { ok: true; displayName: string; phoneLast4: string; created: boolean }
  | {
      ok: false;
      status: 401 | 403;
      code: "WRONG_PIN" | "ORDER_REQUIRED";
      error: string;
    }
> {
  const db = getSqliteDb();
  const phoneLast4 = phoneNormalized.slice(-4);
  const nowIso = new Date().toISOString();

  return withWriteTransaction(db, () => {
    const profile = db
      .prepare(
        "SELECT display_name, phone_last4, pin_hash FROM customer_profiles WHERE phone_normalized = ? LIMIT 1"
      )
      .get(phoneNormalized) as
      | { display_name: string; phone_last4: string; pin_hash: string | null }
      | undefined;

    if (profile?.pin_hash) {
      if (!verifyPasswordScrypt(pin, profile.pin_hash)) {
        return {
          ok: false,
          status: 401,
          code: "WRONG_PIN",
          error: "Неверный PIN-код личного кабинета.",
        };
      }
      db.prepare(
        "UPDATE customer_profiles SET updated_at = ? WHERE phone_normalized = ?"
      ).run(nowIso, phoneNormalized);
      return {
        ok: true,
        displayName: profile.display_name,
        phoneLast4: profile.phone_last4,
        created: false,
      };
    }

    const ordersCountRow = db
      .prepare(
        "SELECT COUNT(*) AS c FROM orders WHERE phone_normalized = ?"
      )
      .get(phoneNormalized) as { c?: number } | undefined;

    if (Number(ordersCountRow?.c ?? 0) > 0) {
      return {
        ok: false,
        status: 403,
        code: "ORDER_REQUIRED",
        error:
          "Для этого номера уже есть заказы. Сначала войдите по номеру любого вашего заказа (ORD-...), чтобы установить PIN-код.",
      };
    }

    const displayName =
      (displayNameHint?.trim() || profile?.display_name || "Покупатель")
        .split(/\s+/)[0]
        .slice(0, 40) || "Покупатель";
    const pinHash = hashPasswordScrypt(pin);

    db.prepare(
      `INSERT INTO customer_profiles (phone_normalized, phone_last4, display_name, pin_hash, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(phone_normalized) DO UPDATE SET
         pin_hash = excluded.pin_hash,
         display_name = excluded.display_name,
         updated_at = excluded.updated_at`
    ).run(phoneNormalized, phoneLast4, displayName, pinHash, nowIso, nowIso);

    return {
      ok: true,
      displayName,
      phoneLast4,
      created: true,
    };
  });
}

/**
 * Sets or rotates a verified customer's 4-digit cabinet PIN code and increments
 * token_version so older 30-day session cookies are invalidated immediately.
 */
export async function setCustomerProfilePin(
  phoneNormalized: string,
  pin: string,
  displayNameHint?: string
): Promise<number> {
  const db = getSqliteDb();
  const phoneLast4 = phoneNormalized.slice(-4);
  const nowIso = new Date().toISOString();
  const pinHash = hashPasswordScrypt(pin);
  const safeName =
    (displayNameHint?.trim() || "Покупатель").split(/\s+/)[0].slice(0, 40) ||
    "Покупатель";

  return withWriteTransaction(db, () => {
    const existing = db
      .prepare(
        "SELECT token_version FROM customer_profiles WHERE phone_normalized = ? LIMIT 1"
      )
      .get(phoneNormalized) as { token_version?: number } | undefined;
    const prevTv = Number(existing?.token_version ?? 1);
    const nextTv = (Number.isFinite(prevTv) && prevTv >= 1 ? prevTv : 1) + 1;

    db.prepare(
      `INSERT INTO customer_profiles (phone_normalized, phone_last4, display_name, pin_hash, token_version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(phone_normalized) DO UPDATE SET
         pin_hash = excluded.pin_hash,
         token_version = excluded.token_version,
         updated_at = excluded.updated_at`
    ).run(phoneNormalized, phoneLast4, safeName, pinHash, nextTv, nowIso, nowIso);
    return nextTv;
  });
}

/**
 * Reads the current customer cabinet token_version synchronously for session validation.
 */
export function getCustomerTokenVersionSync(phoneNormalized: string): number {
  if (!phoneNormalized) return 1;
  const db = getSqliteDb();
  const row = db
    .prepare(
      "SELECT token_version FROM customer_profiles WHERE phone_normalized = ? LIMIT 1"
    )
    .get(phoneNormalized) as { token_version?: number } | undefined;
  const parsed = Number(row?.token_version ?? 1);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : 1;
}

/**
 * Lightweight catalog reader returning only products and services (no orders or photos).
 */
export async function readCatalogItemsOnly(): Promise<{
  products: ProductItem[];
  services: ServiceItem[];
}> {
  if (process.env.GITHUB_PAGES === "1") {
    const seed = cloneInitialDb();
    return { products: seed.products, services: seed.services };
  }
  const db = getSqliteDb();
  const serviceRows = db
    .prepare("SELECT * FROM services ORDER BY sort_order ASC")
    .all() as Array<{
    id: string;
    title: string;
    short_label: string;
    category: ServiceCategory;
    price_order: number;
    price_stock: number | null;
    price_display: string;
    turnaround: string;
    description: string;
    specs_json: string;
    variants_json: string | null;
    badge: string | null;
    featured: number;
    active: number;
    wholesale_eligible: number;
    mockup_type: string;
    image_url: string;
  }>;
  const services: ServiceItem[] = serviceRows.map((r) => {
    const variants = parseJsonSafe<CatalogVariant[] | undefined>(
      r.variants_json,
      undefined
    );
    return {
      id: r.id,
      title: r.title,
      shortLabel: r.short_label,
      category: r.category,
      priceOrder: r.price_order,
      priceStock: r.price_stock,
      priceDisplay: r.price_display,
      turnaround: r.turnaround,
      description: r.description,
      specs: parseJsonSafe<ServiceSpec[]>(r.specs_json, []),
      ...(variants && variants.length > 0 ? { variants } : {}),
      badge: r.badge,
      featured: r.featured === 1,
      active: r.active === 1,
      wholesaleEligible: r.wholesale_eligible === 1,
      mockupType: r.mockup_type,
      imageUrl: r.image_url,
    };
  });
  const productRows = db
    .prepare("SELECT * FROM products ORDER BY sort_order ASC")
    .all() as Array<{
    id: string;
    title: string;
    short_label: string;
    category: ProductCategory;
    price_display: string;
    in_stock: number;
    stock_qty?: number | null;
    description: string;
    variants_json: string | null;
    badge: string | null;
    image_url: string;
  }>;
  const products: ProductItem[] = productRows.map((r) => {
    const variants = parseJsonSafe<CatalogVariant[] | undefined>(
      r.variants_json,
      undefined
    );
    const hasStockQty = r.stock_qty !== null && r.stock_qty !== undefined;
    return {
      id: r.id,
      title: r.title,
      shortLabel: r.short_label,
      category: r.category,
      priceDisplay: r.price_display,
      inStock: hasStockQty && Number(r.stock_qty) <= 0 ? false : r.in_stock === 1,
      ...(hasStockQty ? { stockQty: Number(r.stock_qty) } : {}),
      description: r.description,
      ...(variants && variants.length > 0 ? { variants } : {}),
      badge: r.badge,
      imageUrl: r.image_url,
    };
  });
  return { products, services };
}

/**
 * Returns whether the customer has set a cabinet PIN code and their display name.
 */
export async function getCustomerProfileSummary(
  phoneNormalized: string
): Promise<{ hasPin: boolean; displayName: string }> {
  const db = getSqliteDb();
  const row = db
    .prepare(
      "SELECT display_name, pin_hash FROM customer_profiles WHERE phone_normalized = ? LIMIT 1"
    )
    .get(phoneNormalized) as
    | { display_name?: string; pin_hash?: string | null }
    | undefined;

  return {
    hasPin: Boolean(row?.pin_hash),
    displayName: row?.display_name || "Покупатель",
  };
}

/**
 * Lists saved cloud mockup drafts owned by a customer phone number (up to 12).
 */
export async function listCustomerDrafts(
  phoneNormalized: string
): Promise<CustomerCloudDraft[]> {
  const db = getSqliteDb();
  const rows = db
    .prepare(
      `SELECT id, title, service_id, service_label, custom_text, customization_json, created_at, updated_at
       FROM customer_drafts
       WHERE phone_normalized = ?
       ORDER BY updated_at DESC
       LIMIT 12`
    )
    .all(phoneNormalized) as Array<{
    id: string;
    title: string;
    service_id: string | null;
    service_label: string;
    custom_text: string;
    customization_json: string;
    created_at: string;
    updated_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    serviceId: r.service_id ?? undefined,
    serviceLabel: r.service_label,
    customText: r.custom_text,
    customizationJson: r.customization_json,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

/**
 * Saves or updates a cloud mockup draft for the authenticated customer (capped at 12 per phone).
 */
export async function saveCustomerDraft(
  phoneNormalized: string,
  input: {
    id?: string;
    title: string;
    serviceId?: string;
    serviceLabel: string;
    customText: string;
    customizationJson: string;
  }
): Promise<CustomerCloudDraft> {
  const db = getSqliteDb();
  const nowIso = new Date().toISOString();

  return withWriteTransaction(db, () => {
    const candidateId =
      input.id && /^[a-zA-Z0-9_-]{4,64}$/.test(input.id)
        ? input.id
        : undefined;

    if (candidateId) {
      const existing = db
        .prepare(
          "SELECT id, created_at FROM customer_drafts WHERE id = ? AND phone_normalized = ? LIMIT 1"
        )
        .get(candidateId, phoneNormalized) as
        | { id?: string; created_at?: string }
        | undefined;

      if (existing?.id) {
        db.prepare(
          `UPDATE customer_drafts
           SET title = ?, service_id = ?, service_label = ?, custom_text = ?, customization_json = ?, updated_at = ?
           WHERE id = ? AND phone_normalized = ?`
        ).run(
          input.title,
          input.serviceId ?? null,
          input.serviceLabel,
          input.customText,
          input.customizationJson,
          nowIso,
          existing.id,
          phoneNormalized
        );

        return {
          id: existing.id,
          title: input.title,
          serviceId: input.serviceId,
          serviceLabel: input.serviceLabel,
          customText: input.customText,
          customizationJson: input.customizationJson,
          createdAt: existing.created_at ?? nowIso,
          updatedAt: nowIso,
        };
      }
    }

    const newId =
      candidateId ??
      `draft-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;

    db.prepare(
      `INSERT INTO customer_drafts (
        id, phone_normalized, title, service_id, service_label, custom_text, customization_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      newId,
      phoneNormalized,
      input.title,
      input.serviceId ?? null,
      input.serviceLabel,
      input.customText,
      input.customizationJson,
      nowIso,
      nowIso
    );

    db.prepare(
      `DELETE FROM customer_drafts
       WHERE phone_normalized = ?
         AND id NOT IN (
           SELECT id FROM customer_drafts
           WHERE phone_normalized = ?
           ORDER BY updated_at DESC
           LIMIT 12
         )`
    ).run(phoneNormalized, phoneNormalized);

    return {
      id: newId,
      title: input.title,
      serviceId: input.serviceId,
      serviceLabel: input.serviceLabel,
      customText: input.customText,
      customizationJson: input.customizationJson,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  });
}

/**
 * Deletes a single customer-owned cloud mockup draft from SQLite.
 */
export async function deleteCustomerDraft(
  phoneNormalized: string,
  draftId: string
): Promise<boolean> {
  const db = getSqliteDb();
  return withWriteTransaction(db, () => {
    const res = db
      .prepare(
        "DELETE FROM customer_drafts WHERE id = ? AND phone_normalized = ?"
      )
      .run(draftId, phoneNormalized);
    return Number(res.changes) > 0;
  });
}

/**
 * Verifies a customer's existing 4-digit PIN code against customer_profiles.pin_hash.
 */
export async function verifyCustomerPin(
  phoneNormalized: string,
  candidatePin: string
): Promise<boolean> {
  if (!phoneNormalized || !/^\d{4}$/.test(candidatePin)) return false;
  const db = getSqliteDb();
  const row = db
    .prepare(
      "SELECT pin_hash FROM customer_profiles WHERE phone_normalized = ? LIMIT 1"
    )
    .get(phoneNormalized) as { pin_hash?: string | null } | undefined;
  if (!row?.pin_hash) return false;
  return verifyPasswordScrypt(candidatePin, row.pin_hash);
}

/**
 * Counts how many saved orders exist for a normalized customer phone number.
 */
export async function countOrdersByPhoneNormalized(
  phoneNormalized: string
): Promise<number> {
  if (!phoneNormalized) return 0;
  const db = getSqliteDb();
  const row = db
    .prepare("SELECT COUNT(*) AS c FROM orders WHERE phone_normalized = ?")
    .get(phoneNormalized) as { c?: number } | undefined;
  return Number(row?.c ?? 0);
}

/**
 * Collects every originalPhotoId referenced across orders, order_items, and customer_drafts
 * so orphan cleanup never deletes active print originals or saved cloud mockup drafts.
 */
export async function listAllReferencedUploadIds(): Promise<Set<string>> {
  const db = getSqliteDb();
  const ids = new Set<string>();

  const orderRows = db
    .prepare(
      "SELECT original_photo_id FROM orders WHERE original_photo_id IS NOT NULL AND original_photo_id != ''"
    )
    .all() as Array<{ original_photo_id?: string | null }>;
  for (const r of orderRows) {
    if (r.original_photo_id) ids.add(r.original_photo_id);
  }

  const itemRows = db
    .prepare(
      "SELECT original_photo_id FROM order_items WHERE original_photo_id IS NOT NULL AND original_photo_id != ''"
    )
    .all() as Array<{ original_photo_id?: string | null }>;
  for (const r of itemRows) {
    if (r.original_photo_id) ids.add(r.original_photo_id);
  }

  const draftRows = db
    .prepare("SELECT customization_json FROM customer_drafts")
    .all() as Array<{ customization_json?: string | null }>;
  for (const d of draftRows) {
    if (!d.customization_json) continue;
    const parsed = parseJsonSafe<{ originalPhotoId?: unknown } | null>(
      d.customization_json,
      null
    );
    if (
      parsed &&
      typeof parsed.originalPhotoId === "string" &&
      parsed.originalPhotoId.trim().length > 0
    ) {
      ids.add(parsed.originalPhotoId.trim());
    }
  }

  const cartRows = db
    .prepare("SELECT cart_json FROM customer_carts")
    .all() as Array<{ cart_json?: string | null }>;
  for (const c of cartRows) {
    if (!c.cart_json) continue;
    const parsedItems = parseJsonSafe<Array<{ originalPhotoId?: unknown }>>(
      c.cart_json,
      []
    );
    if (!Array.isArray(parsedItems)) continue;
    for (const item of parsedItems) {
      if (
        item &&
        typeof item.originalPhotoId === "string" &&
        item.originalPhotoId.trim().length > 0
      ) {
        ids.add(item.originalPhotoId.trim());
      }
    }
  }

  return ids;
}

/**
 * Lightweight SQLite connectivity & schema version check for /api/health.
 */
export function checkDatabaseHealth(): { ok: boolean; schemaVersion: string } {
  const db = getSqliteDb();
  const row = db
    .prepare("SELECT value FROM meta WHERE key = 'schema_version' LIMIT 1")
    .get() as { value?: string } | undefined;
  const settingsRow = db
    .prepare("SELECT COUNT(*) AS c FROM settings")
    .get() as { c?: number } | undefined;
  return {
    ok: Boolean(row?.value) && Number(settingsRow?.c ?? 0) >= 1,
    schemaVersion: row?.value ?? "4",
  };
}

/**
 * Lists failed or pending Transactional Outbox order-created events eligible for retry.
 */
export async function listRetryableOutboxEvents(
  limit = 20
): Promise<OutboxEventRow[]> {
  const safeLimit = Math.max(1, Math.min(50, Math.round(limit)));
  const db = getSqliteDb();
  const rows = db
    .prepare(
      `SELECT id, topic, order_id, status, attempts, last_error, created_at, processed_at
       FROM event_outbox
       WHERE status IN ('failed', 'pending') AND topic = 'order.created' AND order_id IS NOT NULL
       ORDER BY created_at ASC
       LIMIT ?`
    )
    .all(safeLimit) as Array<{
    id: string;
    topic: string;
    order_id: string | null;
    status: OutboxEventRow["status"];
    attempts: number;
    last_error: string | null;
    created_at: string;
    processed_at: string | null;
  }>;
  return rows.map((r) => ({
    id: r.id,
    topic: r.topic,
    orderId: r.order_id ?? undefined,
    status: r.status,
    attempts: Number(r.attempts ?? 0),
    lastError: r.last_error ?? undefined,
    createdAt: r.created_at,
    processedAt: r.processed_at ?? undefined,
  }));
}

/**
 * Updates Transactional Outbox delivery status after async Telegram/webhook dispatch.
 */
export async function markOutboxEventStatus(
  eventId: string,
  status: "sent" | "skipped" | "failed",
  lastError?: string
): Promise<void> {
  if (!eventId) return;
  const db = getSqliteDb();
  const nowIso = new Date().toISOString();
  withWriteTransaction(db, () => {
    db.prepare(
      `UPDATE event_outbox
       SET status = ?,
           attempts = attempts + 1,
           last_error = ?,
           processed_at = ?
       WHERE id = ?`
    ).run(status, lastError ? lastError.slice(0, 240) : null, nowIso, eventId);
  });
}

export async function getOutboxEventById(
  eventId: string
): Promise<OutboxEventRow | null> {
  const db = getSqliteDb();
  const row = db
    .prepare("SELECT * FROM event_outbox WHERE id = ? LIMIT 1")
    .get(eventId) as
    | {
        id: string;
        topic: string;
        order_id: string | null;
        status: OutboxEventRow["status"];
        attempts: number;
        last_error: string | null;
        created_at: string;
        processed_at: string | null;
      }
    | undefined;
  if (!row) return null;
  return {
    id: row.id,
    topic: row.topic,
    orderId: row.order_id ?? undefined,
    status: row.status,
    attempts: Number(row.attempts ?? 0),
    lastError: row.last_error ?? undefined,
    createdAt: row.created_at,
    processedAt: row.processed_at ?? undefined,
  };
}

export async function getOrderByIdInternal(
  orderId: string
): Promise<OrderLead | null> {
  const db = getSqliteDb();
  return hydrateSingleOrderSync(db, orderId);
}

/**
 * Computes a customer's live bonus balance, tier (5% / 7% / 10%), and recent ledger entries.
 */
export async function getCustomerLoyaltySummary(
  phoneNormalized: string
): Promise<LoyaltySummary> {
  const db = getSqliteDb();
  const balRow = db
    .prepare(
      "SELECT COALESCE(SUM(delta), 0) AS bal FROM loyalty_ledger WHERE phone_normalized = ?"
    )
    .get(phoneNormalized) as { bal?: number } | undefined;
  const spentRow = db
    .prepare(
      "SELECT COALESCE(SUM(estimated_total), 0) AS spent FROM orders WHERE phone_normalized = ? AND status = 'done'"
    )
    .get(phoneNormalized) as { spent?: number } | undefined;
  const histRows = db
    .prepare(
      "SELECT id, order_id, delta, reason, created_at FROM loyalty_ledger WHERE phone_normalized = ? ORDER BY created_at DESC LIMIT 20"
    )
    .all(phoneNormalized) as Array<{
    id: string;
    order_id: string | null;
    delta: number;
    reason: LoyaltyEntry["reason"];
    created_at: string;
  }>;

  const balance = Math.max(0, Math.floor(Number(balRow?.bal ?? 0)));
  const totalSpentRub = Math.max(0, Math.floor(Number(spentRow?.spent ?? 0)));
  const tierMeta = computeTierFromSpentSync(totalSpentRub);

  return {
    balance,
    totalSpentRub,
    ...tierMeta,
    history: histRows.map((h) => ({
      id: h.id,
      orderId: h.order_id ?? undefined,
      delta: h.delta,
      reason: h.reason,
      createdAt: h.created_at,
    })),
  };
}

/**
 * Returns true if the authenticated customer has at least one order containing targetId.
 */
export async function hasCustomerPurchasedItem(
  phoneNormalized: string,
  targetId: string
): Promise<boolean> {
  if (!phoneNormalized || !targetId) return false;
  const db = getSqliteDb();
  const direct = db
    .prepare(
      "SELECT 1 AS found FROM orders WHERE phone_normalized = ? AND service_id = ? AND status = 'done' LIMIT 1"
    )
    .get(phoneNormalized, targetId) as { found?: number } | undefined;
  if (direct?.found) return true;

  const line = db
    .prepare(
      `SELECT 1 AS found
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE o.phone_normalized = ? AND oi.item_id = ? AND o.status = 'done'
       LIMIT 1`
    )
    .get(phoneNormalized, targetId) as { found?: number } | undefined;
  return Boolean(line?.found);
}

/**
 * Adds a customer request to the stock waitlist ("Уведомить о поступлении").
 */
export async function addStockWaitlistEntry(input: {
  productId: string;
  productTitle: string;
  customerName: string;
  contact: string;
}): Promise<StockWaitlistEntry> {
  const db = getSqliteDb();
  const entry: StockWaitlistEntry = {
    id: `wl-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
    productId: input.productId,
    productTitle: input.productTitle,
    customerName: input.customerName,
    contact: input.contact,
    createdAt: new Date().toISOString(),
    notified: false,
  };

  withWriteTransaction(db, () => {
    db.prepare(
      `INSERT INTO stock_waitlist (id, product_id, product_title, customer_name, contact, created_at, notified)
       VALUES (?, ?, ?, ?, ?, ?, 0)`
    ).run(
      entry.id,
      entry.productId,
      entry.productTitle,
      entry.customerName,
      entry.contact,
      entry.createdAt
    );
  });

  return entry;
}

export async function listStockWaitlist(): Promise<StockWaitlistEntry[]> {
  const db = getSqliteDb();
  const rows = db
    .prepare("SELECT * FROM stock_waitlist ORDER BY notified ASC, created_at DESC LIMIT 200")
    .all() as Array<{
    id: string;
    product_id: string;
    product_title: string;
    customer_name: string;
    contact: string;
    created_at: string;
    notified: number;
  }>;
  return rows.map((r) => ({
    id: r.id,
    productId: r.product_id,
    productTitle: r.product_title,
    customerName: r.customer_name,
    contact: r.contact,
    createdAt: r.created_at,
    notified: r.notified === 1,
  }));
}

export async function markWaitlistNotified(
  id: string,
  notified: boolean
): Promise<boolean> {
  const db = getSqliteDb();
  return withWriteTransaction(db, () => {
    const res = db
      .prepare("UPDATE stock_waitlist SET notified = ? WHERE id = ?")
      .run(notified ? 1 : 0, id);
    return Number(res.changes) > 0;
  });
}

export async function deleteWaitlistEntry(id: string): Promise<boolean> {
  const db = getSqliteDb();
  return withWriteTransaction(db, () => {
    const res = db.prepare("DELETE FROM stock_waitlist WHERE id = ?").run(id);
    return Number(res.changes) > 0;
  });
}

function mapReviewRow(r: {
  id: string;
  target_kind: string;
  target_id: string;
  author_name: string;
  rating: number;
  pros: string | null;
  cons: string | null;
  text: string;
  verified_purchase: number;
  status: string;
  admin_reply: string | null;
  created_at: string;
}): ItemReview {
  return {
    id: r.id,
    targetKind: r.target_kind === "product" ? "product" : "service",
    targetId: r.target_id,
    authorName: r.author_name,
    rating: Math.max(1, Math.min(5, Number(r.rating) || 5)),
    pros: r.pros ?? undefined,
    cons: r.cons ?? undefined,
    text: r.text,
    verifiedPurchase: r.verified_purchase === 1,
    status:
      r.status === "published" || r.status === "rejected" ? r.status : "pending",
    adminReply: r.admin_reply ?? undefined,
    createdAt: r.created_at,
  };
}

function mapQuestionRow(r: {
  id: string;
  target_kind: string;
  target_id: string;
  author_name: string;
  question: string;
  answer: string | null;
  answered_at: string | null;
  status: string;
  created_at: string;
}): ItemQuestion {
  return {
    id: r.id,
    targetKind: r.target_kind === "product" ? "product" : "service",
    targetId: r.target_id,
    authorName: r.author_name,
    question: r.question,
    answer: r.answer ?? undefined,
    answeredAt: r.answered_at ?? undefined,
    status:
      r.status === "published" || r.status === "rejected" ? r.status : "pending",
    createdAt: r.created_at,
  };
}

/**
 * Returns published reviews, Q&A, and rating histogram for a product/service PDP.
 */
export async function getPublicItemEngagement(
  kind: "product" | "service",
  targetId: string
): Promise<{
  ratingStats: ItemRatingStats;
  reviews: ItemReview[];
  questions: ItemQuestion[];
}> {
  if (process.env.GITHUB_PAGES === "1") {
    return {
      ratingStats: {
        average: 0,
        count: 0,
        distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      },
      reviews: [],
      questions: [],
    };
  }
  const db = getSqliteDb();
  const revRows = db
    .prepare(
      `SELECT * FROM item_reviews
       WHERE target_kind = ? AND target_id = ? AND status = 'published'
       ORDER BY created_at DESC LIMIT 50`
    )
    .all(kind, targetId) as Array<Parameters<typeof mapReviewRow>[0]>;
  const qRows = db
    .prepare(
      `SELECT * FROM item_questions
       WHERE target_kind = ? AND target_id = ? AND status = 'published'
       ORDER BY created_at DESC LIMIT 50`
    )
    .all(kind, targetId) as Array<Parameters<typeof mapQuestionRow>[0]>;

  const reviews = revRows.map(mapReviewRow);
  const questions = qRows.map(mapQuestionRow);
  const distribution: Record<1 | 2 | 3 | 4 | 5, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
  };
  let sum = 0;
  for (const rev of reviews) {
    const r = Math.max(1, Math.min(5, Math.round(rev.rating))) as 1 | 2 | 3 | 4 | 5;
    distribution[r] += 1;
    sum += r;
  }

  return {
    ratingStats: {
      average: reviews.length > 0 ? Math.round((sum / reviews.length) * 10) / 10 : 0,
      count: reviews.length,
      distribution,
    },
    reviews,
    questions,
  };
}

export async function createItemReview(input: {
  targetKind: "product" | "service";
  targetId: string;
  authorName: string;
  rating: number;
  pros?: string;
  cons?: string;
  text: string;
  verifiedPurchase: boolean;
  status: "pending" | "published";
}): Promise<ItemReview> {
  const db = getSqliteDb();
  const review: ItemReview = {
    id: `irev-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
    targetKind: input.targetKind,
    targetId: input.targetId,
    authorName: input.authorName,
    rating: Math.max(1, Math.min(5, Math.round(input.rating))),
    pros: input.pros || undefined,
    cons: input.cons || undefined,
    text: input.text,
    verifiedPurchase: input.verifiedPurchase,
    status: input.status,
    createdAt: new Date().toISOString(),
  };

  withWriteTransaction(db, () => {
    db.prepare(
      `INSERT INTO item_reviews (
        id, target_kind, target_id, author_name, rating, pros, cons, text,
        verified_purchase, status, admin_reply, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`
    ).run(
      review.id,
      review.targetKind,
      review.targetId,
      review.authorName,
      review.rating,
      review.pros ?? null,
      review.cons ?? null,
      review.text,
      review.verifiedPurchase ? 1 : 0,
      review.status,
      review.createdAt
    );
  });

  return review;
}

export async function createItemQuestion(input: {
  targetKind: "product" | "service";
  targetId: string;
  authorName: string;
  question: string;
}): Promise<ItemQuestion> {
  const db = getSqliteDb();
  const question: ItemQuestion = {
    id: `iq-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
    targetKind: input.targetKind,
    targetId: input.targetId,
    authorName: input.authorName,
    question: input.question,
    status: "pending",
    createdAt: new Date().toISOString(),
  };

  withWriteTransaction(db, () => {
    db.prepare(
      `INSERT INTO item_questions (
        id, target_kind, target_id, author_name, question, answer, answered_at, status, created_at
      ) VALUES (?, ?, ?, ?, ?, NULL, NULL, 'pending', ?)`
    ).run(
      question.id,
      question.targetKind,
      question.targetId,
      question.authorName,
      question.question,
      question.createdAt
    );
  });

  return question;
}

export async function listAllEngagementForAdmin(): Promise<{
  reviews: ItemReview[];
  questions: ItemQuestion[];
}> {
  const db = getSqliteDb();
  const revRows = db
    .prepare(
      `SELECT * FROM item_reviews
       ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'published' THEN 1 ELSE 2 END, created_at DESC
       LIMIT 250`
    )
    .all() as Array<Parameters<typeof mapReviewRow>[0]>;
  const qRows = db
    .prepare(
      `SELECT * FROM item_questions
       ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'published' THEN 1 ELSE 2 END, created_at DESC
       LIMIT 250`
    )
    .all() as Array<Parameters<typeof mapQuestionRow>[0]>;

  return {
    reviews: revRows.map(mapReviewRow),
    questions: qRows.map(mapQuestionRow),
  };
}

export async function moderateItemReview(
  id: string,
  patch: { status?: "pending" | "published" | "rejected"; adminReply?: string }
): Promise<ItemReview | null> {
  const db = getSqliteDb();
  return withWriteTransaction(db, () => {
    const existing = db
      .prepare("SELECT * FROM item_reviews WHERE id = ? LIMIT 1")
      .get(id) as Parameters<typeof mapReviewRow>[0] | undefined;
    if (!existing) return null;

    const nextStatus = patch.status ?? existing.status;
    const nextReply =
      patch.adminReply !== undefined
        ? patch.adminReply.trim() || null
        : existing.admin_reply;
    db.prepare("UPDATE item_reviews SET status = ?, admin_reply = ? WHERE id = ?").run(
      nextStatus,
      nextReply,
      id
    );

    const updated = db
      .prepare("SELECT * FROM item_reviews WHERE id = ? LIMIT 1")
      .get(id) as Parameters<typeof mapReviewRow>[0] | undefined;
    return updated ? mapReviewRow(updated) : null;
  });
}

export async function deleteItemReview(id: string): Promise<boolean> {
  const db = getSqliteDb();
  return withWriteTransaction(db, () => {
    const res = db.prepare("DELETE FROM item_reviews WHERE id = ?").run(id);
    return Number(res.changes) > 0;
  });
}

export async function answerItemQuestion(
  id: string,
  patch: { answer?: string; status?: "pending" | "published" | "rejected" }
): Promise<ItemQuestion | null> {
  const db = getSqliteDb();
  return withWriteTransaction(db, () => {
    const existing = db
      .prepare("SELECT * FROM item_questions WHERE id = ? LIMIT 1")
      .get(id) as Parameters<typeof mapQuestionRow>[0] | undefined;
    if (!existing) return null;

    const cleanAnswer =
      patch.answer !== undefined
        ? patch.answer.trim() || null
        : existing.answer;
    const nextStatus =
      patch.status ??
      (cleanAnswer && cleanAnswer.length > 0 ? "published" : existing.status);
    const answeredAt =
      cleanAnswer && cleanAnswer !== existing.answer
        ? new Date().toISOString()
        : existing.answered_at;

    db.prepare(
      "UPDATE item_questions SET answer = ?, answered_at = ?, status = ? WHERE id = ?"
    ).run(cleanAnswer, answeredAt, nextStatus, id);

    const updated = db
      .prepare("SELECT * FROM item_questions WHERE id = ? LIMIT 1")
      .get(id) as Parameters<typeof mapQuestionRow>[0] | undefined;
    return updated ? mapQuestionRow(updated) : null;
  });
}

export async function deleteItemQuestion(id: string): Promise<boolean> {
  const db = getSqliteDb();
  return withWriteTransaction(db, () => {
    const res = db.prepare("DELETE FROM item_questions WHERE id = ?").run(id);
    return Number(res.changes) > 0;
  });
}

/**
 * Persists and retrieves cross-device cart & favorites JSON for an authenticated customer.
 */
export async function getCustomerCloudCart(
  phoneNormalized: string
): Promise<{ itemsJson: string; favoritesJson: string; updatedAt: string | null }> {
  const db = getSqliteDb();
  const row = db
    .prepare(
      "SELECT cart_json, favorites_json, updated_at FROM customer_carts WHERE phone_normalized = ? LIMIT 1"
    )
    .get(phoneNormalized) as
    | { cart_json?: string; favorites_json?: string; updated_at?: string }
    | undefined;
  return {
    itemsJson: row?.cart_json ?? "[]",
    favoritesJson: row?.favorites_json ?? "[]",
    updatedAt: row?.updated_at ?? null,
  };
}

export async function saveCustomerCloudCart(
  phoneNormalized: string,
  itemsJson: string,
  favoritesJson: string
): Promise<string> {
  const db = getSqliteDb();
  const nowIso = new Date().toISOString();
  withWriteTransaction(db, () => {
    db.prepare(
      `INSERT INTO customer_carts (phone_normalized, cart_json, favorites_json, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(phone_normalized) DO UPDATE SET
         cart_json = excluded.cart_json,
         favorites_json = excluded.favorites_json,
         updated_at = excluded.updated_at`
    ).run(phoneNormalized, itemsJson, favoritesJson, nowIso);
  });
  return nowIso;
}

/**
 * Records an anonymous storefront analytics event (funnel / search telemetry).
 */
export async function recordAnalyticsEvent(input: {
  eventType: "view_item" | "add_to_cart" | "begin_checkout" | "search";
  itemKind?: string;
  itemId?: string;
  itemTitle?: string;
  queryText?: string;
  resultsCount?: number;
  valueRub?: number;
  sessionHash: string;
}): Promise<void> {
  const db = getSqliteDb();
  const nowIso = new Date().toISOString();
  const cutoffIso = new Date(Date.now() - 90 * 86_400_000).toISOString();
  withWriteTransaction(db, () => {
    db.prepare(
      `INSERT INTO analytics_events (
        event_type, item_kind, item_id, item_title, query_text, results_count, value_rub, session_hash, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      input.eventType,
      input.itemKind ?? null,
      input.itemId ?? null,
      input.itemTitle ?? null,
      input.queryText ?? null,
      typeof input.resultsCount === "number" ? input.resultsCount : null,
      typeof input.valueRub === "number" ? input.valueRub : null,
      input.sessionHash,
      nowIso
    );
    // Keep table bounded to last 90 days
    if (Math.random() < 0.05) {
      db.prepare("DELETE FROM analytics_events WHERE created_at < ?").run(
        cutoffIso
      );
    }
  });
}

/**
 * Computes co-purchase counts for complementary item recommendations from SQLite order_items.
 */
export async function getCoPurchaseCountsForItem(
  targetId: string
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (!targetId || process.env.GITHUB_PAGES === "1") return counts;
  const db = getSqliteDb();
  const rows = db
    .prepare(
      `SELECT oi2.item_id AS peer_id, COUNT(*) AS hits
       FROM order_items oi1
       JOIN order_items oi2 ON oi1.order_id = oi2.order_id
       WHERE oi1.item_id = ? AND oi2.item_id != ? AND oi2.kind = 'product'
       GROUP BY oi2.item_id
       ORDER BY hits DESC
       LIMIT 16`
    )
    .all(targetId, targetId) as Array<{ peer_id: string; hits: number }>;

  for (const r of rows) {
    counts.set(r.peer_id, Number(r.hits ?? 0));
  }
  return counts;
}

export interface AdminAnalyticsReport {
  days: number;
  funnel: {
    views: number;
    addToCart: number;
    beginCheckout: number;
    orders: number;
    viewToCartPct: number;
    cartToCheckoutPct: number;
    checkoutToOrderPct: number;
    totalConversionPct: number;
  };
  dailyRevenue: Array<{
    date: string;
    label: string;
    ordersCount: number;
    revenueRub: number;
  }>;
  topViewed: Array<{
    itemKind: string;
    itemId: string;
    itemTitle: string;
    views: number;
  }>;
  topOrdered: Array<{
    itemId: string;
    title: string;
    units: number;
    revenueRub: number;
  }>;
  topSearches: Array<{
    queryText: string;
    searches: number;
    avgResults: number;
  }>;
  zeroResultSearches: Array<{
    queryText: string;
    searches: number;
    lastAt: string;
  }>;
  promoPerformance: Array<{
    code: string;
    ordersCount: number;
    discountTotalRub: number;
    revenueTotalRub: number;
  }>;
  loyaltyEconomy: {
    totalEarned: number;
    totalSpent: number;
    totalRefunded: number;
    activeLiability: number;
  };
  lowStockProducts: Array<{
    id: string;
    title: string;
    stockQty: number;
    inStock: boolean;
  }>;
  waitlist: StockWaitlistEntry[];
  outbox: OutboxEventRow[];
}

/**
 * Generates owner-only e-commerce business intelligence report across funnel, revenue,
 * search demand, zero-result queries, promo ROI, loyalty liabilities, stock, waitlist, and outbox.
 */
export async function getAdminAnalyticsReport(
  days = 14
): Promise<AdminAnalyticsReport> {
  const safeDays = Math.max(7, Math.min(60, Math.round(days)));
  const db = getSqliteDb();
  const sinceIso = new Date(Date.now() - safeDays * 86_400_000).toISOString();

  const eventCountOf = (eventType: string): number => {
    const r = db
      .prepare(
        "SELECT COUNT(*) AS c FROM analytics_events WHERE event_type = ? AND created_at >= ?"
      )
      .get(eventType, sinceIso) as { c?: number } | undefined;
    return Number(r?.c ?? 0);
  };

  const views = eventCountOf("view_item");
  const addToCart = eventCountOf("add_to_cart");
  const beginCheckout = eventCountOf("begin_checkout");
  const ordCountRow = db
    .prepare("SELECT COUNT(*) AS c FROM orders WHERE created_at >= ?")
    .get(sinceIso) as { c?: number } | undefined;
  const ordersCount = Number(ordCountRow?.c ?? 0);

  const pct = (num: number, den: number) =>
    den > 0 ? Math.min(100, Math.round((num / den) * 1000) / 10) : 0;

  // Daily revenue for the last `safeDays` days
  const allRecentOrders = db
    .prepare(
      "SELECT created_at, estimated_total FROM orders WHERE created_at >= ? ORDER BY created_at ASC"
    )
    .all(sinceIso) as Array<{ created_at: string; estimated_total: number }>;

  const dayMap = new Map<string, { ordersCount: number; revenueRub: number }>();
  for (let d = safeDays - 1; d >= 0; d--) {
    const dt = new Date(Date.now() - d * 86_400_000);
    const key = dt.toISOString().slice(0, 10);
    dayMap.set(key, { ordersCount: 0, revenueRub: 0 });
  }
  for (const ord of allRecentOrders) {
    const key = ord.created_at.slice(0, 10);
    const slot = dayMap.get(key);
    if (slot) {
      slot.ordersCount += 1;
      slot.revenueRub += Number(ord.estimated_total ?? 0);
    }
  }
  const dailyRevenue = Array.from(dayMap.entries()).map(([date, val]) => ({
    date,
    label: `${date.slice(8, 10)}.${date.slice(5, 7)}`,
    ordersCount: val.ordersCount,
    revenueRub: val.revenueRub,
  }));

  const topViewedRows = db
    .prepare(
      `SELECT COALESCE(item_kind, 'product') AS item_kind, item_id, COALESCE(MAX(item_title), item_id) AS item_title, COUNT(*) AS views
       FROM analytics_events
       WHERE event_type = 'view_item' AND item_id IS NOT NULL AND created_at >= ?
       GROUP BY item_kind, item_id
       ORDER BY views DESC LIMIT 8`
    )
    .all(sinceIso) as Array<{
    item_kind: string;
    item_id: string;
    item_title: string;
    views: number;
  }>;

  const topOrderedRows = db
    .prepare(
      `SELECT item_id, MAX(title) AS title, SUM(quantity) AS units, SUM(line_total) AS revenue_rub
       FROM order_items
       GROUP BY item_id
       ORDER BY units DESC, revenue_rub DESC
       LIMIT 8`
    )
    .all() as Array<{
    item_id: string;
    title: string;
    units: number;
    revenue_rub: number;
  }>;

  const topSearchRows = db
    .prepare(
      `SELECT LOWER(TRIM(query_text)) AS q, COUNT(*) AS searches, ROUND(AVG(COALESCE(results_count, 0)), 1) AS avg_results
       FROM analytics_events
       WHERE event_type = 'search' AND query_text IS NOT NULL AND LENGTH(TRIM(query_text)) >= 2 AND created_at >= ?
       GROUP BY LOWER(TRIM(query_text))
       ORDER BY searches DESC
       LIMIT 10`
    )
    .all(sinceIso) as Array<{ q: string; searches: number; avg_results: number }>;

  const zeroSearchRows = db
    .prepare(
      `SELECT LOWER(TRIM(query_text)) AS q, COUNT(*) AS searches, MAX(created_at) AS last_at
       FROM analytics_events
       WHERE event_type = 'search' AND COALESCE(results_count, 0) = 0 AND query_text IS NOT NULL AND LENGTH(TRIM(query_text)) >= 2 AND created_at >= ?
       GROUP BY LOWER(TRIM(query_text))
       ORDER BY searches DESC, last_at DESC
       LIMIT 10`
    )
    .all(sinceIso) as Array<{ q: string; searches: number; last_at: string }>;

  const promoRows = db
    .prepare(
      `SELECT UPPER(promo_code) AS code, COUNT(*) AS orders_count,
              COALESCE(SUM(promo_discount), 0) AS discount_total,
              COALESCE(SUM(estimated_total), 0) AS revenue_total
       FROM orders
       WHERE promo_code IS NOT NULL AND promo_code != ''
       GROUP BY UPPER(promo_code)
       ORDER BY revenue_total DESC`
    )
    .all() as Array<{
    code: string;
    orders_count: number;
    discount_total: number;
    revenue_total: number;
  }>;

  const loyaltyRows = db
    .prepare("SELECT reason, COALESCE(SUM(delta), 0) AS total FROM loyalty_ledger GROUP BY reason")
    .all() as Array<{ reason: string; total: number }>;
  let totalEarned = 0;
  let totalSpent = 0;
  let totalRefunded = 0;
  for (const r of loyaltyRows) {
    if (r.reason === "order_earn" || r.reason === "manual") {
      totalEarned += Number(r.total ?? 0);
    } else if (r.reason === "order_spend") {
      totalSpent += Math.abs(Number(r.total ?? 0));
    } else if (r.reason === "order_refund") {
      totalRefunded += Number(r.total ?? 0);
    }
  }
  const activeLiability = Math.max(0, totalEarned + totalRefunded - totalSpent);

  const lowStockRows = db
    .prepare(
      `SELECT id, title, COALESCE(stock_qty, 0) AS stock_qty, in_stock
       FROM products
       WHERE (stock_qty IS NOT NULL AND stock_qty <= 5) OR in_stock = 0
       ORDER BY stock_qty ASC, sort_order ASC`
    )
    .all() as Array<{
    id: string;
    title: string;
    stock_qty: number;
    in_stock: number;
  }>;

  const outboxRows = db
    .prepare("SELECT * FROM event_outbox ORDER BY created_at DESC LIMIT 30")
    .all() as Array<{
    id: string;
    topic: string;
    order_id: string | null;
    status: OutboxEventRow["status"];
    attempts: number;
    last_error: string | null;
    created_at: string;
    processed_at: string | null;
  }>;

  const waitlist = await listStockWaitlist();

  return {
    days: safeDays,
    funnel: {
      views,
      addToCart,
      beginCheckout,
      orders: ordersCount,
      viewToCartPct: pct(addToCart, views),
      cartToCheckoutPct: pct(beginCheckout, addToCart),
      checkoutToOrderPct: pct(ordersCount, beginCheckout),
      totalConversionPct: pct(ordersCount, views),
    },
    dailyRevenue,
    topViewed: topViewedRows.map((r) => ({
      itemKind: r.item_kind,
      itemId: r.item_id,
      itemTitle: r.item_title,
      views: Number(r.views ?? 0),
    })),
    topOrdered: topOrderedRows.map((r) => ({
      itemId: r.item_id,
      title: r.title,
      units: Number(r.units ?? 0),
      revenueRub: Number(r.revenue_rub ?? 0),
    })),
    topSearches: topSearchRows.map((r) => ({
      queryText: r.q,
      searches: Number(r.searches ?? 0),
      avgResults: Number(r.avg_results ?? 0),
    })),
    zeroResultSearches: zeroSearchRows.map((r) => ({
      queryText: r.q,
      searches: Number(r.searches ?? 0),
      lastAt: r.last_at,
    })),
    promoPerformance: promoRows.map((r) => ({
      code: r.code,
      ordersCount: Number(r.orders_count ?? 0),
      discountTotalRub: Number(r.discount_total ?? 0),
      revenueTotalRub: Number(r.revenue_total ?? 0),
    })),
    loyaltyEconomy: {
      totalEarned,
      totalSpent,
      totalRefunded,
      activeLiability,
    },
    lowStockProducts: lowStockRows.map((r) => ({
      id: r.id,
      title: r.title,
      stockQty: Number(r.stock_qty ?? 0),
      inStock: r.in_stock === 1,
    })),
    waitlist,
    outbox: outboxRows.map((r) => ({
      id: r.id,
      topic: r.topic,
      orderId: r.order_id ?? undefined,
      status: r.status,
      attempts: Number(r.attempts ?? 0),
      lastError: r.last_error ?? undefined,
      createdAt: r.created_at,
      processedAt: r.processed_at ?? undefined,
    })),
  };
}
