"use client";

import Image from "next/image";
import React, { useState } from "react";
import { Gift } from "lucide-react";
import { withBasePath } from "@/lib/asset-path";

interface BrandLogoProps {
  variant?: "stamp" | "balloon";
  size?: "sm" | "md" | "lg";
  showText?: boolean;
}

/**
 * Renders the "ПОЧТА Радости" brand mark as either the red postal cancellation stamp
 * or the pastel air-balloon gift box emblem.
 */
export function BrandLogo({
  variant = "stamp",
  size = "md",
  showText = true,
}: BrandLogoProps) {
  const isSm = size === "sm";
  const boxDim = isSm
    ? "h-10 w-10 sm:h-11 sm:w-11 shrink-0"
    : size === "lg"
      ? "h-16 w-16 shrink-0"
      : "h-12 w-12 shrink-0";

  const stampTopClass = isSm
    ? "font-sans text-[6px] sm:text-[6.5px] font-extrabold tracking-[0.04em] text-[#E11D48]"
    : size === "lg"
      ? "font-sans text-[9.5px] font-extrabold tracking-[0.06em] text-[#E11D48]"
      : "font-sans text-[7px] font-extrabold tracking-[0.05em] text-[#E11D48]";
  const stampBottomClass = isSm
    ? "font-sans -mt-0.5 text-[6px] sm:text-[6.5px] font-bold italic text-[#0F172A]"
    : size === "lg"
      ? "font-sans -mt-0.5 text-[9.5px] font-bold italic text-[#0F172A]"
      : "font-sans -mt-0.5 text-[7px] font-bold italic text-[#0F172A]";

  return (
    <div className={`inline-flex items-center shrink-0 ${isSm ? "gap-2 sm:gap-3" : "gap-3"}`}>
      {variant === "stamp" ? (
        <div
          data-brand-stamp="true"
          className={`${boxDim} relative flex items-center justify-center overflow-hidden rounded-full border-2 border-[#E11D48] bg-white p-0.5 shadow-sm transition-transform duration-200 group-hover:-rotate-3`}
          aria-hidden="true"
        >
          <div className="flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-full border border-dashed border-[#E11D48]/60 bg-rose-50/40 px-0.5 leading-none">
            <span className={stampTopClass}>
              ПОЧТА
            </span>
            <span className={stampBottomClass}>
              Радости
            </span>
          </div>
        </div>
      ) : (
        <div
          data-brand-stamp="true"
          className={`${boxDim} relative flex items-center justify-center rounded-2xl border border-rose-200 bg-gradient-to-br from-rose-100 via-white to-sky-100 shadow-sm`}
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 48 48"
            className="h-9 w-9"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <ellipse cx="24" cy="17" rx="13" ry="12" fill="#FDA4AF" />
            <path
              d="M24 5C29 5 32 10 32 17C32 23 28 28 24 29C20 28 16 23 16 17C16 10 19 5 24 5Z"
              fill="#93C5FD"
              opacity="0.85"
            />
            <line x1="18" y1="28" x2="20" y2="34" stroke="#64748B" strokeWidth="1.5" />
            <line x1="30" y1="28" x2="28" y2="34" stroke="#64748B" strokeWidth="1.5" />
            <rect
              x="16"
              y="33"
              width="16"
              height="10"
              rx="2"
              fill="#E11D48"
            />
            <rect x="22.5" y="33" width="3" height="10" fill="#FDE68A" />
          </svg>
        </div>
      )}

      {showText && (
        <div className="flex min-w-0 flex-col leading-tight">
          <div className="flex items-baseline gap-1 sm:gap-1.5 whitespace-nowrap">
            <span
              className={`font-display font-extrabold tracking-tight text-[#0F172A] ${
                isSm ? "text-[13px] sm:text-base" : "text-sm sm:text-base"
              }`}
            >
              ПОЧТА
            </span>
            <span
              className={`font-script font-bold text-[#E11D48] leading-none ${
                isSm ? "text-[17px] sm:text-2xl" : "text-xl sm:text-2xl"
              }`}
            >
              Радости
            </span>
          </div>
          <span className="text-[11px] font-medium text-[#475569] whitespace-nowrap">
            Нальчик
            <span className={isSm ? "hidden min-[440px]:inline lg:hidden min-[1180px]:inline" : ""}>
              {" "}
              · ТРК «Галерея», -1 этаж
            </span>
          </span>
        </div>
      )}
    </div>
  );
}

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  sizes?: string;
  priority?: boolean;
  labelFallback?: string;
}

/**
 * Displays remote Yandex/Telegram photos safely with no-referrer policy
 * and a clean studio craft placeholder if a URL is unreachable.
 */
export function SafeImage({
  src,
  alt,
  className = "",
  sizes = "(max-width: 768px) 100vw, 50vw",
  priority = false,
  labelFallback = "Почта Радости",
}: SafeImageProps) {
  const [hasError, setHasError] = useState(false);

  if (!src || hasError) {
    return (
      <div
        className={`flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#F3EDE2] to-[#E7E0D6] p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full border border-[#E11D48]/30 bg-white text-[#E11D48] shadow-sm">
          <Gift className="h-6 w-6" />
        </div>
        <span className="font-display text-xs font-semibold text-[#0F172A]">
          {labelFallback}
        </span>
      </div>
    );
  }

  return (
    <Image
      src={withBasePath(src)}
      alt={alt}
      fill
      unoptimized
      priority={priority}
      loading={priority ? "eager" : "lazy"}
      decoding={priority ? "sync" : "async"}
      sizes={sizes}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
    />
  );
}
