import { NextRequest, NextResponse } from "next/server";
import { getRequestAdminActor, hasAdminRole, verifySameOrigin } from "@/lib/security";
import { MAX_MEDIA_UPLOAD_BYTES, saveBinaryImage } from "@/lib/storage";

export const dynamic = "force-dynamic";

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
    const message =
      error instanceof Error
        ? error.message
        : "Не удалось загрузить фотографию.";
    return NextResponse.json(
      { error: message },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
}
