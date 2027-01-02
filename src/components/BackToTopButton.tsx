"use client";

import React, { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";

const SHOW_AFTER_PX = 520;

/**
 * Tactile warm-paper Back-to-Top control that appears on long pages,
 * respects prefers-reduced-motion, stays clear of mobile sticky PDP bars,
 * and steps aside automatically whenever the cookie banner is open.
 */
export function BackToTopButton() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let ticking = false;
    const update = () => {
      setVisible(window.scrollY > SHOW_AFTER_PX);
      ticking = false;
    };
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (!visible) return null;

  function scrollToTop() {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({
      top: 0,
      behavior: prefersReduced ? "auto" : "smooth",
    });
  }

  return (
    <button
      type="button"
      data-back-to-top="true"
      onClick={scrollToTop}
      aria-label="Вернуться наверх страницы"
      title="Наверх"
      className="no-print fixed bottom-[88px] right-3 z-[28] inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[#E7E0D6] bg-white/95 text-[#0F172A] shadow-lg shadow-slate-900/10 backdrop-blur-xs transition-[opacity,transform,border-color,color,background-color] duration-200 hover:-translate-y-0.5 hover:border-[#E11D48] hover:text-[#E11D48] lg:bottom-5 lg:right-5"
    >
      <ArrowUp className="h-4 w-4 shrink-0" aria-hidden="true" />
    </button>
  );
}
