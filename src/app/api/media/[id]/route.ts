import { NextRequest, NextResponse } from "next/server";
import { readBinaryImage } from "@/lib/storage";

export const dynamic = "force-dynamic";

/**
 * Public read-only raster image endpoint serving admin-uploaded storefront photos.
 * Only magic-byte-verified JPEG/PNG/WebP assets are served with nosniff headers.
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const file = await readBinaryImage("media", id);

  if (!file) {
    return NextResponse.json(
      { error: "Изображение не найдено." },
      { status: 404 }
    );
  }

  return new NextResponse(new Uint8Array(file.buffer), {
    status: 200,
    headers: {
      "Content-Type": file.mimeType,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; sandbox",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
