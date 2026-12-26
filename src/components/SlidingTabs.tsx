"use client";

import React, { useCallback, useLayoutEffect, useRef } from "react";

export interface SlidingTabOption<T extends string> {
  id: T;
  label: React.ReactNode;
  activeTone?: "rose" | "dark";
}

interface SlidingTabsProps<T extends string> {
  options: Array<SlidingTabOption<T>>;
  value: T;
  onChange: (nextValue: T) => void;
  ariaLabel: string;
  className?: string;
  fullWidth?: boolean;
}

/**
 * Connected segmented control with a GPU-composited sliding active indicator
 * (adapted from 21ar/open-ui Ref 1382587954: Airbnb Tactile Tab Button Interaction).
 * Updates indicator geometry via refs inside useLayoutEffect/ResizeObserver for
 * zero extra renders and full React 19 ESLint compliance.
 */
export function SlidingTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className = "",
  fullWidth = false,
}: SlidingTabsProps<T>) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const indicatorRef = useRef<HTMLSpanElement | null>(null);
  const buttonRefs = useRef<Map<T, HTMLButtonElement>>(new Map());
  const hasMeasuredRef = useRef(false);

  const activeOption = options.find((opt) => opt.id === value) ?? options[0];
  const activeTone = activeOption?.activeTone ?? "rose";

  const syncIndicator = useCallback(() => {
    const indicator = indicatorRef.current;
    const activeButton = buttonRefs.current.get(value);
    if (!indicator || !activeButton) return;

    const left = activeButton.offsetLeft;
    const top = activeButton.offsetTop;
    const width = activeButton.offsetWidth;
    const height = activeButton.offsetHeight;

    if (!hasMeasuredRef.current) {
      indicator.style.transition = "none";
      indicator.style.transform = `translate3d(${left}px, ${top}px, 0)`;
      indicator.style.width = `${width}px`;
      indicator.style.height = `${height}px`;
      indicator.style.opacity = "1";
      // Force layout commit before re-enabling transitions
      void indicator.offsetWidth;
      indicator.style.transition = "";
      hasMeasuredRef.current = true;
      return;
    }

    indicator.style.transform = `translate3d(${left}px, ${top}px, 0)`;
    indicator.style.width = `${width}px`;
    indicator.style.height = `${height}px`;
    indicator.style.opacity = "1";
  }, [value]);

  useLayoutEffect(() => {
    syncIndicator();
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(() => {
      syncIndicator();
    });
    observer.observe(track);
    for (const btn of buttonRefs.current.values()) {
      observer.observe(btn);
    }

    return () => {
      observer.disconnect();
    };
  }, [syncIndicator, options.length]);

  const handleKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number
  ) => {
    let nextIndex = -1;
    if (event.key === "ArrowRight") {
      nextIndex = (index + 1) % options.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (index - 1 + options.length) % options.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = options.length - 1;
    }

    if (nextIndex >= 0) {
      event.preventDefault();
      const target = options[nextIndex];
      onChange(target.id);
      buttonRefs.current.get(target.id)?.focus();
    }
  };

  return (
    <div
      ref={trackRef}
      role="tablist"
      aria-label={ariaLabel}
      className={`relative inline-flex max-w-full flex-wrap sm:flex-nowrap items-center gap-1 rounded-2xl border border-[#E7E0D6] bg-white p-1.5 shadow-2xs ${
        fullWidth ? "w-full" : "w-full sm:w-fit"
      } ${className}`}
    >
      <span
        ref={indicatorRef}
        data-sliding-indicator="true"
        aria-hidden="true"
        className={`pointer-events-none absolute left-0 top-0 rounded-xl shadow-xs opacity-0 transition-[transform,width,height,background-color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none ${
          activeTone === "dark" ? "bg-[#0F172A]" : "bg-[#E11D48]"
        }`}
      />
      {options.map((opt, idx) => {
        const selected = opt.id === value;
        return (
          <button
            key={opt.id}
            ref={(el) => {
              if (el) {
                buttonRefs.current.set(opt.id, el);
              } else {
                buttonRefs.current.delete(opt.id);
              }
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            data-selected={selected ? "true" : "false"}
            onClick={() => onChange(opt.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`relative z-10 inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-normal leading-tight sm:whitespace-nowrap rounded-xl px-3 sm:px-4 py-2 text-center text-xs sm:text-sm font-bold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E11D48] ${
              fullWidth ? "flex-1" : "flex-1 sm:flex-none"
            } ${
              selected
                ? "text-white"
                : "text-[#475569] hover:text-[#0F172A]"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
