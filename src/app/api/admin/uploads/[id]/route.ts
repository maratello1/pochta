import { NextRequest, NextResponse } from "next/server";
import { getRequestAdminActor, hasAdminRole } from "@/lib/security";
import { readBinaryImage } from "@/lib/storage";

export const dynamic = "force-dynamic";

/**
 * Authenticated download route for full-res customer print originals (owner and master roles only).
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = getRequestAdminActor(request);
  if (!actor) {
    return NextResponse.json(
      { error: "Требуется авторизация администратора." },
      { status: 401 }
    );
  }
  if (!hasAdminRole(actor, ["owner", "master"])) {
    return NextResponse.json(
      { error: "Оригиналы 300 DPI доступны владельцу и мастеру печати." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const file = await readBinaryImage("uploads", id);

  if (!file) {
    return NextResponse.json(
      { error: "Оригинал файла не найден." },
      { status: 404 }
    );
  }

  return new NextResponse(new Uint8Array(file.buffer), {
    status: 200,
    headers: {
      "Content-Type": file.mimeType,
      "Content-Disposition": `attachment; filename="${file.fileId}"`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; sandbox",
      "Cache-Control": "private, no-store, no-cache",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
    },
  });
}
