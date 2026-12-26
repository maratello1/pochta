import { NextResponse } from "next/server";
import { checkDatabaseHealth } from "@/lib/db";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

/**
 * Runtime health probe verifying SQLite WAL readiness and schema version
 * without disclosing secrets, environment config, or host filesystem paths.
 */
export async function GET() {
  try {
    const dbHealth = checkDatabaseHealth();
    if (!dbHealth.ok) {
      return NextResponse.json(
        { ok: false, status: "degraded", db: "error" },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        status: "healthy",
        db: "ok",
        schemaVersion: dbHealth.schemaVersion,
        uptimeSec: Math.round(process.uptime()),
        timestamp: new Date().toISOString(),
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { ok: false, status: "unhealthy", db: "error" },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
}
