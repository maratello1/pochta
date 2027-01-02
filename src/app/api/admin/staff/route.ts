import { NextRequest, NextResponse } from "next/server";
import {
  appendAuditLogRow,
  createStaffMember,
  deleteStaffMember,
  listStaffMembers,
  updateStaffMember,
} from "@/lib/db";
import {
  getClientIp,
  getRequestAdminActor,
  maskIpAddress,
  readJsonBodyWithLimit,
  sanitizeText,
  verifySameOrigin,
} from "@/lib/security";
import type { AdminRole } from "@/types/cms";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

function parseRole(raw: unknown): AdminRole | null {
  if (raw === "owner" || raw === "master" || raw === "cashier") {
    return raw;
  }
  return null;
}

function requireOwner(request: NextRequest) {
  const actor = getRequestAdminActor(request);
  if (!actor) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "Требуется авторизация администратора." },
        { status: 401, headers: NO_STORE_HEADERS }
      ),
    };
  }
  if (actor.role !== "owner") {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "Управление сотрудниками доступно только владельцу студии." },
        { status: 403, headers: NO_STORE_HEADERS }
      ),
    };
  }
  return { ok: true as const, actor };
}

/**
 * Lists all staff accounts for studio owner.
 */
export async function GET(request: NextRequest) {
  const guard = requireOwner(request);
  if (!guard.ok) return guard.response;

  try {
    const staff = await listStaffMembers();
    return NextResponse.json(
      { ok: true, staff },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("GET /api/admin/staff failed:", error);
    return NextResponse.json(
      { error: "Не удалось загрузить список сотрудников." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * Creates a new staff account with a dedicated login, role (master/cashier/owner), and scrypt password hash.
 */
export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "Запрос отклонён проверкой источника (CSRF)." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const guard = requireOwner(request);
  if (!guard.ok) return guard.response;

  const parsed = await readJsonBodyWithLimit<{
    login?: unknown;
    name?: unknown;
    role?: unknown;
    password?: unknown;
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

  const login = sanitizeText(body.login, 32).toLowerCase();
  if (!/^[a-z0-9_.-]{3,32}$/.test(login) || login === "owner" || login === "admin") {
    return NextResponse.json(
      {
        error:
          "Логин должен содержать 3–32 символа латиницы/цифр (_, ., -) и не совпадать с owner/admin.",
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const name = sanitizeText(body.name, 60);
  if (name.length < 2) {
    return NextResponse.json(
      { error: "Укажите имя сотрудника (минимум 2 символа)." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const role = parseRole(body.role);
  if (!role) {
    return NextResponse.json(
      { error: "Выберите роль: master, cashier или owner." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const password = typeof body.password === "string" ? body.password : "";
  if (password.length < 6 || password.length > 128) {
    return NextResponse.json(
      { error: "Пароль сотрудника должен содержать от 6 до 128 символов." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const member = await createStaffMember({ login, name, role, password });
    await appendAuditLogRow(
      "staff_create",
      maskIpAddress(getClientIp(request)),
      `[${guard.actor.role}:${guard.actor.login}] Добавлен сотрудник ${member.login} (${member.role})`
    );
    return NextResponse.json(
      { ok: true, member },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    if (error instanceof Error && error.message.includes("уже существует")) {
      return NextResponse.json(
        { error: "Сотрудник с таким логином уже существует." },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }
    console.error("POST /api/admin/staff failed:", error);
    return NextResponse.json(
      { error: "Не удалось создать сотрудника." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * Updates an existing staff account's name, role, active state, or password.
 */
export async function PATCH(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "Запрос отклонён проверкой источника (CSRF)." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const guard = requireOwner(request);
  if (!guard.ok) return guard.response;

  const parsed = await readJsonBodyWithLimit<{
    id?: unknown;
    name?: unknown;
    role?: unknown;
    active?: unknown;
    password?: unknown;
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

  const id = sanitizeText(body.id, 64);
  if (!id) {
    return NextResponse.json(
      { error: "Укажите идентификатор сотрудника." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const name =
    body.name !== undefined ? sanitizeText(body.name, 60) : undefined;
  if (name !== undefined && name.length < 2) {
    return NextResponse.json(
      { error: "Имя должно содержать минимум 2 символа." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  let role: AdminRole | undefined;
  if (body.role !== undefined) {
    const parsedRole = parseRole(body.role);
    if (!parsedRole) {
      return NextResponse.json(
        { error: "Недопустимая роль сотрудника." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    role = parsedRole;
  }

  const active =
    typeof body.active === "boolean" ? body.active : undefined;

  let password: string | undefined;
  if (body.password !== undefined) {
    if (
      typeof body.password !== "string" ||
      body.password.length < 6 ||
      body.password.length > 128
    ) {
      return NextResponse.json(
        { error: "Новый пароль должен содержать 6–128 символов." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    password = body.password;
  }

  try {
    const member = await updateStaffMember(id, { name, role, active, password });
    if (!member) {
      return NextResponse.json(
        { error: "Сотрудник не найден." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }
    await appendAuditLogRow(
      "staff_update",
      maskIpAddress(getClientIp(request)),
      `[${guard.actor.role}:${guard.actor.login}] Обновлён ${member.login} (${member.role}, ${member.active ? "активен" : "отключён"})`
    );
    return NextResponse.json(
      { ok: true, member },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("PATCH /api/admin/staff failed:", error);
    return NextResponse.json(
      { error: "Не удалось обновить сотрудника." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * Deletes a staff account by query parameter ?id=... or JSON body.
 */
export async function DELETE(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "Запрос отклонён проверкой источника (CSRF)." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const guard = requireOwner(request);
  if (!guard.ok) return guard.response;

  let id = sanitizeText(request.nextUrl.searchParams.get("id"), 64);
  if (!id) {
    const parsed = await readJsonBodyWithLimit<{ id?: unknown }>(request, 4 * 1024);
    if (parsed.ok && typeof parsed.data === "object" && parsed.data !== null) {
      id = sanitizeText(parsed.data.id, 64);
    }
  }

  if (!id) {
    return NextResponse.json(
      { error: "Укажите ID сотрудника для удаления." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const deleted = await deleteStaffMember(id);
    if (!deleted) {
      return NextResponse.json(
        { error: "Сотрудник не найден." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }
    await appendAuditLogRow(
      "staff_delete",
      maskIpAddress(getClientIp(request)),
      `[${guard.actor.role}:${guard.actor.login}] Удалён сотрудник ${id}`
    );
    return NextResponse.json(
      { ok: true, id },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("DELETE /api/admin/staff failed:", error);
    return NextResponse.json(
      { error: "Не удалось удалить сотрудника." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
