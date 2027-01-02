import { NextRequest, NextResponse } from "next/server";
import {
  CSV_MAX_BYTES,
  type CsvCatalogType,
  parseProductsCsv,
  parseServicesCsv,
  serializeProductsToCsv,
  serializeServicesToCsv,
} from "@/lib/csv-catalog";
import {
  appendAuditLogRow,
  readStoreDb,
  replaceProducts,
  replaceServices,
} from "@/lib/db";
import {
  consumeRateLimit,
  getClientIp,
  getRequestAdminActor,
  hasAdminRole,
  maskIpAddress,
  readJsonBodyWithLimit,
  sanitizeProductsList,
  sanitizeServicesList,
  verifySameOrigin,
} from "@/lib/security";
import type { AdminActor } from "@/types/cms";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "X-Content-Type-Options": "nosniff",
};

const EXPORT_WINDOW_MS = 10 * 60 * 1000;
const EXPORT_MAX_PER_IP = 30;
const IMPORT_WINDOW_MS = 10 * 60 * 1000;
const IMPORT_MAX_PER_IP = 15;

function parseCatalogType(raw: unknown): CsvCatalogType | null {
  if (raw === "products" || raw === "services") return raw;
  return null;
}

function isAuthorizedForCatalogType(
  actor: AdminActor,
  type: CsvCatalogType
): boolean {
  return type === "products"
    ? hasAdminRole(actor, ["owner", "cashier"])
    : hasAdminRole(actor, ["owner", "master"]);
}

/**
 * Exports products or services as RFC 4180 UTF-8 CSV (with BOM for Excel RU)
 * neutralizing spreadsheet formula injection. Enforces RBAC & rate limiting.
 */
export async function GET(request: NextRequest) {
  const actor = getRequestAdminActor(request);
  if (!actor) {
    return NextResponse.json(
      { error: "Требуется авторизация сотрудника." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const type = parseCatalogType(request.nextUrl.searchParams.get("type"));
  if (!type) {
    return NextResponse.json(
      { error: "Укажите параметр type=products или type=services." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (!isAuthorizedForCatalogType(actor, type)) {
    return NextResponse.json(
      {
        error:
          type === "products"
            ? "Выгрузка товаров доступна только владельцу и кассиру."
            : "Выгрузка услуг доступна только владельцу и мастеру печати.",
      },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const clientIp = getClientIp(request);
  const rate = consumeRateLimit(
    `catalog_csv_export:${clientIp}`,
    EXPORT_MAX_PER_IP,
    EXPORT_WINDOW_MS
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Слишком много выгрузок CSV. Подождите ${rate.retryAfterSec} сек.` },
      {
        status: 429,
        headers: { ...NO_STORE_HEADERS, "Retry-After": String(rate.retryAfterSec) },
      }
    );
  }

  try {
    const db = await readStoreDb();
    const csv =
      type === "products"
        ? serializeProductsToCsv(db.products)
        : serializeServicesToCsv(db.services);
    const stamp = new Date().toISOString().slice(0, 10);
    const filename = `pochta-${type}-${stamp}.csv`;

    try {
      await appendAuditLogRow(
        "catalog_csv_export",
        maskIpAddress(clientIp),
        `[${actor.role}:${actor.login}] Экспорт CSV ${type} (${
          type === "products" ? db.products.length : db.services.length
        } поз.)`
      );
    } catch {
      // Non-fatal audit logging failure
    }

    const body = Buffer.from(csv, "utf8");
    return new Response(new Uint8Array(body), {
      status: 200,
      headers: {
        ...NO_STORE_HEADERS,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(body.byteLength),
      },
    });
  } catch (error) {
    console.error("GET /api/admin/catalog-csv failed:", error);
    return NextResponse.json(
      { error: "Не удалось сформировать CSV-файл каталога." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * Bulk upserts products or services from RFC 4180 CSV (JSON body or multipart file).
 * Supports dryRun preview, enforces RBAC, CSRF same-origin, rate limit, 1 MB cap,
 * strict row validation, atomic SQLite update, and audit logging.
 */
export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "Запрос отклонён проверкой источника (CSRF)." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const actor = getRequestAdminActor(request);
  if (!actor) {
    return NextResponse.json(
      { error: "Требуется авторизация сотрудника." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const clientIp = getClientIp(request);
  const rate = consumeRateLimit(
    `catalog_csv_import:${clientIp}`,
    IMPORT_MAX_PER_IP,
    IMPORT_WINDOW_MS
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Слишком много импортов CSV. Подождите ${rate.retryAfterSec} сек.` },
      {
        status: 429,
        headers: { ...NO_STORE_HEADERS, "Retry-After": String(rate.retryAfterSec) },
      }
    );
  }

  const headerLen = Number.parseInt(
    request.headers.get("content-length") ?? "",
    10
  );
  if (Number.isFinite(headerLen) && headerLen > CSV_MAX_BYTES + 128 * 1024) {
    return NextResponse.json(
      { error: "Размер CSV-файла не должен превышать 1 МБ." },
      { status: 413, headers: NO_STORE_HEADERS }
    );
  }

  let type: CsvCatalogType | null = null;
  let csvText = "";
  let dryRun = true;

  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  if (contentType.includes("multipart/form-data")) {
    try {
      const formData = await request.formData();
      type = parseCatalogType(formData.get("type"));
      const rawDryRun = formData.get("dryRun");
      dryRun = rawDryRun !== "false" && rawDryRun !== "0";
      const file = formData.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "Выберите CSV-файл для загрузки." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      if (file.size <= 0 || file.size > CSV_MAX_BYTES) {
        return NextResponse.json(
          { error: "Размер CSV-файла должен быть от 1 байта до 1 МБ." },
          { status: file.size > CSV_MAX_BYTES ? 413 : 400, headers: NO_STORE_HEADERS }
        );
      }
      csvText = await file.text();
    } catch {
      return NextResponse.json(
        { error: "Не удалось прочитать загруженный CSV-файл." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
  } else {
    const parsed = await readJsonBodyWithLimit<{
      type?: unknown;
      csv?: unknown;
      dryRun?: unknown;
    }>(request, CSV_MAX_BYTES + 64 * 1024);
    if (!parsed.ok) {
      return NextResponse.json(
        { error: parsed.error },
        { status: parsed.status, headers: NO_STORE_HEADERS }
      );
    }
    const body = parsed.data;
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Ожидался JSON-объект." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    type = parseCatalogType(body.type);
    dryRun = body.dryRun !== false;
    csvText = typeof body.csv === "string" ? body.csv : "";
  }

  if (!type) {
    return NextResponse.json(
      { error: "Укажите type: «products» или «services»." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (!isAuthorizedForCatalogType(actor, type)) {
    return NextResponse.json(
      {
        error:
          type === "products"
            ? "Импорт товаров доступен только владельцу и кассиру."
            : "Импорт услуг доступен только владельцу и мастеру печати.",
      },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  if (Buffer.byteLength(csvText, "utf8") === 0) {
    return NextResponse.json(
      { error: "CSV-данные пусты." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
  if (Buffer.byteLength(csvText, "utf8") > CSV_MAX_BYTES) {
    return NextResponse.json(
      { error: "Размер CSV-данных превышает лимит 1 МБ." },
      { status: 413, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const db = await readStoreDb();
    const preview =
      type === "products"
        ? parseProductsCsv(csvText, db.products)
        : parseServicesCsv(csvText, db.services);

    if (dryRun) {
      return NextResponse.json(
        {
          ok: preview.ok,
          dryRun: true,
          type,
          totalRows: preview.totalRows,
          delimiter: preview.delimiter,
          summary: preview.summary,
          changes: preview.changes.slice(0, 60),
          errors: preview.errors.slice(0, 60),
        },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    if (preview.totalRows === 0) {
      return NextResponse.json(
        { ok: false, error: "В CSV-файле нет строк для импорта." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (!preview.ok || preview.errors.length > 0) {
      return NextResponse.json(
        {
          ok: false,
          error: `Импорт отклонён: найдено ошибок (${preview.errors.length}). База данных не изменена.`,
          summary: preview.summary,
          errors: preview.errors.slice(0, 60),
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (type === "products") {
      const sanitized = sanitizeProductsList(
        preview.mergedItems as typeof db.products
      );
      await replaceProducts(sanitized);
      await appendAuditLogRow(
        "catalog_csv_import",
        maskIpAddress(clientIp),
        `[${actor.role}:${actor.login}] CSV товары: +${preview.summary.toCreate} новых, ~${preview.summary.toUpdate} обн.`
      );
      return NextResponse.json(
        {
          ok: true,
          dryRun: false,
          type,
          summary: preview.summary,
          changes: preview.changes.slice(0, 60),
          items: sanitized,
        },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    const sanitized = sanitizeServicesList(
      preview.mergedItems as typeof db.services
    );
    await replaceServices(sanitized);
    await appendAuditLogRow(
      "catalog_csv_import",
      maskIpAddress(clientIp),
      `[${actor.role}:${actor.login}] CSV услуги: +${preview.summary.toCreate} новых, ~${preview.summary.toUpdate} обн.`
    );
    return NextResponse.json(
      {
        ok: true,
        dryRun: false,
        type,
        summary: preview.summary,
        changes: preview.changes.slice(0, 60),
        items: sanitized,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("POST /api/admin/catalog-csv failed:", error);
    return NextResponse.json(
      { error: "Ошибка импорта CSV в базу данных SQLite." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
