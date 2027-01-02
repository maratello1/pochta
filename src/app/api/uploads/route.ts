import { NextRequest, NextResponse } from "next/server";
import { listAllReferencedUploadIds } from "@/lib/db";
import { consumeRateLimit, getClientIp, verifySameOrigin } from "@/lib/security";
import {
  enforceUploadsQuota,
  MAX_PRINT_UPLOAD_BYTES,
  saveBinaryImage,
  StorageValidationError,
} from "@/lib/storage";

export const dynamic = "force-dynamic";

const UPLOAD_WINDOW_MS = 10 * 60 * 1000;
const UPLOAD_MAX_PER_IP = 15;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

/**
 * Accepts original full-resolution raster customer photos (JPG/PNG/WebP up to 10 MB)
 * for print orders, validating magic bytes before saving privately for admin download.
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
    `uploads_ip:${clientIp}`,
    UPLOAD_MAX_PER_IP,
    UPLOAD_WINDOW_MS
  );
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Слишком много загрузок подряд. Подождите ${rate.retryAfterSec} сек.`,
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
    contentLength > MAX_PRINT_UPLOAD_BYTES + 512 * 1024
  ) {
    return NextResponse.json(
      { error: "Размер файла для печати не должен превышать 10 МБ." },
      { status: 413, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Не передан файл изображения." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (file.size <= 0 || file.size > MAX_PRINT_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "Размер файла для печати не должен превышать 10 МБ." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const referencedIds = await listAllReferencedUploadIds();
    const quota = await enforceUploadsQuota(file.size, referencedIds);
    if (!quota.allowed) {
      return NextResponse.json(
        {
          error:
            "Хранилище временных макетов переполнено. Пожалуйста, оформите заказ через WhatsApp или повторите позже.",
        },
        { status: 507, headers: NO_STORE_HEADERS }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const saved = await saveBinaryImage("uploads", buffer, "print");

    return NextResponse.json(
      {
        ok: true,
        fileId: saved.fileId,
        mimeType: saved.mimeType,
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
    console.error("POST /api/uploads failed:", error);
    return NextResponse.json(
      { error: "Не удалось сохранить оригинал изображения." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
