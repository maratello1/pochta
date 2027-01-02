import { NextRequest, NextResponse } from "next/server";
import {
  getAdminAnalyticsReport,
  getOrderByIdInternal,
  getOutboxEventById,
  listRetryableOutboxEvents,
  markOutboxEventStatus,
} from "@/lib/db";
import {
  getRequestAdminActor,
  readJsonBodyWithLimit,
  sanitizeText,
  verifySameOrigin,
} from "@/lib/security";
import { notifyOrderTelegram } from "@/lib/telegram";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

/**
 * Returns full store intelligence report (funnel, daily revenue, search & zero-result queries,
 * promo ROI, loyalty liabilities, low stock, waitlist, and outbox queue) strictly to studio owner.
 */
export async function GET(request: NextRequest) {
  const actor = getRequestAdminActor(request);
  if (!actor) {
    return NextResponse.json(
      { error: "Требуется авторизация администратора." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }
  if (actor.role !== "owner") {
    return NextResponse.json(
      { error: "Аналитика бизнеса доступна только владельцу студии." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const rawDays = request.nextUrl.searchParams.get("days");
  const parsedDays = rawDays ? Number.parseInt(rawDays, 10) : 14;
  const days = Number.isFinite(parsedDays) ? Math.max(7, Math.min(60, parsedDays)) : 14;

  try {
    const report = await getAdminAnalyticsReport(days);
    return NextResponse.json(
      { ok: true, report },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("GET /api/admin/analytics failed:", error);
    return NextResponse.json(
      { error: "Не удалось сформировать отчёт аналитики." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * Retries a failed/skipped Transactional Outbox Telegram notification event.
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
      { error: "Требуется авторизация администратора." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }
  if (actor.role !== "owner") {
    return NextResponse.json(
      { error: "Управление очередью событий доступно только владельцу." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = await readJsonBodyWithLimit<{
    action?: unknown;
    eventId?: unknown;
  }>(request, 4 * 1024);
  if (!parsed.ok) {
    return NextResponse.json(
      { error: parsed.error },
      { status: parsed.status, headers: NO_STORE_HEADERS }
    );
  }

  if (parsed.data?.action === "retry_all_outbox") {
    const candidates = await listRetryableOutboxEvents(20);
    let sent = 0;
    let failed = 0;
    let skipped = 0;
    for (const ev of candidates) {
      if (!ev.orderId) continue;
      const order = await getOrderByIdInternal(ev.orderId);
      if (!order) {
        await markOutboxEventStatus(ev.id, "failed", "Order deleted");
        failed += 1;
        continue;
      }
      const tgRes = await notifyOrderTelegram(order);
      const nextStatus = tgRes.ok ? (tgRes.skipped ? "skipped" : "sent") : "failed";
      await markOutboxEventStatus(ev.id, nextStatus, tgRes.error);
      if (nextStatus === "sent") sent += 1;
      else if (nextStatus === "skipped") skipped += 1;
      else failed += 1;
    }
    return NextResponse.json(
      { ok: true, retried: candidates.length, sent, skipped, failed },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  const eventId = sanitizeText(parsed.data?.eventId, 64);
  if (parsed.data?.action !== "retry_outbox" || !eventId) {
    return NextResponse.json(
      { error: "Укажите action=retry_outbox и eventId (или action=retry_all_outbox)." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const ev = await getOutboxEventById(eventId);
  if (!ev || !ev.orderId) {
    return NextResponse.json(
      { error: "Событие outbox или связанный заказ не найдены." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  const order = await getOrderByIdInternal(ev.orderId);
  if (!order) {
    return NextResponse.json(
      { error: `Заказ ${ev.orderId} уже удалён.` },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  const tgRes = await notifyOrderTelegram(order);
  const nextStatus = tgRes.ok ? (tgRes.skipped ? "skipped" : "sent") : "failed";
  await markOutboxEventStatus(eventId, nextStatus, tgRes.error);
  const updated = await getOutboxEventById(eventId);

  return NextResponse.json(
    { ok: true, event: updated },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
