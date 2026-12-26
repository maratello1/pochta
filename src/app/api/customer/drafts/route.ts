import { NextRequest, NextResponse } from "next/server";
import {
  deleteCustomerDraft,
  listCustomerDrafts,
  saveCustomerDraft,
} from "@/lib/db";
import { resolveDesignerAssistMode, resolveTextileSize } from "@/lib/mockup";
import {
  consumeRateLimit,
  getClientIp,
  getRequestCustomerActor,
  readJsonBodyWithLimit,
  sanitizeText,
  sanitizeUploadedPhotoDataUrl,
  sanitizeUploadId,
  verifySameOrigin,
} from "@/lib/security";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

function sanitizeDraftCustomization(raw: unknown): Record<string, unknown> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return {
      zoom: 100,
      offsetX: 0,
      offsetY: 0,
      fitMode: "cover",
    };
  }
  const obj = raw as Record<string, unknown>;
  const zoom = Number(obj.zoom);
  const offsetX = Number(obj.offsetX);
  const offsetY = Number(obj.offsetY);
  const photoWidth = Number(obj.photoWidth);
  const photoHeight = Number(obj.photoHeight);

  const out: Record<string, unknown> = {
    zoom: Number.isFinite(zoom) ? Math.max(50, Math.min(200, Math.round(zoom))) : 100,
    offsetX: Number.isFinite(offsetX) ? Math.max(-100, Math.min(100, Math.round(offsetX))) : 0,
    offsetY: Number.isFinite(offsetY) ? Math.max(-100, Math.min(100, Math.round(offsetY))) : 0,
    fitMode: obj.fitMode === "contain" ? "contain" : "cover",
  };

  const photoDataUrl = sanitizeUploadedPhotoDataUrl(obj.photoDataUrl);
  if (photoDataUrl) out.photoDataUrl = photoDataUrl;

  const photoName = sanitizeText(obj.photoName, 80);
  if (photoName) out.photoName = photoName;

  if (Number.isFinite(photoWidth) && photoWidth > 0) {
    out.photoWidth = Math.round(photoWidth);
  }
  if (Number.isFinite(photoHeight) && photoHeight > 0) {
    out.photoHeight = Math.round(photoHeight);
  }

  const originalPhotoId = sanitizeUploadId(obj.originalPhotoId);
  if (originalPhotoId) out.originalPhotoId = originalPhotoId;

  if (
    obj.surfaceColor === "white" ||
    obj.surfaceColor === "cream" ||
    obj.surfaceColor === "pink" ||
    obj.surfaceColor === "black"
  ) {
    out.surfaceColor = obj.surfaceColor;
  }
  if (
    obj.captionStyle === "light" ||
    obj.captionStyle === "dark" ||
    obj.captionStyle === "hidden"
  ) {
    out.captionStyle = obj.captionStyle;
  }
  if (
    obj.fontStyle === "sans" ||
    obj.fontStyle === "display" ||
    obj.fontStyle === "script"
  ) {
    out.fontStyle = obj.fontStyle;
  }
  if (
    obj.inkColor === "auto" ||
    obj.inkColor === "slate" ||
    obj.inkColor === "rose" ||
    obj.inkColor === "amber" ||
    obj.inkColor === "white"
  ) {
    out.inkColor = obj.inkColor;
  }
  if (
    obj.printZone === "front-a4" ||
    obj.printZone === "back-a4" ||
    obj.printZone === "large-a3"
  ) {
    out.printZone = obj.printZone;
  }
  const textileSize = resolveTextileSize(obj.textileSize);
  if (textileSize) out.textileSize = textileSize;

  if (
    obj.framePreset === "none" ||
    obj.framePreset === "polaroid" ||
    obj.framePreset === "postal-stamp" ||
    obj.framePreset === "gold-award" ||
    obj.framePreset === "heart-badge"
  ) {
    out.framePreset = obj.framePreset;
  }
  out.designerAssist = resolveDesignerAssistMode(obj.designerAssist);

  return out;
}

/**
 * Lists authenticated customer's cloud mockup drafts.
 */
export async function GET(request: NextRequest) {
  const actor = getRequestCustomerActor(request);
  if (!actor) {
    return NextResponse.json(
      { error: "Требуется вход в личный кабинет клиента." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const drafts = await listCustomerDrafts(actor.phoneNormalized);
    return NextResponse.json(
      { ok: true, drafts },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("GET /api/customer/drafts failed:", error);
    return NextResponse.json(
      { error: "Не удалось загрузить облачные макеты." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * Saves or updates a mockup draft in SQLite scoped exclusively to the authenticated customer phone.
 */
export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "Запрос отклонён проверкой источника (CSRF)." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const actor = getRequestCustomerActor(request);
  if (!actor) {
    return NextResponse.json(
      { error: "Требуется вход в личный кабинет клиента." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const phoneLimit = consumeRateLimit(
    `drafts_write:${actor.phoneNormalized}`,
    30,
    60 * 1000
  );
  if (!phoneLimit.allowed) {
    return NextResponse.json(
      {
        error: `Слишком много сохранений макета. Повторите через ${phoneLimit.retryAfterSec} сек.`,
      },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          "Retry-After": String(phoneLimit.retryAfterSec),
        },
      }
    );
  }

  const ipLimit = consumeRateLimit(
    `drafts_ip:${getClientIp(request)}`,
    60,
    60 * 1000
  );
  if (!ipLimit.allowed) {
    return NextResponse.json(
      {
        error: `Слишком много запросов сохранения макета. Повторите через ${ipLimit.retryAfterSec} сек.`,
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

  const parsed = await readJsonBodyWithLimit<{
    id?: unknown;
    title?: unknown;
    serviceId?: unknown;
    serviceLabel?: unknown;
    customText?: unknown;
    customization?: unknown;
  }>(request, 256 * 1024);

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

  const id = sanitizeText(body.id, 64) || undefined;
  const serviceId = sanitizeText(body.serviceId, 64) || undefined;
  const serviceLabel = sanitizeText(body.serviceLabel, 80) || "Макет студии";
  const title = sanitizeText(body.title, 80) || serviceLabel;
  const customText = sanitizeText(body.customText, 240);
  const customizationObj = sanitizeDraftCustomization(body.customization);
  const customizationJson = JSON.stringify(customizationObj);

  if (Buffer.byteLength(customizationJson, "utf8") > 240 * 1024) {
    return NextResponse.json(
      { error: "Размер макета превышает допустимый лимит." },
      { status: 413, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const draft = await saveCustomerDraft(actor.phoneNormalized, {
      id,
      title,
      serviceId,
      serviceLabel,
      customText,
      customizationJson,
    });
    return NextResponse.json(
      { ok: true, draft },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("POST /api/customer/drafts failed:", error);
    return NextResponse.json(
      { error: "Не удалось сохранить макет в облако." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * Deletes a cloud mockup draft belonging to the authenticated customer.
 */
export async function DELETE(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "Запрос отклонён проверкой источника (CSRF)." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const actor = getRequestCustomerActor(request);
  if (!actor) {
    return NextResponse.json(
      { error: "Требуется вход в личный кабинет клиента." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const deleteLimit = consumeRateLimit(
    `drafts_write:${actor.phoneNormalized}`,
    30,
    60 * 1000
  );
  if (!deleteLimit.allowed) {
    return NextResponse.json(
      {
        error: `Слишком много операций с макетами. Повторите через ${deleteLimit.retryAfterSec} сек.`,
      },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          "Retry-After": String(deleteLimit.retryAfterSec),
        },
      }
    );
  }

  let draftId = sanitizeText(request.nextUrl.searchParams.get("id"), 64);
  if (!draftId) {
    const parsed = await readJsonBodyWithLimit<{ id?: unknown }>(request, 4 * 1024);
    if (parsed.ok && typeof parsed.data === "object" && parsed.data !== null) {
      draftId = sanitizeText(parsed.data.id, 64);
    }
  }

  if (!draftId) {
    return NextResponse.json(
      { error: "Укажите идентификатор макета для удаления." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const deleted = await deleteCustomerDraft(actor.phoneNormalized, draftId);
    if (!deleted) {
      return NextResponse.json(
        { error: "Макет не найден или принадлежит другому профилю." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }
    return NextResponse.json(
      { ok: true, id: draftId },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("DELETE /api/customer/drafts failed:", error);
    return NextResponse.json(
      { error: "Не удалось удалить макет." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
