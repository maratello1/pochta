import { NextRequest, NextResponse } from "next/server";
import {
  appendAuditLogRow,
  getDatabaseDiagnostics,
  listAllReferencedUploadIds,
} from "@/lib/db";
import {
  getClientIp,
  getRequestAdminActor,
  hasAdminRole,
  maskIpAddress,
  verifySameOrigin,
} from "@/lib/security";
import {
  cleanupOrphanUploads,
  getStorageStats,
  ORPHAN_MIN_AGE_MS,
} from "@/lib/storage";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

/**
 * Returns storage counts, byte sizes, and unreferenced upload counts for /admin overview.
 */
export async function GET(request: NextRequest) {
  const actor = getRequestAdminActor(request);
  if (!actor) {
    return NextResponse.json(
      { error: "Требуется авторизация администратора." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }
  if (!hasAdminRole(actor, ["owner", "master"])) {
    return NextResponse.json(
      { error: "Статистика хранилища доступна владельцу и мастеру печати." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const referencedIds = await listAllReferencedUploadIds();
    const stats = await getStorageStats(referencedIds, ORPHAN_MIN_AGE_MS);
    const dbDiag = await getDatabaseDiagnostics();
    const safeDbDiag =
      actor.role === "owner"
        ? dbDiag
        : {
            ...dbDiag,
            counts: {
              ...dbDiag.counts,
              promos: 0,
              auditLog: 0,
            },
          };

    return NextResponse.json(
      {
        ok: true,
        stats: {
          ...stats,
          referencedUploadsCount: referencedIds.size,
          db: safeDbDiag,
        },
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("GET /api/admin/storage failed:", error);
    return NextResponse.json(
      { error: "Не удалось получить статистику хранилища." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * Removes orphan 300 DPI print originals older than 30 minutes that are not linked to any saved order or cloud draft.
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
      { error: "Очистка файлов доступна только владельцу студии." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const referencedIds = await listAllReferencedUploadIds();
    const { deletedCount, freedBytes } = await cleanupOrphanUploads(
      referencedIds,
      ORPHAN_MIN_AGE_MS
    );
    const stats = await getStorageStats(referencedIds, ORPHAN_MIN_AGE_MS);

    if (deletedCount > 0) {
      try {
        await appendAuditLogRow(
          "storage_cleanup",
          maskIpAddress(getClientIp(request)),
          `Очищено неиспользуемых 300 DPI файлов: ${deletedCount}`
        );
      } catch {
        // Non-fatal audit write failure
      }
    }

    const dbDiag = await getDatabaseDiagnostics();

    return NextResponse.json(
      {
        ok: true,
        deletedCount,
        freedBytes,
        stats: {
          ...stats,
          orphanUploadsCount: 0,
          referencedUploadsCount: referencedIds.size,
          db: dbDiag,
        },
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("POST /api/admin/storage cleanup failed:", error);
    return NextResponse.json(
      { error: "Не удалось очистить неиспользуемые файлы." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
