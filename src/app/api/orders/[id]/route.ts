import { NextRequest, NextResponse } from "next/server";
import {
  appendAuditLogRow,
  deleteOrderById,
  updateOrderStatusAndComment,
} from "@/lib/db";
import {
  getClientIp,
  getRequestAdminActor,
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

const VALID_STATUSES = new Set<OrderStatus>([
  "new",
  "printing",
  "ready",
  "done",
]);

interface PatchOrderBody {
  status?: unknown;
  comment?: unknown;
}

/**
 * Atomically updates production status and/or master workshop comment for a single order.
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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

  const { id } = await context.params;
  const orderId = sanitizeText(id, 24).toUpperCase();
  if (!/^ORD-\d{1,8}$/.test(orderId)) {
    return NextResponse.json(
      { error: "Некорректный идентификатор заказа." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = await readJsonBodyWithLimit<PatchOrderBody>(request, 8 * 1024);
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

  let nextStatus: OrderStatus | undefined;
  if (body.status !== undefined) {
    if (
      typeof body.status !== "string" ||
      !VALID_STATUSES.has(body.status as OrderStatus)
    ) {
      return NextResponse.json(
        { error: "Недопустимый статус заказа." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    nextStatus = body.status as OrderStatus;
  }

  const nextComment =
    body.comment !== undefined ? sanitizeText(body.comment, 300) : undefined;

  if (nextStatus === undefined && nextComment === undefined) {
    return NextResponse.json(
      { error: "Передайте status или comment для обновления." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const updated = await updateOrderStatusAndComment(orderId, {
      status: nextStatus,
      comment: nextComment,
    });
    if (!updated) {
      return NextResponse.json(
        { error: `Заказ ${orderId} не найден.` },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    try {
      const desc =
        nextStatus !== undefined
          ? `[${actor.role}:${actor.login}] ${orderId} -> ${nextStatus}`
          : `[${actor.role}:${actor.login}] ${orderId}: обновлён комментарий мастера`;
      await appendAuditLogRow(
        "order_update",
        maskIpAddress(getClientIp(request)),
        desc
      );
    } catch {
      // Non-fatal audit logging error
    }

    const responseOrder =
      actor.role === "cashier"
        ? (() => {
            const copy = { ...updated };
            delete copy.originalPhotoId;
            if (Array.isArray(copy.items)) {
              copy.items = copy.items.map((item) => {
                const itemCopy = { ...item };
                delete itemCopy.originalPhotoId;
                return itemCopy;
              });
            }
            return copy;
          })()
        : updated;

    return NextResponse.json(
      { ok: true, order: responseOrder },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error(`PATCH /api/orders/${orderId} failed:`, error);
    return NextResponse.json(
      { error: "Не удалось обновить заказ в SQLite." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * Deletes an order row (and cascading items/history) from SQLite.
 */
export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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
  if (actor.role !== "owner") {
    return NextResponse.json(
      { error: "Удаление заявок доступно только владельцу студии." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const { id } = await context.params;
  const orderId = sanitizeText(id, 24).toUpperCase();
  if (!/^ORD-\d{1,8}$/.test(orderId)) {
    return NextResponse.json(
      { error: "Некорректный идентификатор заказа." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const deleted = await deleteOrderById(orderId);
    if (!deleted) {
      return NextResponse.json(
        { error: `Заказ ${orderId} не найден.` },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    try {
      await appendAuditLogRow(
        "order_delete",
        maskIpAddress(getClientIp(request)),
        `[${actor.role}:${actor.login}] Удалена заявка ${orderId}`
      );
    } catch {
      // Non-fatal audit logging error
    }

    return NextResponse.json(
      { ok: true, id: orderId },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error(`DELETE /api/orders/${orderId} failed:`, error);
    return NextResponse.json(
      { error: "Не удалось удалить заказ из SQLite." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
