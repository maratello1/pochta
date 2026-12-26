import { NextRequest, NextResponse } from "next/server";
import { appendAuditLogRow, insertOrder } from "@/lib/db";
import {
  getClientIp,
  getRequestAdminActor,
  hasAdminRole,
  maskIpAddress,
  readJsonBodyWithLimit,
  sanitizeText,
  verifySameOrigin,
} from "@/lib/security";
import type { OrderStatus } from "@/types/cms";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

const VALID_STATUSES = new Set<OrderStatus>(["new", "printing", "ready", "done"]);

/**
 * Atomically creates a single in-store manual order (allowed for owner, master, cashier)
 * without permitting non-owners to bulk-overwrite or delete existing orders.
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
  if (!hasAdminRole(actor, ["owner", "master", "cashier"])) {
    return NextResponse.json(
      { error: "Недостаточно прав для создания заказа." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = await readJsonBodyWithLimit<{
    customerName?: unknown;
    customerPhone?: unknown;
    serviceTitle?: unknown;
    variantLabel?: unknown;
    quantity?: unknown;
    customText?: unknown;
    deliveryMethod?: unknown;
    estimatedTotal?: unknown;
    status?: unknown;
    comment?: unknown;
  }>(request, 16 * 1024);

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

  const customerName = sanitizeText(body.customerName, 80);
  const customerPhone = sanitizeText(body.customerPhone, 40);
  const phoneDigits = customerPhone.replace(/\D/g, "");

  if (customerName.length < 2 || phoneDigits.length < 7) {
    return NextResponse.json(
      { error: "Укажите имя покупателя и корректный номер телефона." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const rawQty = Number(body.quantity);
  const quantity = Number.isFinite(rawQty)
    ? Math.max(1, Math.min(500, Math.round(rawQty)))
    : 1;

  const rawTotal = Number(body.estimatedTotal);
  const estimatedTotal = Number.isFinite(rawTotal)
    ? Math.max(0, Math.min(5_000_000, Math.round(rawTotal)))
    : 0;

  const status: OrderStatus =
    typeof body.status === "string" && VALID_STATUSES.has(body.status as OrderStatus)
      ? (body.status as OrderStatus)
      : "new";

  const comment = sanitizeText(body.comment, 300) || undefined;
  const nowIso = new Date().toISOString();

  try {
    const order = await insertOrder({
      createdAt: nowIso,
      customerName,
      customerPhone,
      serviceId: "manual-admin-order",
      serviceTitle: sanitizeText(body.serviceTitle, 180) || "Заказ в студии",
      variantLabel: sanitizeText(body.variantLabel, 80) || "Оформлен в зале",
      quantity,
      customText: sanitizeText(body.customText, 240) || "Без дополнительной надписи",
      deliveryMethod:
        sanitizeText(body.deliveryMethod, 120) ||
        "Самовывоз: ТРК «Галерея», -1 этаж",
      estimatedTotal,
      status,
      comment,
    });

    await appendAuditLogRow(
      "order_manual_create",
      maskIpAddress(getClientIp(request)),
      `[${actor.role}:${actor.login}] Оформлен заказ в зале ${order.id} (${estimatedTotal} ₽)`
    );

    return NextResponse.json(
      { ok: true, order },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("POST /api/admin/orders failed:", error);
    return NextResponse.json(
      { error: "Не удалось сохранить заказ в базе SQLite." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
