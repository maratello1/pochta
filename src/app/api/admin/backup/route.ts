import { NextRequest, NextResponse } from "next/server";
import { createSqliteBackupSnapshot, readStoreDb } from "@/lib/db";
import { getRequestAdminActor } from "@/lib/security";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

/**
 * Downloads a consistent hot-backup snapshot of the storefront database
 * as either binary SQLite (`VACUUM INTO`) or full JSON archive (owner role only).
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
      { error: "Выгрузка резервной копии доступна только владельцу студии." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const format = request.nextUrl.searchParams.get("format")?.toLowerCase();

  try {
    if (format === "sqlite") {
      const { buffer, filename } = await createSqliteBackupSnapshot();
      return new Response(new Uint8Array(buffer), {
        status: 200,
        headers: {
          ...NO_STORE_HEADERS,
          "Content-Type": "application/vnd.sqlite3",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Content-Length": String(buffer.byteLength),
        },
      });
    }

    const db = await readStoreDb();
    const stamp = new Date().toISOString().slice(0, 10);
    const jsonBody = JSON.stringify(db, null, 2);

    return new Response(jsonBody, {
      status: 200,
      headers: {
        ...NO_STORE_HEADERS,
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="pochta-radosti-db-${stamp}.json"`,
      },
    });
  } catch (error) {
    console.error("GET /api/admin/backup failed:", error);
    return NextResponse.json(
      { error: "Не удалось сформировать резервную копию базы данных." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
