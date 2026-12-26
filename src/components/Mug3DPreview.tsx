"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  Flame,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
} from "lucide-react";
import {
  drawCanvasFrameOverlay,
  isSafeImageDataUrl,
  resolveCanvasFontFamily,
  resolveInkHex,
  resolveSurfacePalette,
  triggerDataUrlDownload,
  type MockupCaptionStyle,
  type MockupCustomization,
} from "@/lib/mockup";

interface Mug3DPreviewProps {
  mockupType: string;
  customText: string;
  serviceLabel: string;
  customization?: MockupCustomization;
}

const LOGICAL_WIDTH = 340;
const LOGICAL_HEIGHT = 248;
const TEX_WIDTH = 520;
const TEX_HEIGHT = 210;

const WRAP_PHI_MIN = (-82 * Math.PI) / 180;
const WRAP_PHI_MAX = (70 * Math.PI) / 180;
const HANDLE_PHI = (92 * Math.PI) / 180;

function clampYaw(deg: number): number {
  return Math.max(-110, Math.min(110, deg));
}

function cubicBezier(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const mt = 1 - t;
  return (
    mt * mt * mt * p0 +
    3 * mt * mt * t * p1 +
    3 * mt * t * t * p2 +
    t * t * t * p3
  );
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split(/\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;

    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }

  return lines.slice(0, 3);
}

function buildWrapTexture(
  loadedImage: HTMLImageElement | null,
  customText: string,
  customization: MockupCustomization | undefined,
  baseHex: string,
  isDarkBase: boolean,
  isChameleon: boolean,
  heatReveal: number
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = TEX_WIDTH;
  canvas.height = TEX_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  const zoom = customization?.zoom ?? 100;
  const offsetX = customization?.offsetX ?? 0;
  const offsetY = customization?.offsetY ?? 0;
  const fitMode = customization?.fitMode ?? "cover";
  const captionStyle: MockupCaptionStyle = customization?.captionStyle ?? "light";
  const cleanText = customText.trim();

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, TEX_WIDTH, TEX_HEIGHT);

  const padX = 16;
  const padY = 12;
  const zoneW = TEX_WIDTH - padX * 2;
  const zoneH = TEX_HEIGHT - padY * 2;

  const fontFamily = resolveCanvasFontFamily(customization?.fontStyle);

  ctx.save();
  drawRoundedRectPath(ctx, padX, padY, zoneW, zoneH, 16);
  ctx.clip();

  if (loadedImage && loadedImage.width > 0 && loadedImage.height > 0) {
    ctx.fillStyle = isDarkBase ? "#1E293B" : "#FFFFFF";
    ctx.fillRect(padX, padY, zoneW, zoneH);

    const imgAspect = loadedImage.width / loadedImage.height;
    const zoneAspect = zoneW / zoneH;

    let baseDrawW = zoneW;
    let baseDrawH = zoneH;
    if (fitMode === "contain") {
      if (imgAspect > zoneAspect) {
        baseDrawW = zoneW;
        baseDrawH = zoneW / imgAspect;
      } else {
        baseDrawH = zoneH;
        baseDrawW = zoneH * imgAspect;
      }
    } else if (imgAspect > zoneAspect) {
      baseDrawH = zoneH;
      baseDrawW = zoneH * imgAspect;
    } else {
      baseDrawW = zoneW;
      baseDrawH = zoneW / imgAspect;
    }

    const scale = zoom / 100;
    const drawW = baseDrawW * scale;
    const drawH = baseDrawH * scale;
    const shiftPxX = (offsetX * 0.45 * zoneW) / 100;
    const shiftPxY = (offsetY * 0.45 * zoneH) / 100;
    const drawX = padX + (zoneW - drawW) / 2 + shiftPxX;
    const drawY = padY + (zoneH - drawH) / 2 + shiftPxY;

    ctx.drawImage(loadedImage, drawX, drawY, drawW, drawH);

    if (captionStyle !== "hidden" && cleanText.length > 0) {
      const capFontSize =
        customization?.fontStyle === "script"
          ? 24
          : customization?.fontStyle === "display"
            ? 17
            : 20;
      ctx.font = `800 ${capFontSize}px ${fontFamily}`;
      const lines = wrapTextLines(ctx, cleanText, zoneW * 0.66);
      if (lines.length > 0) {
        const lineHeight = capFontSize + 4;
        const maxLineW = Math.max(...lines.map((l) => ctx.measureText(l).width));
        const pillW = Math.min(zoneW - 32, maxLineW + 28);
        const pillH = lines.length * lineHeight + 12;
        const pillX = padX + (zoneW - pillW) / 2;
        const pillY = padY + zoneH - pillH - 12;

        ctx.fillStyle =
          captionStyle === "dark"
            ? "rgba(15, 23, 42, 0.88)"
            : "rgba(255, 255, 255, 0.92)";
        drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 10);
        ctx.fill();

        const fallbackInk = captionStyle === "dark" ? "#FFFFFF" : "#0F172A";
        ctx.fillStyle = resolveInkHex(customization?.inkColor, fallbackInk);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        lines.forEach((line, i) => {
          const ly = pillY + 6 + lineHeight * (i + 0.5);
          ctx.fillText(line, TEX_WIDTH / 2, ly);
        });
      }
    }
  } else {
    ctx.fillStyle = isDarkBase ? "#273549" : "#FFF5F6";
    ctx.fillRect(padX, padY, zoneW, zoneH);

    ctx.save();
    ctx.strokeStyle = isDarkBase
      ? "rgba(244, 63, 94, 0.7)"
      : "rgba(225, 29, 72, 0.45)";
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 6]);
    drawRoundedRectPath(ctx, padX + 4, padY + 4, zoneW - 8, zoneH - 8, 12);
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "800 13px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = isDarkBase ? "#FDA4AF" : "#E11D48";
    ctx.fillText(
      isChameleon ? "ПРОЯВИТСЯ ОТ ГОРЯЧЕГО" : "ВАШЕ ФОТО ИЛИ ПРИНТ НА КРУЖКЕ",
      TEX_WIDTH / 2,
      padY + 44
    );

    const previewStr = cleanText || "Загрузите фото или\nвведите тёплую надпись";
    const textFontSize =
      customization?.fontStyle === "script"
        ? 27
        : customization?.fontStyle === "display"
          ? 18
          : 22;
    ctx.font = `800 ${textFontSize}px ${fontFamily}`;
    const lines = wrapTextLines(ctx, previewStr, zoneW * 0.76);
    const startY = TEX_HEIGHT / 2 + 10 - ((lines.length - 1) * (textFontSize + 4)) / 2;
    const fallbackInk = isDarkBase ? "#F8FAFC" : "#0F172A";
    ctx.fillStyle = resolveInkHex(customization?.inkColor, fallbackInk);
    lines.forEach((line, idx) => {
      ctx.fillText(line, TEX_WIDTH / 2, startY + idx * (textFontSize + 6));
    });
  }

  if (customization?.framePreset && customization.framePreset !== "none") {
    drawCanvasFrameOverlay(
      ctx,
      padX,
      padY,
      zoneW,
      zoneH,
      customization.framePreset
    );
  }

  if (isChameleon && heatReveal < 100) {
    const thermoCoverAlpha = Math.max(0, Math.min(1, 1 - heatReveal / 100));
    const revealLine = TEX_HEIGHT * (1 - heatReveal / 100);
    const thermoGrad = ctx.createLinearGradient(0, 0, 0, TEX_HEIGHT);
    const softStop = Math.max(0.05, Math.min(0.95, revealLine / TEX_HEIGHT));
    thermoGrad.addColorStop(0, `rgba(22, 30, 44, ${Math.max(0.18, thermoCoverAlpha)})`);
    thermoGrad.addColorStop(softStop, `rgba(22, 30, 44, ${thermoCoverAlpha * 0.92})`);
    thermoGrad.addColorStop(
      Math.min(1, softStop + 0.18),
      `rgba(22, 30, 44, ${Math.max(0, thermoCoverAlpha * 0.12)})`
    );
    ctx.fillStyle = thermoGrad;
    ctx.fillRect(padX, padY, zoneW, zoneH);
  }

  ctx.restore();
  return canvas;
}

function drawHandle3D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  radiusX: number,
  topY: number,
  botY: number,
  ry: number,
  yawRad: number,
  handleColor: string,
  handleStrokeColor: string,
  isWood: boolean
) {
  const totalAngle = HANDLE_PHI + yawRad;
  const sinA = Math.sin(totalAngle);
  const cosA = Math.cos(totalAngle);
  const steps = 22;

  const points: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const rFrac = cubicBezier(0.88, 1.78, 1.78, 0.88, t);
    const yBase = cubicBezier(topY + 26, topY + 14, botY - 20, botY - 28, t);
    const px = cx + radiusX * rFrac * sinA;
    const py = yBase + ry * rFrac * 0.58 * cosA;
    points.push({ x: px, y: py });
  }

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Subtle shadow edge for ceramic depth
  ctx.beginPath();
  points.forEach((p, idx) => {
    if (idx === 0) ctx.moveTo(p.x + 1.5, p.y + 3);
    else ctx.lineTo(p.x + 1.5, p.y + 3);
  });
  ctx.strokeStyle = "rgba(15, 23, 42, 0.16)";
  ctx.lineWidth = 17;
  ctx.stroke();

  // Outer rim stroke
  ctx.beginPath();
  points.forEach((p, idx) => {
    if (idx === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.strokeStyle = handleStrokeColor;
  ctx.lineWidth = 16;
  ctx.stroke();

  // Main ceramic / oak handle body
  ctx.beginPath();
  points.forEach((p, idx) => {
    if (idx === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.strokeStyle = handleColor;
  ctx.lineWidth = 12.5;
  ctx.stroke();

  // Studio specular highlight on the handle outer curve
  ctx.beginPath();
  points.slice(2, -2).forEach((p, idx) => {
    if (idx === 0) ctx.moveTo(p.x - 1, p.y - 2);
    else ctx.lineTo(p.x - 1, p.y - 2);
  });
  ctx.strokeStyle = isWood
    ? "rgba(254, 243, 199, 0.38)"
    : "rgba(255, 255, 255, 0.52)";
  ctx.lineWidth = 3.2;
  ctx.stroke();

  ctx.restore();
}

/**
 * Interactive hardware-lightweight HTML5 Canvas 3D cylindrical mug preview.
 * Renders real-time cylindrical perspective wrap, handle occlusion, glaze specular highlights,
 * wood-handle finish, and thermochromic chameleon heat reveal without WebGL bloat.
 */
export function Mug3DPreview({
  mockupType,
  customText,
  serviceLabel,
  customization,
}: Mug3DPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{ startX: number; initialYaw: number } | null>(null);

  const [yawDeg, setYawDeg] = useState<number>(-14);
  const [autoSpin, setAutoSpin] = useState<boolean>(false);
  const [heatReveal, setHeatReveal] = useState<number>(82);
  const [loadedPhoto, setLoadedPhoto] = useState<{
    src: string;
    img: HTMLImageElement;
  } | null>(null);

  const isChameleon = mockupType === "mug-chameleon";
  const isWood = mockupType === "mug-wood";
  const surface = useMemo(
    () => resolveSurfacePalette(customization?.surfaceColor),
    [customization?.surfaceColor]
  );

  const safePhoto =
    customization && isSafeImageDataUrl(customization.photoDataUrl)
      ? customization.photoDataUrl
      : null;

  const activeImage =
    safePhoto && loadedPhoto?.src === safePhoto ? loadedPhoto.img : null;

  useEffect(() => {
    if (!safePhoto) {
      return;
    }

    let cancelled = false;
    const img = new window.Image();
    img.onload = () => {
      if (!cancelled) {
        setLoadedPhoto({ src: safePhoto, img });
      }
    };
    img.src = safePhoto;

    return () => {
      cancelled = true;
    };
  }, [safePhoto]);

  useEffect(() => {
    if (!autoSpin) return;
    let rafId = 0;
    let lastTime = performance.now();
    let dir = 1;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      setYawDeg((prev) => {
        let next = prev + dir * dt * 28;
        if (next >= 58) {
          next = 58;
          dir = -1;
        } else if (next <= -68) {
          next = -68;
          dir = 1;
        }
        return next;
      });
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [autoSpin]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(LOGICAL_WIDTH * dpr);
    const targetH = Math.round(LOGICAL_HEIGHT * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Subtle warm studio sweep background
    const bgGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    bgGrad.addColorStop(0, "#FAF7F2");
    bgGrad.addColorStop(0.74, "#F5EFE6");
    bgGrad.addColorStop(1, "#EDE4D8");
    ctx.fillStyle = bgGrad;
    drawRoundedRectPath(ctx, 0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT, 16);
    ctx.fill();

    const cx = 160;
    const radiusX = 66;
    const topY = 54;
    const botY = 200;
    const mugH = botY - topY;
    const ry = 15.5;
    const yawRad = (yawDeg * Math.PI) / 180;

    // Ground table contact shadow
    const shadowGrad = ctx.createRadialGradient(
      cx + 8,
      botY + ry + 3,
      8,
      cx + 8,
      botY + ry + 3,
      94
    );
    shadowGrad.addColorStop(0, "rgba(15, 23, 42, 0.24)");
    shadowGrad.addColorStop(0.55, "rgba(15, 23, 42, 0.08)");
    shadowGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.ellipse(cx + 8, botY + ry + 3, 94, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    const chameleonDarkTint =
      isChameleon && heatReveal < 95 ? "#1E293B" : surface.fillHex;
    const bodyBaseColor = isChameleon ? "#1E293B" : surface.fillHex;
    const bodyStrokeColor = isChameleon ? "#0F172A" : surface.strokeHex;
    const isDarkBase = (isChameleon && heatReveal < 45) || surface.isDark;

    const handleColor = isWood
      ? "#B45309"
      : isChameleon
        ? "#1E293B"
        : surface.id === "white"
          ? "#F8FAFC"
          : surface.fillHex;
    const handleStroke = isWood
      ? "#78350F"
      : isChameleon
        ? "#0F172A"
        : surface.strokeHex;

    const handleFront = Math.cos(HANDLE_PHI + yawRad) >= 0.04;

    if (!handleFront) {
      drawHandle3D(
        ctx,
        cx,
        radiusX,
        topY,
        botY,
        ry,
        yawRad,
        handleColor,
        handleStroke,
        isWood
      );
    }

    // Build curved outer cylinder silhouette path
    const traceCylinderPath = () => {
      ctx.beginPath();
      ctx.ellipse(cx, topY, radiusX, ry, 0, Math.PI, Math.PI * 2, false);
      ctx.lineTo(cx + radiusX, botY);
      ctx.ellipse(cx, botY, radiusX, ry, 0, 0, Math.PI, false);
      ctx.lineTo(cx - radiusX, topY);
      ctx.closePath();
    };

    // Base ceramic fill
    traceCylinderPath();
    ctx.fillStyle = chameleonDarkTint;
    ctx.fill();

    // Clip to front visible cylinder surface (lower half of top ellipse down to bottom curve)
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, topY, radiusX, ry, 0, 0, Math.PI, false);
    ctx.lineTo(cx - radiusX, botY);
    ctx.ellipse(cx, botY, radiusX, ry, 0, Math.PI, 0, true);
    ctx.closePath();
    ctx.clip();

    // Base surface gradient (gives ceramic volume even outside print wrap)
    const wallGrad = ctx.createLinearGradient(cx - radiusX, 0, cx + radiusX, 0);
    if (isDarkBase || isChameleon) {
      wallGrad.addColorStop(0, "#334155");
      wallGrad.addColorStop(0.28, "#1E293B");
      wallGrad.addColorStop(0.75, "#1E293B");
      wallGrad.addColorStop(1, "#0F172A");
    } else {
      wallGrad.addColorStop(0, "#F1F5F9");
      wallGrad.addColorStop(0.25, bodyBaseColor);
      wallGrad.addColorStop(0.75, bodyBaseColor);
      wallGrad.addColorStop(1, "#CBD5E1");
    }
    ctx.fillStyle = wallGrad;
    ctx.fillRect(cx - radiusX, topY, radiusX * 2, mugH + ry * 2);

    // Prepare curved print texture
    const texCanvas = buildWrapTexture(
      activeImage,
      customText,
      customization,
      surface.fillHex,
      surface.isDark,
      isChameleon,
      heatReveal
    );

    const wrapSpan = WRAP_PHI_MAX - WRAP_PHI_MIN;
    const stripStep = 1.5;

    for (let dx = -radiusX; dx < radiusX; dx += stripStep) {
      const clampedSin = Math.max(-0.999, Math.min(0.999, dx / radiusX));
      const alpha = Math.asin(clampedSin);
      const cosAlpha = Math.cos(alpha);
      const modelPhi = alpha - yawRad;

      if (modelPhi >= WRAP_PHI_MIN && modelPhi <= WRAP_PHI_MAX) {
        const u = (modelPhi - WRAP_PHI_MIN) / wrapSpan;
        const sx = Math.max(0, Math.min(TEX_WIDTH - 2, u * TEX_WIDTH));
        const nextAlpha = Math.asin(
          Math.max(-0.999, Math.min(0.999, (dx + stripStep) / radiusX))
        );
        const du = Math.max(0.002, (nextAlpha - alpha) / wrapSpan);
        const sw = Math.max(1, Math.min(TEX_WIDTH - sx, du * TEX_WIDTH));

        const yTopStrip = topY + ry * cosAlpha;
        const yBotStrip = botY + ry * cosAlpha;
        const colH = yBotStrip - yTopStrip;
        const dstY = yTopStrip + colH * 0.11;
        const dstH = colH * 0.80;

        ctx.drawImage(
          texCanvas,
          sx,
          0,
          sw,
          TEX_HEIGHT,
          cx + dx,
          dstY,
          stripStep + 0.6,
          dstH
        );
      }
    }

    // Physical ceramic cylindrical Lambertian lighting + specular softbox sheen
    const shadeGrad = ctx.createLinearGradient(cx - radiusX, 0, cx + radiusX, 0);
    shadeGrad.addColorStop(0, "rgba(15, 23, 42, 0.24)");
    shadeGrad.addColorStop(0.14, "rgba(255, 255, 255, 0.08)");
    shadeGrad.addColorStop(0.32, "rgba(255, 255, 255, 0.26)");
    shadeGrad.addColorStop(0.45, "rgba(255, 255, 255, 0.02)");
    shadeGrad.addColorStop(0.84, "rgba(15, 23, 42, 0.12)");
    shadeGrad.addColorStop(1, "rgba(15, 23, 42, 0.34)");
    ctx.fillStyle = shadeGrad;
    ctx.fillRect(cx - radiusX, topY, radiusX * 2, mugH + ry * 2);

    // Subtle crisp vertical studio reflection
    const specGrad = ctx.createLinearGradient(
      cx - radiusX * 0.48,
      0,
      cx - radiusX * 0.16,
      0
    );
    specGrad.addColorStop(0, "rgba(255, 255, 255, 0)");
    specGrad.addColorStop(0.45, "rgba(255, 255, 255, 0.28)");
    specGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = specGrad;
    ctx.fillRect(cx - radiusX * 0.48, topY + 6, radiusX * 0.32, mugH - 6);

    ctx.restore();

    // Concave top rim & ceramic opening ellipse
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, topY, radiusX, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = isDarkBase ? "#334155" : "#F8FAFC";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = bodyStrokeColor;
    ctx.stroke();

    // Recessed inner mug wall gradient
    const innerRx = radiusX - 4.5;
    const innerRy = ry - 2.6;
    const innerGrad = ctx.createLinearGradient(cx - innerRx, topY, cx + innerRx, topY);
    if (isDarkBase) {
      innerGrad.addColorStop(0, "#0F172A");
      innerGrad.addColorStop(0.65, "#1E293B");
      innerGrad.addColorStop(1, "#334155");
    } else {
      innerGrad.addColorStop(0, "#CBD5E1");
      innerGrad.addColorStop(0.55, "#E2E8F0");
      innerGrad.addColorStop(1, "#FFFFFF");
    }
    ctx.beginPath();
    ctx.ellipse(cx, topY + 0.8, innerRx, innerRy, 0, 0, Math.PI * 2);
    ctx.fillStyle = innerGrad;
    ctx.fill();

    // Highlight front top lip arc
    ctx.beginPath();
    ctx.ellipse(cx, topY, radiusX - 1.5, ry - 0.8, 0, 0.15, Math.PI - 0.15);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    // Crisp outer silhouette outline
    traceCylinderPath();
    ctx.strokeStyle = isDarkBase ? "rgba(15,23,42,0.75)" : "rgba(100,116,139,0.55)";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    if (handleFront) {
      drawHandle3D(
        ctx,
        cx,
        radiusX,
        topY,
        botY,
        ry,
        yawRad,
        handleColor,
        handleStroke,
        isWood
      );
    }

    // Gentle rising steam wisps for hot chameleon preview
    if (isChameleon && heatReveal >= 45) {
      const steamAlpha = ((heatReveal - 45) / 55) * 0.35;
      ctx.save();
      ctx.strokeStyle = `rgba(148, 163, 184, ${steamAlpha.toFixed(2)})`;
      ctx.lineWidth = 2.2;
      ctx.lineCap = "round";
      [-18, 4, 24].forEach((offset, idx) => {
        ctx.beginPath();
        const bx = cx + offset;
        ctx.moveTo(bx, topY - 4);
        ctx.bezierCurveTo(
          bx - 8,
          topY - 16 - idx * 3,
          bx + 10,
          topY - 28 - idx * 2,
          bx - 2,
          topY - 38 - idx * 3
        );
        ctx.stroke();
      });
      ctx.restore();
    }
  }, [
    activeImage,
    customText,
    customization,
    heatReveal,
    isChameleon,
    isWood,
    surface,
    yawDeg,
  ]);

  function handlePointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    setAutoSpin(false);
    dragRef.current = {
      startX: event.clientX,
      initialYaw: yawDeg,
    };
  }

  function handlePointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!dragRef.current) return;
    const dx = event.clientX - dragRef.current.startX;
    setYawDeg(clampYaw(Math.round(dragRef.current.initialYaw + dx * 0.65)));
  }

  function handlePointerUp() {
    dragRef.current = null;
  }

  function handleSave3dSnapshot() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const pngUrl = canvas.toDataURL("image/png");
      const slug = serviceLabel
        .toLowerCase()
        .replace(/[^a-zа-я0-9]+/gi, "-")
        .replace(/^-|-$/g, "");
      triggerDataUrlDownload(pngUrl, `3d-${slug || "mug"}.png`);
    } catch {
      // Ignore rare canvas security errors
    }
  }

  return (
    <div className="w-full max-w-[356px] space-y-2.5">
      <div className="relative mx-auto overflow-hidden rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] shadow-inner">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          aria-label={`Интерактивный 3D-превью: ${serviceLabel}`}
          title="Потяните кружку влево или вправо для вращения на 220°"
          className="block aspect-[340/248] w-full touch-none select-none cursor-grab active:cursor-grabbing"
        />
        <div className="pointer-events-none absolute bottom-2 left-2.5 rounded-full bg-white/90 px-2.5 py-0.5 font-mono-num text-[10px] font-bold text-[#0F172A] shadow-2xs border border-[#E7E0D6]">
          Поворот: {yawDeg > 0 ? `+${yawDeg}°` : `${yawDeg}°`}
        </div>
        <div className="pointer-events-none absolute top-2 right-2.5 rounded-full bg-[#0F172A]/80 px-2.5 py-0.5 text-[10px] font-bold text-white">
          Крутите пальцем / мышью
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setAutoSpin(false);
            setYawDeg(36);
          }}
          className={`inline-flex min-h-[44px] items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold transition-colors ${
            yawDeg >= 20
              ? "border-[#E11D48] bg-rose-50 text-[#E11D48]"
              : "border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#0F172A]/40"
          }`}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Слева</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setAutoSpin(false);
            setYawDeg(-14);
          }}
          className={`inline-flex min-h-[44px] items-center rounded-xl border px-3 text-[11px] font-bold transition-colors ${
            yawDeg > -30 && yawDeg < 20
              ? "border-[#E11D48] bg-rose-50 text-[#E11D48]"
              : "border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#0F172A]/40"
          }`}
        >
          Спереди
        </button>

        <button
          type="button"
          onClick={() => {
            setAutoSpin(false);
            setYawDeg(-64);
          }}
          className={`inline-flex min-h-[44px] items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold transition-colors ${
            yawDeg <= -30
              ? "border-[#E11D48] bg-rose-50 text-[#E11D48]"
              : "border-[#E7E0D6] bg-white text-[#0F172A] hover:border-[#0F172A]/40"
          }`}
        >
          <span>К ручке</span>
          <RotateCw className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => setAutoSpin((prev) => !prev)}
          aria-pressed={autoSpin}
          className={`inline-flex min-h-[44px] items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold transition-colors ${
            autoSpin
              ? "border-[#0F172A] bg-[#0F172A] text-white"
              : "border-[#E7E0D6] bg-white text-[#475569] hover:text-[#0F172A]"
          }`}
        >
          {autoSpin ? (
            <Pause className="h-3.5 w-3.5" />
          ) : (
            <Play className="h-3.5 w-3.5" />
          )}
          <span>{autoSpin ? "Пауза" : "Авто"}</span>
        </button>

        <button
          type="button"
          onClick={handleSave3dSnapshot}
          title="Скачать текущее 3D-превью кружки в PNG"
          className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#E7E0D6] bg-white px-2.5 text-[11px] font-bold text-[#0F172A] transition-colors hover:border-[#E11D48] hover:text-[#E11D48]"
        >
          <Download className="h-3.5 w-3.5" />
          <span>PNG 3D</span>
        </button>
      </div>

      {isChameleon && (
        <label className="block space-y-1 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] font-bold text-amber-950">
          <span className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <Flame className="h-3.5 w-3.5 text-[#FF6A00]" />
              <span>Нагрев кружки-хамелеона (кипяток)</span>
            </span>
            <span className="font-mono-num text-[#E11D48]">{heatReveal}%</span>
          </span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={heatReveal}
            onChange={(e) => setHeatReveal(Number(e.target.value))}
            className="w-full accent-[#FF6A00]"
          />
        </label>
      )}
    </div>
  );
}
