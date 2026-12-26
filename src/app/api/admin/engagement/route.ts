import { NextRequest, NextResponse } from "next/server";
import {
  answerItemQuestion,
  appendAuditLogRow,
  deleteItemQuestion,
  deleteItemReview,
  listAllEngagementForAdmin,
  moderateItemReview,
} from "@/lib/db";
import {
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

/**
 * Lists all reviews and customer questions (pending first) for studio staff moderation.
 */
export async function GET(request: NextRequest) {
  const actor = getRequestAdminActor(request);
  if (!actor) {
    return NextResponse.json(
      { error: "Требуется авторизация сотрудника." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }
  if (!hasAdminRole(actor, ["owner", "master", "cashier"])) {
    return NextResponse.json(
      { error: "Недостаточно прав для работы с разделом отзывов и вопросов." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }
  if (!hasAdminRole(actor, ["owner", "master", "cashier"])) {
    return NextResponse.json(
      { error: "Недостаточно прав." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const data = await listAllEngagementForAdmin();
    return NextResponse.json(
      { ok: true, ...data },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("GET /api/admin/engagement failed:", error);
    return NextResponse.json(
      { error: "Не удалось загрузить отзывы и вопросы." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * Moderates a review (owner/master change status; any staff role can write replies/answers).
 */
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
  if (!hasAdminRole(actor, ["owner", "master", "cashier"])) {
    return NextResponse.json(
      { error: "Недостаточно прав для работы с разделом отзывов и вопросов." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = await readJsonBodyWithLimit<{
    type?: unknown;
    id?: unknown;
    status?: unknown;
    adminReply?: unknown;
    answer?: unknown;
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
      { error: "Ожидался JSON-объект." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const type = body.type === "question" ? "question" : "review";
  const id = sanitizeText(body.id, 64);
  if (!id) {
    return NextResponse.json(
      { error: "Не указан ID записи." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const rawStatus = body.status;
  const nextStatus =
    rawStatus === "published" || rawStatus === "rejected" || rawStatus === "pending"
      ? rawStatus
      : undefined;

  if (type === "review" && nextStatus !== undefined) {
    if (!hasAdminRole(actor, ["owner", "master"])) {
      return NextResponse.json(
        { error: "Публикация и отклонение отзывов доступны владельцу и мастеру." },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }
  }

  const ipMask = maskIpAddress(getClientIp(request));

  if (type === "question") {
    const answer =
      body.answer !== undefined ? sanitizeText(body.answer, 600) : undefined;
    if (
      (nextStatus === "rejected" || (nextStatus !== undefined && !answer)) &&
      !hasAdminRole(actor, ["owner", "master"])
    ) {
      return NextResponse.json(
        { error: "Скрытие и модерация вопросов без ответа доступны владельцу и мастеру." },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }
    const updated = await answerItemQuestion(id, { answer, status: nextStatus });
    if (!updated) {
      return NextResponse.json(
        { error: "Вопрос не найден." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }
    await appendAuditLogRow(
      "question_moderate",
      ipMask,
      `[${actor.role}:${actor.login}] Вопрос ${id} (${updated.status})`
    );
    return NextResponse.json(
      { ok: true, question: updated },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  const adminReply =
    body.adminReply !== undefined ? sanitizeText(body.adminReply, 400) : undefined;
  const updated = await moderateItemReview(id, { status: nextStatus, adminReply });
  if (!updated) {
    return NextResponse.json(
      { error: "Отзыв не найден." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }
  await appendAuditLogRow(
    "review_moderate",
    ipMask,
    `[${actor.role}:${actor.login}] Отзыв ${id} -> ${updated.status}`
  );
  return NextResponse.json(
    { ok: true, review: updated },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}

/**
 * Deletes a review or question permanently (owner-only).
 */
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
      { error: "Требуется авторизация администратора." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }
  if (actor.role !== "owner") {
    return NextResponse.json(
      { error: "Удаление отзывов и вопросов доступно только владельцу студии." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const sp = request.nextUrl.searchParams;
  const type = sp.get("type") === "question" ? "question" : "review";
  const id = sanitizeText(sp.get("id") ?? "", 64);

  if (!id) {
    return NextResponse.json(
      { error: "Укажите параметр id." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const deleted =
    type === "question"
      ? await deleteItemQuestion(id)
      : await deleteItemReview(id);

  if (!deleted) {
    return NextResponse.json(
      { error: "Запись не найдена." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  await appendAuditLogRow(
    "engagement_delete",
    maskIpAddress(getClientIp(request)),
    `[owner:${actor.login}] Удалён ${type} ${id}`
  );

  return NextResponse.json(
    { ok: true },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
