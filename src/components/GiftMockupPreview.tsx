"use client";

import React, { useRef } from "react";
import {
  isSafeImageDataUrl,
  resolveFontOption,
  resolveFrameOption,
  resolveInkHex,
  resolveSurfacePalette,
  type MockupCaptionStyle,
  type MockupCustomization,
} from "@/lib/mockup";

interface GiftMockupPreviewProps {
  mockupType: string;
  customText: string;
  serviceLabel: string;
  customization?: MockupCustomization;
  onChangeCustomization?: (next: MockupCustomization) => void;
}

interface PrintZoneProps {
  x: number;
  y: number;
  width: number;
  height: number;
  roundedClass?: string;
  safePhoto: string | null;
  displayText: string;
  zoom: number;
  offsetX: number;
  offsetY: number;
  fitMode: "cover" | "contain";
  captionStyle: MockupCaptionStyle;
  darkSurface?: boolean;
  captionPrefix?: string;
  customization?: MockupCustomization;
  onChangeCustomization?: (next: MockupCustomization) => void;
}

function clampOffset(value: number): number {
  return Math.max(-50, Math.min(50, Math.round(value)));
}

function PrintZoneForeign({
  x,
  y,
  width,
  height,
  roundedClass = "rounded-lg",
  safePhoto,
  displayText,
  zoom,
  offsetX,
  offsetY,
  fitMode,
  captionStyle,
  darkSurface = false,
  captionPrefix,
  customization,
  onChangeCustomization,
}: PrintZoneProps) {
  const dragStateRef = useRef<{
    startX: number;
    startY: number;
    initialOffsetX: number;
    initialOffsetY: number;
  } | null>(null);

  const canDragPhoto = Boolean(safePhoto && customization && onChangeCustomization);
  const framePreset = customization?.framePreset ?? "none";
  const frameOption = resolveFrameOption(framePreset);

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (!canDragPhoto || !customization) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStateRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      initialOffsetX: customization.offsetX,
      initialOffsetY: customization.offsetY,
    };
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!dragStateRef.current || !customization || !onChangeCustomization) return;
    const dx = event.clientX - dragStateRef.current.startX;
    const dy = event.clientY - dragStateRef.current.startY;
    const nextX = clampOffset(dragStateRef.current.initialOffsetX + dx * 0.45);
    const nextY = clampOffset(dragStateRef.current.initialOffsetY + dy * 0.45);

    if (nextX !== customization.offsetX || nextY !== customization.offsetY) {
      onChangeCustomization({
        ...customization,
        offsetX: nextX,
        offsetY: nextY,
      });
    }
  }

  function handlePointerUp() {
    dragStateRef.current = null;
  }

  return (
    <foreignObject x={x} y={y} width={width} height={height}>
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        title={canDragPhoto ? "Потяните фото для точного сдвига" : undefined}
        className={`relative flex h-full w-full select-none items-center justify-center overflow-hidden ${roundedClass} ${
          canDragPhoto ? "touch-none cursor-grab active:cursor-grabbing" : ""
        }`}
      >
        {safePhoto ? (
          <>
            <div
              className="absolute inset-0 transition-transform duration-75 ease-out"
              style={{
                backgroundImage: `url("${safePhoto}")`,
                backgroundSize: fitMode === "contain" ? "contain" : "cover",
                backgroundPosition: "center",
                backgroundRepeat: "no-repeat",
                transform: `translate(${offsetX * 0.45}%, ${offsetY * 0.45}%) scale(${zoom / 100})`,
              }}
            />
            {captionStyle !== "hidden" && displayText.trim().length > 0 && (
              <div className="pointer-events-none absolute inset-x-1.5 bottom-1.5 flex justify-center">
                <span
                  className={`max-w-full rounded-md px-1.5 py-0.5 text-center text-[9px] font-extrabold leading-tight shadow-xs break-words ${
                    captionStyle === "dark"
                      ? "bg-[#111318]/88 text-white"
                      : "bg-white/92 text-[#111318]"
                  }`}
                >
                  {displayText}
                </span>
              </div>
            )}
          </>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center p-1.5 text-center">
            {captionPrefix && (
              <span
                className={`mb-1 text-[8px] font-extrabold uppercase tracking-wider ${
                  darkSurface ? "text-rose-300" : "text-[#E11D48]"
                }`}
              >
                {captionPrefix}
              </span>
            )}
            <span
              className={`text-[10px] font-bold leading-tight break-words ${
                darkSurface ? "text-white" : "text-[#111318]"
              }`}
            >
              {displayText || "Ваше фото и тёплая надпись"}
            </span>
          </div>
        )}

        {framePreset !== "none" && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 ${roundedClass} ${
              framePreset === "polaroid"
                ? "border-[5px] border-white/95 shadow-inner"
                : framePreset === "postal-stamp"
                  ? "border-2 border-dashed border-[#E11D48]"
                  : framePreset === "gold-award"
                    ? "border-2 border-[#D97706] ring-1 ring-inset ring-amber-300"
                    : "border-2 border-[#EC4899]"
            }`}
          >
            {frameOption.badgeText && (
              <span
                className="absolute right-1 top-1 rounded px-1 py-0.5 text-[7px] font-extrabold tracking-wider text-white shadow-2xs"
                style={{
                  backgroundColor:
                    framePreset === "polaroid" ? "#111318" : frameOption.borderHex,
                }}
              >
                {frameOption.badgeText}
              </span>
            )}
          </div>
        )}
      </div>
    </foreignObject>
  );
}

/**
 * Interactive SVG mockup preview shared between the homepage calculator and /services/[id] pages.
 * Renders the customer's uploaded raster photo, drag-to-pan coordinates, surface color, and custom caption.
 */
export function GiftMockupPreview({
  mockupType,
  customText,
  serviceLabel,
  customization,
  onChangeCustomization,
}: GiftMockupPreviewProps) {
  const safePhoto =
    customization && isSafeImageDataUrl(customization.photoDataUrl)
      ? customization.photoDataUrl
      : null;
  const zoom = customization?.zoom ?? 100;
  const offsetX = customization?.offsetX ?? 0;
  const offsetY = customization?.offsetY ?? 0;
  const fitMode = customization?.fitMode ?? "cover";
  const captionStyle = customization?.captionStyle ?? "light";
  const surface = resolveSurfacePalette(customization?.surfaceColor);
  const fontOption = resolveFontOption(customization?.fontStyle);
  const explicitInk =
    customization?.inkColor && customization.inkColor !== "auto"
      ? resolveInkHex(customization.inkColor, "#111318")
      : null;
  const displayText =
    customText.trim() || (safePhoto ? "" : "Ваше фото или\nтёплая надпись");

  const commonZoneProps = {
    safePhoto,
    displayText,
    zoom,
    offsetX,
    offsetY,
    fitMode,
    captionStyle,
    customization,
    onChangeCustomization,
  };

  const renderSvg = () => {
    if (
    mockupType === "mug" ||
    mockupType === "mug-wood" ||
    mockupType === "mug-chameleon"
  ) {
    const isChameleon = mockupType === "mug-chameleon";
    const isWood = mockupType === "mug-wood";
    const mugBodyFill = isChameleon ? "#1E293B" : surface.fillHex;
    const mugBodyStroke = isChameleon ? "#111318" : surface.strokeHex;
    const isDarkMug = isChameleon || surface.isDark;

    return (
      <svg
        viewBox="0 0 360 250"
        className="h-full w-full max-w-sm"
        role="img"
        aria-label={`Превью: ${serviceLabel}`}
      >
        <rect
          x="20"
          y="20"
          width="320"
          height="210"
          rx="20"
          fill="#F4F5F7"
          stroke="#E4E7EC"
          strokeWidth="2"
        />
        <ellipse cx="170" cy="202" rx="82" ry="12" fill="#E4E7EC" />
        <path
          d="M235 84 C272 84, 276 160, 235 160"
          fill="none"
          stroke={isWood ? "#B45309" : isChameleon ? "#1E293B" : surface.strokeHex}
          strokeWidth="16"
          strokeLinecap="round"
        />
        <rect
          x="96"
          y="62"
          width="142"
          height="136"
          rx="16"
          fill={mugBodyFill}
          stroke={mugBodyStroke}
          strokeWidth="3"
        />
        <rect
          x="108"
          y="76"
          width="118"
          height="106"
          rx="10"
          fill={isDarkMug ? "#334155" : "#FFF1F2"}
          stroke={safePhoto ? "#CBD5E1" : isDarkMug ? "#F43F5E" : "#FDA4AF"}
          strokeDasharray={safePhoto ? undefined : "4 4"}
          strokeWidth="1.5"
        />
        <PrintZoneForeign
          x={110}
          y={78}
          width={114}
          height={102}
          roundedClass="rounded-lg"
          darkSurface={isDarkMug}
          captionPrefix={isChameleon ? "Проявится от горячего" : "Ваше фото / принт"}
          {...commonZoneProps}
        />
        <rect
          x="102"
          y="68"
          width="16"
          height="122"
          rx="8"
          fill="white"
          opacity="0.18"
          pointerEvents="none"
        />
      </svg>
    );
  }

  if (
    mockupType === "tshirt" ||
    mockupType === "tshirt-text" ||
    mockupType === "shopper"
  ) {
    const isShopper = mockupType === "shopper";
    const textileFill =
      isShopper && surface.id === "white" ? "#FEF3C7" : surface.fillHex;
    const textileStroke =
      isShopper && surface.id === "white" ? "#D97706" : surface.strokeHex;

    return (
      <svg
        viewBox="0 0 360 250"
        className="h-full w-full max-w-sm"
        role="img"
        aria-label={`Превью: ${serviceLabel}`}
      >
        <rect
          x="20"
          y="20"
          width="320"
          height="210"
          rx="20"
          fill="#F4F5F7"
          stroke="#E4E7EC"
          strokeWidth="2"
        />
        {isShopper ? (
          <>
            <path
              d="M145 78 C145 45, 215 45, 215 78"
              fill="none"
              stroke={textileStroke}
              strokeWidth="8"
            />
            <rect
              x="112"
              y="78"
              width="136"
              height="132"
              rx="10"
              fill={textileFill}
              stroke={textileStroke}
              strokeWidth="2.5"
            />
          </>
        ) : (
          <path
            d="M126 52 L152 44 C162 56, 198 56, 208 44 L234 52 L274 88 L250 116 L232 98 L232 206 L128 206 L128 98 L110 116 L86 88 Z"
            fill={textileFill}
            stroke={textileStroke}
            strokeWidth="3"
          />
        )}
        <rect
          x="136"
          y="94"
          width="88"
          height="84"
          rx="8"
          fill={surface.isDark ? "#334155" : "#FFF1F2"}
          stroke={safePhoto ? "#CBD5E1" : "#E11D48"}
          strokeDasharray={safePhoto ? undefined : "4 4"}
          strokeWidth="1.5"
        />
        <PrintZoneForeign
          x={138}
          y={96}
          width={84}
          height={80}
          roundedClass="rounded-md"
          darkSurface={surface.isDark}
          captionPrefix={isShopper ? "Принт на шоппер" : "Печать DTF / фото"}
          {...commonZoneProps}
        />
      </svg>
    );
  }

  if (mockupType === "pillow") {
    return (
      <svg
        viewBox="0 0 360 250"
        className="h-full w-full max-w-sm"
        role="img"
        aria-label={`Превью: ${serviceLabel}`}
      >
        <rect
          x="20"
          y="20"
          width="320"
          height="210"
          rx="20"
          fill="#F4F5F7"
          stroke="#E4E7EC"
          strokeWidth="2"
        />
        <path
          d="M94 50 C140 42, 220 42, 266 50 C274 96, 274 154, 266 200 C220 208, 140 208, 94 200 C86 154, 86 96, 94 50 Z"
          fill={surface.fillHex}
          stroke={surface.strokeHex}
          strokeWidth="3"
        />
        <rect
          x="106"
          y="60"
          width="148"
          height="130"
          rx="14"
          fill={surface.isDark ? "#334155" : "#FFF1F2"}
          stroke={safePhoto ? "#E2E8F0" : "#FDA4AF"}
          strokeDasharray={safePhoto ? undefined : "4 4"}
          strokeWidth="1.5"
        />
        <PrintZoneForeign
          x={108}
          y={62}
          width={144}
          height={126}
          roundedClass="rounded-xl"
          darkSurface={surface.isDark}
          captionPrefix="Подушка 40×40 см"
          {...commonZoneProps}
        />
      </svg>
    );
  }

  if (mockupType === "puzzle") {
    return (
      <svg
        viewBox="0 0 360 250"
        className="h-full w-full max-w-sm"
        role="img"
        aria-label={`Превью: ${serviceLabel}`}
      >
        <rect
          x="20"
          y="20"
          width="320"
          height="210"
          rx="20"
          fill="#F4F5F7"
          stroke="#E4E7EC"
          strokeWidth="2"
        />
        <rect
          x="74"
          y="46"
          width="212"
          height="158"
          rx="12"
          fill={surface.fillHex}
          stroke={surface.strokeHex}
          strokeWidth="3"
        />
        <PrintZoneForeign
          x={78}
          y={50}
          width={204}
          height={150}
          roundedClass="rounded-lg"
          darkSurface={surface.isDark}
          captionPrefix="Фотопазл А5 / магнитный А3"
          {...commonZoneProps}
        />
        <g
          stroke="#FFFFFF"
          strokeOpacity="0.65"
          strokeWidth="1.5"
          fill="none"
          pointerEvents="none"
        >
          <line x1="146" y1="50" x2="146" y2="200" />
          <line x1="214" y1="50" x2="214" y2="200" />
          <line x1="78" y1="100" x2="282" y2="100" />
          <line x1="78" y1="150" x2="282" y2="150" />
        </g>
      </svg>
    );
  }

  if (mockupType === "ny-ball") {
    return (
      <svg
        viewBox="0 0 360 250"
        className="h-full w-full max-w-sm"
        role="img"
        aria-label={`Превью: ${serviceLabel}`}
      >
        <rect
          x="20"
          y="20"
          width="320"
          height="210"
          rx="20"
          fill="#F4F5F7"
          stroke="#E4E7EC"
          strokeWidth="2"
        />
        <line x1="180" y1="22" x2="180" y2="54" stroke="#B45309" strokeWidth="2.5" />
        <rect x="166" y="48" width="28" height="14" rx="4" fill="#D97706" />
        <circle
          cx="180"
          cy="134"
          r="76"
          fill={surface.fillHex}
          stroke="#E11D48"
          strokeWidth="3"
        />
        <PrintZoneForeign
          x={108}
          y={62}
          width={144}
          height={144}
          roundedClass="rounded-full"
          darkSurface={surface.isDark}
          captionPrefix="Шар с вашим фото"
          {...commonZoneProps}
        />
        <ellipse
          cx="154"
          cy="94"
          rx="22"
          ry="10"
          transform="rotate(-30 154 94)"
          fill="#FFFFFF"
          opacity="0.32"
          pointerEvents="none"
        />
      </svg>
    );
  }

  if (mockupType === "eye-frame") {
    return (
      <svg
        viewBox="0 0 360 250"
        className="h-full w-full max-w-sm"
        role="img"
        aria-label={`Превью: ${serviceLabel}`}
      >
        <rect
          x="20"
          y="20"
          width="320"
          height="210"
          rx="20"
          fill="#F4F5F7"
          stroke="#E4E7EC"
          strokeWidth="2"
        />
        <rect
          x="46"
          y="64"
          width="268"
          height="122"
          rx="12"
          fill={surface.id === "white" ? "#111318" : surface.strokeHex}
        />
        <rect x="58" y="76" width="244" height="66" rx="6" fill="#334155" />
        {safePhoto ? (
          <PrintZoneForeign
            x={60}
            y={78}
            width={240}
            height={62}
            roundedClass="rounded"
            {...commonZoneProps}
            displayText=""
          />
        ) : (
          <>
            <ellipse cx="132" cy="109" rx="28" ry="13" fill="#F8FAFC" />
            <circle cx="132" cy="109" r="8" fill="#111318" />
            <ellipse cx="228" cy="109" rx="28" ry="13" fill="#F8FAFC" />
            <circle cx="228" cy="109" r="8" fill="#111318" />
          </>
        )}
        <foreignObject x="62" y="148" width="236" height="30">
          <div
            className="flex h-full w-full items-center justify-center text-center text-[11px] font-bold text-rose-200 break-words"
            style={{
              fontFamily: fontOption.cssFamily,
              ...(explicitInk ? { color: explicitInk } : {}),
            }}
          >
            {displayText || "Взгляд, в который влюбляешься"}
          </div>
        </foreignObject>
      </svg>
    );
  }

  if (mockupType === "diploma") {
    return (
      <svg
        viewBox="0 0 360 250"
        className="h-full w-full max-w-sm"
        role="img"
        aria-label={`Превью: ${serviceLabel}`}
      >
        <rect
          x="20"
          y="20"
          width="320"
          height="210"
          rx="20"
          fill="#F4F5F7"
          stroke="#E4E7EC"
          strokeWidth="2"
        />
        <rect x="86" y="36" width="188" height="178" rx="10" fill="#78350F" />
        <rect
          x="100"
          y="48"
          width="160"
          height="154"
          rx="4"
          fill={surface.id === "white" ? "#FEF3C7" : surface.fillHex}
          stroke="#F59E0B"
          strokeWidth="2"
        />
        <text
          x="180"
          y="67"
          textAnchor="middle"
          fill={surface.isDark ? "#FDE68A" : "#B45309"}
          fontSize="10"
          fontWeight="800"
        >
          ПОЧЁТНЫЙ ДИПЛОМ
        </text>
        <PrintZoneForeign
          x={108}
          y={74}
          width={144}
          height={120}
          roundedClass="rounded"
          darkSurface={surface.isDark}
          captionPrefix="Металл / Рамка А5"
          {...commonZoneProps}
        />
      </svg>
    );
  }

  if (mockupType === "photo-print") {
    return (
      <svg
        viewBox="0 0 360 250"
        className="h-full w-full max-w-sm"
        role="img"
        aria-label={`Превью: ${serviceLabel}`}
      >
        <rect
          x="20"
          y="20"
          width="320"
          height="210"
          rx="20"
          fill="#F4F5F7"
          stroke="#E4E7EC"
          strokeWidth="2"
        />
        <rect
          x="84"
          y="50"
          width="172"
          height="140"
          rx="6"
          transform="rotate(-5 170 120)"
          fill="#FFFFFF"
          stroke="#CBD5E1"
          strokeWidth="2"
        />
        <rect
          x="94"
          y="44"
          width="176"
          height="160"
          rx="8"
          fill={surface.fillHex}
          stroke={surface.strokeHex}
          strokeWidth="2.5"
        />
        <PrintZoneForeign
          x={104}
          y={54}
          width={156}
          height={140}
          roundedClass="rounded"
          darkSurface={surface.isDark}
          captionPrefix="Фотопечать 10×15"
          {...commonZoneProps}
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 360 250"
      className="h-full w-full max-w-sm"
      role="img"
      aria-label={`Превью: ${serviceLabel}`}
    >
      <rect
        x="20"
        y="20"
        width="320"
        height="210"
        rx="20"
        fill="#F4F5F7"
        stroke="#E4E7EC"
        strokeWidth="2"
      />
      <circle cx="88" cy="125" r="14" fill="none" stroke="#94A3B8" strokeWidth="4" />
      <rect
        x="104"
        y="52"
        width="176"
        height="146"
        rx="18"
        fill={surface.fillHex}
        stroke={surface.isDark ? "#111318" : surface.strokeHex}
        strokeWidth="3"
      />
      <PrintZoneForeign
        x={112}
        y={60}
        width={160}
        height={130}
        roundedClass="rounded-xl"
        darkSurface={surface.isDark}
        captionPrefix={serviceLabel}
        {...commonZoneProps}
      />
    </svg>
  );
  };

  return (
    <div
      className="flex h-full w-full items-center justify-center"
      data-mockup-font={fontOption.id}
      data-mockup-ink-active={explicitInk ? "true" : "false"}
      style={
        {
          fontFamily: fontOption.cssFamily,
          "--mockup-font": fontOption.cssFamily,
          ...(explicitInk ? { "--mockup-ink": explicitInk } : {}),
        } as React.CSSProperties
      }
    >
      {renderSvg()}
    </div>
  );
}
