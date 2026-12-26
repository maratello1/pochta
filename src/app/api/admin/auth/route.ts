import { NextRequest, NextResponse } from "next/server";
import {
  appendAuditLogRow,
  authenticateStaffMember,
  setOwnerPassword,
} from "@/lib/db";
import {
  ADMIN_COOKIE_NAME,
  consumeRateLimit,
  createAdminSessionToken,
  getClientIp,
  getRequestAdminActor,
  isRateLimited,
  maskIpAddress,
  readJsonBodyWithLimit,
  resetRateLimit,
  revokeAdminSessionToken,
  sanitizeText,
  verifyAdminPassword,
  verifySameOrigin,
} from "@/lib/security";
import type { AdminActor } from "@/types/cms";

export const dynamic = "force-dynamic";

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 5;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

async function recordAuthAudit(action: string, ip: string, detail: string) {
  try {
    await appendAuditLogRow(action, maskIpAddress(ip), detail);
  } catch {
    // Non-fatal audit logging failure should never block auth flow
  }
}

function isSecureTransport(request: NextRequest): boolean {
  const forwardedProto = request.headers.get("x-forwarded-proto");
  if (forwardedProto) {
    return forwardedProto.split(",")[0]?.trim().toLowerCase() === "https";
  }
  return request.url.startsWith("https://");
}

/**
 * Returns current admin/staff authentication state and active RBAC actor.
 */
export async function GET(request: NextRequest) {
  const actor = getRequestAdminActor(request);
  return NextResponse.json(
    { authenticated: Boolean(actor), actor },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}

/**
 * Authenticates owner or staff login with scrypt/timingSafeEqual check,
 * dual-factor brute-force rate limiting, CSRF same-origin validation,
 * and an HttpOnly SameSite=Strict HMAC-SHA256 role session cookie.
 */
export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "Запрос отклонён проверкой источника (CSRF)." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const clientIp = getClientIp(request);
  const ipLimit = isRateLimited(
    `login_ip:${clientIp}`,
    LOGIN_MAX_ATTEMPTS,
    LOGIN_WINDOW_MS
  );

  if (ipLimit.limited) {
    return NextResponse.json(
      {
        error: `Слишком много неудачных попыток входа. Повторите через ${ipLimit.retryAfterSec} сек.`,
      },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          "Retry-After": String(ipLimit.retryAfterSec),
        },
      }
    );
  }

  const parsedBody = await readJsonBodyWithLimit<{
    login?: unknown;
    password?: unknown;
  }>(request, 4 * 1024);
  if (!parsedBody.ok) {
    return NextResponse.json(
      { error: parsedBody.error },
      { status: parsedBody.status, headers: NO_STORE_HEADERS }
    );
  }
  const body = parsedBody.data;
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Ожидался валидный JSON." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const rawLogin = sanitizeText(body.login, 40).toLowerCase();
  const targetAcct =
    !rawLogin || rawLogin === "owner" || rawLogin === "admin"
      ? "owner"
      : rawLogin;
  const acctLimit = isRateLimited(
    `login_ip_acct:${clientIp}:${targetAcct}`,
    LOGIN_MAX_ATTEMPTS,
    LOGIN_WINDOW_MS
  );
  if (acctLimit.limited) {
    return NextResponse.json(
      {
        error: `Слишком много неудачных попыток входа. Повторите через ${acctLimit.retryAfterSec} сек.`,
      },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          "Retry-After": String(acctLimit.retryAfterSec),
        },
      }
    );
  }

  let actorWithVersion: (AdminActor & { tokenVersion?: number }) | null = null;

  if (targetAcct === "owner" && verifyAdminPassword(body.password)) {
    actorWithVersion = {
      role: "owner",
      login: "owner",
      name: "Владелец студии",
    };
  } else if (typeof body.password === "string" && body.password.length > 0) {
    actorWithVersion = await authenticateStaffMember(
      rawLogin || "owner",
      body.password
    );
  }

  if (!actorWithVersion) {
    consumeRateLimit(`login_ip:${clientIp}`, LOGIN_MAX_ATTEMPTS, LOGIN_WINDOW_MS);
    consumeRateLimit(
      `login_ip_acct:${clientIp}:${targetAcct}`,
      LOGIN_MAX_ATTEMPTS,
      LOGIN_WINDOW_MS
    );
    await recordAuthAudit(
      "admin_login_fail",
      clientIp,
      rawLogin
        ? `Неверный логин или пароль (${rawLogin})`
        : "Неверный пароль администратора"
    );
    return NextResponse.json(
      { error: "Неверный логин или пароль сотрудника." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const actor: AdminActor = {
    role: actorWithVersion.role,
    login: actorWithVersion.login,
    name: actorWithVersion.name,
  };

  if (actor.role === "owner") {
    resetRateLimit(`login_ip:${clientIp}`);
  }
  resetRateLimit(`login_ip_acct:${clientIp}:${targetAcct}`);
  await recordAuthAudit(
    "admin_login_ok",
    clientIp,
    `[${actor.role}:${actor.login}] Вход в панель администратора`
  );

  const token = createAdminSessionToken(actorWithVersion);
  const response = NextResponse.json(
    { ok: true, actor },
    { status: 200, headers: NO_STORE_HEADERS }
  );

  response.cookies.set(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: isSecureTransport(request),
    path: "/",
    maxAge: 8 * 60 * 60,
  });

  return response;
}

/**
 * Rotates the primary studio owner's password in SQLite (scrypt) and invalidates all older owner cookies.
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
      { error: "Требуется авторизация администратора." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }
  if (actor.role !== "owner" || actor.login !== "owner") {
    return NextResponse.json(
      { error: "Смена главного пароля доступна только основному аккаунту владельца." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const clientIp = getClientIp(request);
  const rotateLimit = isRateLimited(
    `owner_pw_rotate:${clientIp}`,
    LOGIN_MAX_ATTEMPTS,
    LOGIN_WINDOW_MS
  );
  if (rotateLimit.limited) {
    return NextResponse.json(
      {
        error: `Слишком много попыток смены пароля. Подождите ${rotateLimit.retryAfterSec} сек.`,
      },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          "Retry-After": String(rotateLimit.retryAfterSec),
        },
      }
    );
  }

  const parsed = await readJsonBodyWithLimit<{
    currentPassword?: unknown;
    newPassword?: unknown;
  }>(request, 4 * 1024);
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

  const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
  if (newPassword.length < 8 || newPassword.length > 128) {
    return NextResponse.json(
      { error: "Новый пароль владельца должен содержать от 8 до 128 символов." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (!verifyAdminPassword(body.currentPassword)) {
    consumeRateLimit(
      `owner_pw_rotate:${clientIp}`,
      LOGIN_MAX_ATTEMPTS,
      LOGIN_WINDOW_MS
    );
    await recordAuthAudit(
      "owner_pw_rotate_fail",
      clientIp,
      "Неверный текущий пароль при попытке смены главного пароля"
    );
    return NextResponse.json(
      { error: "Текущий пароль указан неверно." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  resetRateLimit(`owner_pw_rotate:${clientIp}`);
  const prevToken = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
  const nextTv = await setOwnerPassword(newPassword);
  revokeAdminSessionToken(prevToken);

  await recordAuthAudit(
    "owner_pw_rotated",
    clientIp,
    "[owner:owner] Главный пароль владельца обновлён (предыдущие сессии отозваны)"
  );

  const freshToken = createAdminSessionToken({
    role: "owner",
    login: "owner",
    name: actor.name,
    tokenVersion: nextTv,
  });

  const response = NextResponse.json(
    { ok: true, actor },
    { status: 200, headers: NO_STORE_HEADERS }
  );
  response.cookies.set(ADMIN_COOKIE_NAME, freshToken, {
    httpOnly: true,
    sameSite: "strict",
    secure: isSecureTransport(request),
    path: "/",
    maxAge: 8 * 60 * 60,
  });
  return response;
}

/**
 * Terminates the admin session by clearing the HttpOnly cookie.
 */
export async function DELETE(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "Запрос отклонён проверкой источника (CSRF)." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const existingToken = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
  revokeAdminSessionToken(existingToken);
  if (existingToken) {
    await recordAuthAudit("admin_logout", getClientIp(request), "Выход из админ-панели");
  }

  const response = NextResponse.json(
    { ok: true },
    { status: 200, headers: NO_STORE_HEADERS }
  );

  response.cookies.set(ADMIN_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "strict",
    secure: isSecureTransport(request),
    path: "/",
    maxAge: 0,
  });

  return response;
}
