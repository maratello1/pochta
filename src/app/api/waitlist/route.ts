import { NextRequest, NextResponse } from "next/server";
import {
  addStockWaitlistEntry,
  appendAuditLogRow,
  deleteWaitlistEntry,
  listStockWaitlist,
  markWaitlistNotified,
  readStoreDb,
} from "@/lib/db";
import {
  consumeRateLimit,
  getClientIp,
  getRequestAdminActor,
  hasAdminRole,
  maskIpAddress,
  readJsonBodyWithLimit,
  sanitizeText,
  verifySameOrigin,
} from "@/lib/security";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

const WAITLIST_WINDOW_MS = 10 * 60 * 1000;
const WAITLIST_MAX_PER_IP = 10;

/**
 * Lists stock waitlist requests for owner or cashier.
 */
export async function GET(request: NextRequest) {
  const actor = getRequestAdminActor(request);
  if (!actor) {
    return NextResponse.json(
      { error: "Требуется авторизация сотрудника." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }
  if (!hasAdminRole(actor, ["owner", "cashier"])) {
    return NextResponse.json(
      { error: "Лист ожидания товаров доступен владельцу и кассиру." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const entries = await listStockWaitlist();
  return NextResponse.json(
    { ok: true, entries },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}

/**
 * Creates a customer back-in-stock notification request (with 152-FZ consent & honeypot).
 */
export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "Запрос отклонён проверкой источника (CSRF)." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const clientIp = getClientIp(request);
  const rate = consumeRateLimit(
    `waitlist_ip:${clientIp}`,
    WAITLIST_MAX_PER_IP,
    WAITLIST_WINDOW_MS
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Слишком много запросов. Подождите ${rate.retryAfterSec} сек.` },
      {
        status: 429,
        headers: { ...NO_STORE_HEADERS, "Retry-After": String(rate.retryAfterSec) },
      }
    );
  }

  const parsed = await readJsonBodyWithLimit<{
    productId?: unknown;
    customerName?: unknown;
    contact?: unknown;
    consent?: unknown;
    website_hp?: unknown;
  }>(request, 8 * 1024);

  if (!parsed.ok) {
    return NextResponse.json(
      { error: parsed.error },
      { status: parsed.status, headers: NO_STORE_HEADERS }
    );
  }

  const body = parsed.data;
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Некорректный формат запроса." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (typeof body.website_hp === "string" && body.website_hp.trim().length > 0) {
    return NextResponse.json(
      { error: "Проверка безопасности не пройдена." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (body.consent !== true) {
    return NextResponse.json(
      { error: "Подтвердите согласие на обработку контакта (152-ФЗ)." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const productId = sanitizeText(body.productId, 80);
  const customerName = sanitizeText(body.customerName, 80);
  const contact = sanitizeText(body.contact, 80);

  if (!productId || customerName.length < 2 || contact.length < 5) {
    return NextResponse.json(
      { error: "Укажите ваше имя и телефон или @ник в Telegram/WhatsApp." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const db = await readStoreDb();
    const product = db.products.find((p) => p.id === productId);
    if (!product) {
      return NextResponse.json(
        { error: "Товар не найден в каталоге." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const entry = await addStockWaitlistEntry({
      productId: product.id,
      productTitle: product.shortLabel || product.title,
      customerName,
      contact,
    });

    return NextResponse.json(
      { ok: true, entry },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("POST /api/waitlist failed:", error);
    return NextResponse.json(
      { error: "Не удалось сохранить заявку в лист ожидания." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function PATCH(request: NextRequest) {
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
  if (!hasAdminRole(actor, ["owner", "cashier"])) {
    return NextResponse.json(
      { error: "Недостаточно прав." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = await readJsonBodyWithLimit<{
    id?: unknown;
    notified?: unknown;
  }>(request, 4 * 1024);
  if (!parsed.ok) {
    return NextResponse.json(
      { error: parsed.error },
      { status: parsed.status, headers: NO_STORE_HEADERS }
    );
  }

  const id = sanitizeText(parsed.data?.id, 64);
  if (!id) {
    return NextResponse.json(
      { error: "Не указан ID записи." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const updated = await markWaitlistNotified(id, Boolean(parsed.data?.notified));
  if (!updated) {
    return NextResponse.json(
      { error: "Запись листа ожидания не найдена." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  await appendAuditLogRow(
    "waitlist_update",
    maskIpAddress(getClientIp(request)),
    `[${actor.role}:${actor.login}] Заявка ожидания ${id} -> notified=${Boolean(parsed.data?.notified)}`
  );

  return NextResponse.json(
    { ok: true },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}

export async function DELETE(request: NextRequest) {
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
  if (!hasAdminRole(actor, ["owner", "cashier"])) {
    return NextResponse.json(
      { error: "Недостаточно прав." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const id = sanitizeText(request.nextUrl.searchParams.get("id") ?? "", 64);
  if (!id) {
    return NextResponse.json(
      { error: "Укажите параметр id." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const ok = await deleteWaitlistEntry(id);
  return NextResponse.json(
    { ok },
    { status: ok ? 200 : 404, headers: NO_STORE_HEADERS }
  );
}
