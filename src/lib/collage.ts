export type CollageLayout =
  | "pair-h"
  | "trio-strip"
  | "grid-2x2"
  | "polaroid-date";

export interface CollageLayoutOption {
  id: CollageLayout;
  label: string;
  minPhotos: number;
  maxPhotos: number;
  hint: string;
}

export const COLLAGE_LAYOUTS: CollageLayoutOption[] = [
  {
    id: "pair-h",
    label: "2 рядом",
    minPhotos: 2,
    maxPhotos: 2,
    hint: "Два снимка бок о бок с аккуратной белой рамкой",
  },
  {
    id: "trio-strip",
    label: "3 в ряд",
    minPhotos: 3,
    maxPhotos: 3,
    hint: "Фотолента из 3 кадров для кружки или панорамы",
  },
  {
    id: "grid-2x2",
    label: "Сетка 2×2",
    minPhotos: 4,
    maxPhotos: 4,
    hint: "Классический квадратный/альбомный коллаж из 4 фото",
  },
  {
    id: "polaroid-date",
    label: "Полароид с датой",
    minPhotos: 1,
    maxPhotos: 4,
    hint: "Широкие поля снизу с подписью и датой события",
  },
];

export const DEMO_COLLAGE_SOURCES: Array<{ url: string; name: string }> = [
  { url: "/images/srv-family-frame.jpg", name: "семейный-кадр.jpg" },
  { url: "/images/port-kpop-cards.jpg", name: "kpop-карточка.jpg" },
  { url: "/images/srv-photo-cards-masks.jpg", name: "яркий-момент.jpg" },
  { url: "/images/srv-mug-classic.jpg", name: "кружка-студии.jpg" },
];

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Не удалось прочитать изображение для коллажа."));
    img.src = src;
  });
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  radius = 8
) {
  ctx.save();
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(dx, dy, dw, dh, radius);
  } else {
    ctx.rect(dx, dy, dw, dh);
  }
  ctx.clip();

  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = dw / Math.max(1, dh);
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (imgRatio > boxRatio) {
    sw = img.naturalHeight * boxRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / boxRatio;
    sy = (img.naturalHeight - sh) / 2;
  }

  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  ctx.restore();
}

/**
 * Composes 1-4 photos into a crisp print-ready collage JPEG data URL (<= ~140 KB)
 * suitable for 3D mug wraps, 2D SVG mockups, and cart/order preview persistence.
 */
export async function composeCollageDataUrl(options: {
  photoDataUrls: string[];
  layout: CollageLayout;
  caption?: string;
  dateLabel?: string;
  width?: number;
  height?: number;
}): Promise<{ dataUrl: string; width: number; height: number }> {
  const {
    photoDataUrls,
    layout,
    caption = "",
    dateLabel = "",
    width = 1200,
    height = 800,
  } = options;

  if (photoDataUrls.length === 0) {
    throw new Error("Добавьте хотя бы одно фото для создания коллажа.");
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Браузер не поддерживает Canvas 2D для сборки коллажа.");
  }

  const imgs = await Promise.all(photoDataUrls.slice(0, 4).map(loadHtmlImage));
  const getImg = (idx: number) => imgs[idx % imgs.length];

  // Crisp studio white outer sheet
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);

  const pad = 28;
  const gap = 18;

  if (layout === "pair-h") {
    const cellW = (width - pad * 2 - gap) / 2;
    const cellH = height - pad * 2;
    drawCoverImage(ctx, getImg(0), pad, pad, cellW, cellH, 14);
    drawCoverImage(ctx, getImg(1), pad + cellW + gap, pad, cellW, cellH, 14);
  } else if (layout === "trio-strip") {
    const cellW = (width - pad * 2 - gap * 2) / 3;
    const cellH = height - pad * 2;
    drawCoverImage(ctx, getImg(0), pad, pad, cellW, cellH, 12);
    drawCoverImage(ctx, getImg(1), pad + cellW + gap, pad, cellW, cellH, 12);
    drawCoverImage(ctx, getImg(2), pad + (cellW + gap) * 2, pad, cellW, cellH, 12);
  } else if (layout === "grid-2x2") {
    const cellW = (width - pad * 2 - gap) / 2;
    const cellH = (height - pad * 2 - gap) / 2;
    drawCoverImage(ctx, getImg(0), pad, pad, cellW, cellH, 12);
    drawCoverImage(ctx, getImg(1), pad + cellW + gap, pad, cellW, cellH, 12);
    drawCoverImage(ctx, getImg(2), pad, pad + cellH + gap, cellW, cellH, 12);
    drawCoverImage(
      ctx,
      getImg(3),
      pad + cellW + gap,
      pad + cellH + gap,
      cellW,
      cellH,
      12
    );
  } else {
    // Polaroid-style wide bottom strip with optional caption & date
    ctx.fillStyle = "#FAF7F2";
    ctx.fillRect(0, 0, width, height);
    const frameX = 48;
    const frameY = 36;
    const frameW = width - frameX * 2;
    const frameH = height - frameY * 2;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(frameX, frameY, frameW, frameH);
    ctx.strokeStyle = "#E7E0D6";
    ctx.lineWidth = 3;
    ctx.strokeRect(frameX, frameY, frameW, frameH);

    const innerPad = 24;
    const footerH = 128;
    const areaX = frameX + innerPad;
    const areaY = frameY + innerPad;
    const areaW = frameW - innerPad * 2;
    const areaH = frameH - innerPad - footerH;

    if (imgs.length === 1) {
      drawCoverImage(ctx, imgs[0], areaX, areaY, areaW, areaH, 8);
    } else if (imgs.length === 2) {
      const cw = (areaW - gap) / 2;
      drawCoverImage(ctx, imgs[0], areaX, areaY, cw, areaH, 8);
      drawCoverImage(ctx, imgs[1], areaX + cw + gap, areaY, cw, areaH, 8);
    } else if (imgs.length === 3) {
      const cw = (areaW - gap * 2) / 3;
      drawCoverImage(ctx, imgs[0], areaX, areaY, cw, areaH, 8);
      drawCoverImage(ctx, imgs[1], areaX + cw + gap, areaY, cw, areaH, 8);
      drawCoverImage(ctx, imgs[2], areaX + (cw + gap) * 2, areaY, cw, areaH, 8);
    } else {
      const cw = (areaW - gap) / 2;
      const ch = (areaH - gap) / 2;
      drawCoverImage(ctx, imgs[0], areaX, areaY, cw, ch, 8);
      drawCoverImage(ctx, imgs[1], areaX + cw + gap, areaY, cw, ch, 8);
      drawCoverImage(ctx, imgs[2], areaX, areaY + ch + gap, cw, ch, 8);
      drawCoverImage(ctx, imgs[3], areaX + cw + gap, areaY + ch + gap, cw, ch, 8);
    }

    const lineText = [caption.trim(), dateLabel.trim()].filter(Boolean).join("  ·  ");
    ctx.fillStyle = "#0F172A";
    ctx.font = "700 34px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      lineText || "Почта Радости · На память",
      width / 2,
      frameY + frameH - footerH / 2
    );
  }

  // Adaptive JPEG quality so dataUrl fits comfortably under ~140 KB
  const maxBytes = 140 * 1024;
  let dataUrl = "";
  for (const quality of [0.82, 0.72, 0.62, 0.52, 0.42]) {
    dataUrl = canvas.toDataURL("image/jpeg", quality);
    if (dataUrl.length <= maxBytes) {
      break;
    }
  }

  // If still oversized on ultra-detailed photos, downscale cleanly to 960×640
  if (dataUrl.length > maxBytes) {
    const small = document.createElement("canvas");
    small.width = 960;
    small.height = 640;
    const sctx = small.getContext("2d");
    if (sctx) {
      sctx.drawImage(canvas, 0, 0, small.width, small.height);
      dataUrl = small.toDataURL("image/jpeg", 0.66);
      return { dataUrl, width: small.width, height: small.height };
    }
  }

  return { dataUrl, width, height };
}
