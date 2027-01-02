import { NextRequest, NextResponse } from "next/server";
import { appendAuditLogRow } from "@/lib/db";
import {
  consumeRateLimit,
  getClientIp,
  getRequestAdminActor,
  hasAdminRole,
  maskIpAddress,
  verifySameOrigin,
} from "@/lib/security";
import {
  MAX_MEDIA_UPLOAD_BYTES,
  saveBinaryImage,
  StorageValidationError,
} from "@/lib/storage";

export const dynamic = "force-dynamic";

const MEDIA_WINDOW_MS = 10 * 60 * 1000;
const MEDIA_MAX_PER_IP = 30;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

/**
 * Admin-only uploader storing storefront product, service, and portfolio photos
 * onto persistent storage without requiring repo edits.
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
  if (!hasAdminRole(actor, ["owner", "master"])) {
    return NextResponse.json(
      { error: "Загрузка фотографий витрины доступна владельцу и мастеру печати." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const clientIp = getClientIp(request);
  const rate = consumeRateLimit(
    `admin_media_ip:${clientIp}`,
    MEDIA_MAX_PER_IP,
    MEDIA_WINDOW_MS
  );
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Слишком много загрузок фото подряд. Подождите ${rate.retryAfterSec} сек.`,
      },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          "Retry-After": String(rate.retryAfterSec),
        },
      }
    );
  }

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (
    Number.isFinite(contentLength) &&
    contentLength > MAX_MEDIA_UPLOAD_BYTES + 512 * 1024
  ) {
    return NextResponse.json(
      { error: "Максимальный размер фото витрины — 8 МБ." },
      { status: 413, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Выберите файл изображения." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (file.size <= 0 || file.size > MAX_MEDIA_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "Максимальный размер фото витрины — 8 МБ." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const saved = await saveBinaryImage("media", buffer, "catalog");

    try {
      await appendAuditLogRow(
        "catalog_media_upload",
        maskIpAddress(clientIp),
        `[${actor.role}:${actor.login}] Загружено фото ${saved.fileId}`
      );
    } catch {
      // Non-fatal audit logging failure
    }

    return NextResponse.json(
      {
        ok: true,
        fileId: saved.fileId,
        url: `/api/media/${saved.fileId}`,
        bytes: saved.bytes,
      },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    if (error instanceof StorageValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    console.error("POST /api/admin/media failed:", error);
    return NextResponse.json(
      { error: "Не удалось загрузить фотографию." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
