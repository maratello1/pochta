import { NextRequest, NextResponse } from "next/server";
import {
  appendAuditLogRow,
  readStoreDb,
  replaceOrders,
  replacePortfolio,
  replaceProducts,
  replacePromos,
  replaceReviews,
  replaceServices,
  replaceSocials,
  resetStoreDb,
  updateSettings,
  writeStoreDb,
} from "@/lib/db";
import {
  getClientIp,
  getRequestAdminActor,
  hasAdminRole,
  maskIpAddress,
  readJsonBodyWithLimit,
  redactDbForActor,
  sanitizeOrdersList,
  sanitizePortfolioList,
  sanitizeProductsList,
  sanitizePromosList,
  sanitizeReviewsList,
  sanitizeServicesList,
  sanitizeSettingsPatch,
  sanitizeSocialsList,
  verifySameOrigin,
} from "@/lib/security";
import type {
  CustomerReview,
  OrderLead,
  PortfolioItem,
  ProductItem,
  PromoCode,
  ServiceItem,
  ShopSettings,
  SocialChannel,
  StoreDatabase,
} from "@/types/cms";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

interface CmsUpdatePayload {
  action?: "reset" | "update" | "import";
  backup?: unknown;
  settings?: Partial<ShopSettings>;
  services?: ServiceItem[];
  portfolio?: PortfolioItem[];
  products?: ProductItem[];
  reviews?: CustomerReview[];
  socials?: SocialChannel[];
  orders?: OrderLead[];
  promos?: PromoCode[];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Returns the live store database; strips customer orders (PII) unless admin-authenticated.
 */
export async function GET(request: NextRequest) {
  try {
    const db = await readStoreDb();
    const actor = getRequestAdminActor(request);
    const payload: StoreDatabase = redactDbForActor(db, actor);
    return NextResponse.json(payload, { status: 200, headers: NO_STORE_HEADERS });
  } catch (error) {
    console.error("GET /api/cms failed:", error);
    return NextResponse.json(
      { error: "Не удалось загрузить базу данных магазина." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * Updates sanitized CMS collections/settings or resets store-db.json; requires admin cookie & same-origin.
 */
export async function PUT(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "Запрос отклонён проверкой источника (CSRF)." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const actor = getRequestAdminActor(request);
  if (!actor) {
    return NextResponse.json(
      { error: "Требуется авторизация администратора." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const parsedBody = await readJsonBodyWithLimit<unknown>(
    request,
    2 * 1024 * 1024
  );
  if (!parsedBody.ok) {
    return NextResponse.json(
      { error: parsedBody.error },
      { status: parsedBody.status, headers: NO_STORE_HEADERS }
    );
  }
  if (!isPlainObject(parsedBody.data)) {
    return NextResponse.json(
      { error: "Некорректный формат тела запроса." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
  const payload = parsedBody.data as CmsUpdatePayload;

  if (
    payload.action === "reset" ||
    payload.action === "import" ||
    payload.settings !== undefined ||
    payload.promos !== undefined ||
    payload.reviews !== undefined ||
    payload.socials !== undefined ||
    payload.orders !== undefined
  ) {
    if (actor.role !== "owner") {
      return NextResponse.json(
        {
          error:
            "Массовое изменение заявок, настроек, промокодов, отзывов, соцсетей, импорт и сброс базы доступны только владельцу студии.",
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }
  }

  if (payload.services !== undefined || payload.portfolio !== undefined) {
    if (!hasAdminRole(actor, ["owner", "master"])) {
      return NextResponse.json(
        {
          error:
            "Редактирование услуг и портфолио доступно только владельцу и мастеру печати.",
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }
  }

  if (payload.products !== undefined) {
    if (!hasAdminRole(actor, ["owner", "cashier"])) {
      return NextResponse.json(
        {
          error:
            "Редактирование готовых товаров зала доступно только владельцу и кассиру.",
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }
  }

  const clientIp = getClientIp(request);
  const ipMask = maskIpAddress(clientIp);
  const actorPrefix = `[${actor.role}:${actor.login}] `;

  try {
    if (payload.action === "reset") {
      await resetStoreDb();
      await appendAuditLogRow(
        "cms_reset",
        ipMask,
        `${actorPrefix}Сброс каталога к исходным данным студии`
      );
      const saved = await readStoreDb();
      return NextResponse.json(
        { ok: true, data: saved },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    const current = await readStoreDb();

    if (payload.action === "import") {
      if (!isPlainObject(payload.backup)) {
        return NextResponse.json(
          { error: "Поле backup должно быть объектом JSON." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const rawBackup = payload.backup as Partial<StoreDatabase>;
      const services = Array.isArray(rawBackup.services)
        ? sanitizeServicesList(rawBackup.services)
        : current.services;
      const products = Array.isArray(rawBackup.products)
        ? sanitizeProductsList(rawBackup.products)
        : current.products;

      if (services.length === 0 || products.length === 0) {
        return NextResponse.json(
          { error: "Резервная копия должна содержать непустые каталоги услуг и товаров." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const importedDb: StoreDatabase = {
        settings: isPlainObject(rawBackup.settings)
          ? sanitizeSettingsPatch(rawBackup.settings, current.settings)
          : current.settings,
        services,
        portfolio: Array.isArray(rawBackup.portfolio)
          ? sanitizePortfolioList(rawBackup.portfolio)
          : current.portfolio,
        products,
        socials: Array.isArray(rawBackup.socials)
          ? sanitizeSocialsList(rawBackup.socials)
          : current.socials,
        reviews: Array.isArray(rawBackup.reviews)
          ? sanitizeReviewsList(rawBackup.reviews)
          : current.reviews,
        orders: Array.isArray(rawBackup.orders)
          ? sanitizeOrdersList(rawBackup.orders)
          : current.orders,
        promos: Array.isArray(rawBackup.promos)
          ? sanitizePromosList(rawBackup.promos)
          : (current.promos ?? []),
        auditLog: current.auditLog ?? [],
      };

      await writeStoreDb(importedDb);
      await appendAuditLogRow(
        "cms_import",
        ipMask,
        `${actorPrefix}Импорт JSON (${services.length} услуг, ${products.length} товаров)`
      );
      const saved = await readStoreDb();
      return NextResponse.json(
        { ok: true, data: saved },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    const changedSections: string[] = [];

    if (payload.settings !== undefined) {
      if (!isPlainObject(payload.settings)) {
        return NextResponse.json(
          { error: "Поле settings должно быть объектом." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      const nextSettings = sanitizeSettingsPatch(payload.settings, current.settings);
      await updateSettings(nextSettings);
      changedSections.push("настройки");
    }

    if (payload.services !== undefined) {
      if (!Array.isArray(payload.services)) {
        return NextResponse.json(
          { error: "Поле services должно быть массивом." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      const nextServices = sanitizeServicesList(payload.services);
      await replaceServices(nextServices);
      changedSections.push(`услуги (${nextServices.length})`);
    }

    if (payload.portfolio !== undefined) {
      if (!Array.isArray(payload.portfolio)) {
        return NextResponse.json(
          { error: "Поле portfolio должно быть массивом." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      const nextPortfolio = sanitizePortfolioList(payload.portfolio);
      await replacePortfolio(nextPortfolio);
      changedSections.push(`портфолио (${nextPortfolio.length})`);
    }

    if (payload.products !== undefined) {
      if (!Array.isArray(payload.products)) {
        return NextResponse.json(
          { error: "Поле products должно быть массивом." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      const nextProducts = sanitizeProductsList(payload.products);
      await replaceProducts(nextProducts);
      changedSections.push(`товары (${nextProducts.length})`);
    }

    if (payload.orders !== undefined) {
      if (!Array.isArray(payload.orders)) {
        return NextResponse.json(
          { error: "Поле orders должно быть массивом." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      const prevById = new Map(current.orders.map((ord) => [ord.id, ord]));
      const nowIso = new Date().toISOString();
      const statusTransitions: string[] = [];

      const nextOrders = sanitizeOrdersList(payload.orders).map((ord) => {
        const prev = prevById.get(ord.id);
        if (!prev) {
          return {
            ...ord,
            statusUpdatedAt: ord.statusUpdatedAt ?? ord.createdAt,
            statusHistory:
              ord.statusHistory && ord.statusHistory.length > 0
                ? ord.statusHistory
                : [{ status: ord.status, at: ord.createdAt }],
          };
        }
        const baseHistory =
          ord.statusHistory && ord.statusHistory.length > 0
            ? ord.statusHistory
            : prev.statusHistory && prev.statusHistory.length > 0
              ? prev.statusHistory
              : [{ status: prev.status, at: prev.createdAt }];
        if (prev.status !== ord.status) {
          statusTransitions.push(`${ord.id}->${ord.status}`);
          return {
            ...ord,
            statusUpdatedAt: nowIso,
            statusHistory: [...baseHistory, { status: ord.status, at: nowIso }].slice(
              -20
            ),
          };
        }
        return {
          ...ord,
          statusUpdatedAt: ord.statusUpdatedAt ?? prev.statusUpdatedAt,
          statusHistory: baseHistory,
        };
      });
      await replaceOrders(nextOrders);
      changedSections.push(
        statusTransitions.length > 0
          ? `заказы (${statusTransitions.slice(0, 3).join(", ")})`
          : `заказы (${nextOrders.length})`
      );
    }

    if (payload.promos !== undefined) {
      if (!Array.isArray(payload.promos)) {
        return NextResponse.json(
          { error: "Поле promos должно быть массивом." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      const nextPromos = sanitizePromosList(payload.promos);
      await replacePromos(nextPromos);
      changedSections.push(`промокоды (${nextPromos.length})`);
    }

    if (payload.reviews !== undefined) {
      if (!Array.isArray(payload.reviews)) {
        return NextResponse.json(
          { error: "Поле reviews должно быть массивом." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      const nextReviews = sanitizeReviewsList(payload.reviews);
      await replaceReviews(nextReviews);
      changedSections.push(`отзывы (${nextReviews.length})`);
    }

    if (payload.socials !== undefined) {
      if (!Array.isArray(payload.socials)) {
        return NextResponse.json(
          { error: "Поле socials должно быть массивом." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      const nextSocials = sanitizeSocialsList(payload.socials);
      await replaceSocials(nextSocials);
      changedSections.push(`соцсети (${nextSocials.length})`);
    }

    await appendAuditLogRow(
      "cms_update",
      ipMask,
      changedSections.length > 0
        ? `${actorPrefix}Обновлено: ${changedSections.join(", ")}`
        : `${actorPrefix}Сохранение базы студии`
    );

    const saved = await readStoreDb();
    return NextResponse.json(
      { ok: true, data: redactDbForActor(saved, actor) },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("PUT /api/cms failed:", error);
    return NextResponse.json(
      { error: "Ошибка сохранения изменений в базу данных SQLite." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
