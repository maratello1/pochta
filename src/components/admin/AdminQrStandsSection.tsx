"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Download, Printer, QrCode } from "lucide-react";
import {
  downloadQrPosterPng,
  encodeQrMatrix,
  qrMatrixToSvgPath,
} from "@/lib/qr";
import type { ShopSettings } from "@/types/cms";

interface AdminQrStandsSectionProps {
  settings: ShopSettings;
}

interface QrStandDefinition {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  path: string;
  fileName: string;
}

const DEFAULT_QR_BASE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://pochta-nalchik.ru"
).replace(/\/$/, "");

const QR_STANDS: QrStandDefinition[] = [
  {
    id: "stand-mug",
    badge: "Витрина кружек",
    title: "Примерьте своё фото на 3D-кружке",
    subtitle: "Отсканируйте, загрузите фото с телефона и выберите рамку — печать от 30 минут",
    path: "/services/srv-mug-classic",
    fileName: "qr-stand-mug-3d.png",
  },
  {
    id: "stand-box",
    badge: "Полка подарков",
    title: "Соберите свой подарочный бокс онлайн",
    subtitle: "Выберите коробку, сувенир, азиатские сладости и открытку в 4 шага",
    path: "/box-builder",
    fileName: "qr-stand-box-builder.png",
  },
  {
    id: "stand-ozon",
    badge: "Стойка ПВЗ Ozon",
    title: "Экспресс-печать к выдаче посылок Ozon",
    subtitle: "Кружки, фото 10×15 и брелоки за 30 минут — заберите подарок попутно без очереди",
    path: "/express",
    fileName: "qr-stand-ozon-express.png",
  },
  {
    id: "stand-orders",
    badge: "Стойка выдачи",
    title: "Проверьте готовность заказа онлайн",
    subtitle: "Введите номер ORD-... и последние 4 цифры телефона без обращения к мастеру",
    path: "/orders",
    fileName: "qr-stand-order-status.png",
  },
];

/**
 * Generates crisp ISO/IEC 18004 vector SVG QR stands and printable A5 PNG posters
 * for physical display zones inside TRK Galereya floor -1.
 */
export function AdminQrStandsSection({ settings }: AdminQrStandsSectionProps) {
  const [baseUrlInput, setBaseUrlInput] = useState(DEFAULT_QR_BASE_URL);

  useEffect(() => {
    const origin = window.location.origin;
    if (!origin || !origin.startsWith("http")) return;
    const timer = window.setTimeout(() => {
      setBaseUrlInput(origin);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const normalizedBaseUrl = useMemo(() => {
    const cleaned = baseUrlInput.trim().replace(/\/+$/, "");
    if (/^https?:\/\/[^/\s]+/i.test(cleaned)) {
      return cleaned;
    }
    return DEFAULT_QR_BASE_URL;
  }, [baseUrlInput]);

  const encodedStands = useMemo(
    () =>
      QR_STANDS.map((stand) => {
        const targetUrl = `${normalizedBaseUrl}${stand.path}`;
        const matrix = encodeQrMatrix(targetUrl);
        const { viewBoxSize, pathData } = qrMatrixToSvgPath(matrix, 4);
        return {
          ...stand,
          targetUrl,
          viewBoxSize,
          pathData,
        };
      }),
    [normalizedBaseUrl]
  );

  return (
    <section className="rounded-3xl border border-[#E7E0D6] bg-white p-6 shadow-xs space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-dashed border-[#E7E0D6] pb-4">
        <div className="flex items-start gap-2.5">
          <QrCode className="mt-0.5 h-5 w-5 shrink-0 text-[#E11D48]" />
          <div>
            <h2 className="font-display text-base sm:text-lg font-extrabold text-[#0F172A]">
              QR-стенды для зала и стойки ПВЗ Ozon
            </h2>
            <p className="mt-0.5 text-xs sm:text-sm text-[#475569]">
              Готовые плакаты A5 (PNG 900×1260) для витрин в ТРК «Галерея» — отсканированный QR сразу открывает нужный сценарий без ручного ввода адреса.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-4 py-2 text-xs sm:text-sm font-bold text-[#0F172A] hover:border-[#0F172A]"
        >
          <Printer className="h-4 w-4 shrink-0" />
          <span>Печать всех стендов</span>
        </button>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label
            htmlFor="admin-qr-base-url"
            className="mb-1 block text-xs font-bold text-[#475569]"
          >
            Домен сайта в QR-коде (при переходе на основной домен — замените здесь)
          </label>
          <input
            id="admin-qr-base-url"
            type="url"
            value={baseUrlInput}
            onChange={(e) => setBaseUrlInput(e.target.value)}
            placeholder={DEFAULT_QR_BASE_URL}
            className="min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 font-mono-num text-xs sm:text-sm font-semibold text-[#0F172A] focus:border-[#E11D48] focus:bg-white focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => setBaseUrlInput(DEFAULT_QR_BASE_URL)}
          className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#E7E0D6] bg-white px-4 py-2 text-xs font-bold text-[#475569] hover:border-[#0F766E] hover:text-[#0F766E]"
        >
          Ссылка Railway
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {encodedStands.map((stand) => (
          <article
            key={stand.id}
            className="flex flex-col justify-between rounded-2xl border border-[#E7E0D6] bg-[#FAF7F2] p-4 space-y-3"
          >
            <div className="space-y-2">
              <span className="inline-flex rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-[#E11D48] border border-rose-200">
                {stand.badge}
              </span>
              <h3 className="font-display text-sm font-extrabold leading-snug text-[#0F172A]">
                {stand.title}
              </h3>
              <p className="text-xs leading-relaxed text-[#475569]">
                {stand.subtitle}
              </p>
            </div>

            <div className="flex flex-col items-center rounded-2xl border border-[#E7E0D6] bg-white p-3">
              <svg
                role="img"
                aria-label={`QR-код: ${stand.title}`}
                viewBox={`0 0 ${stand.viewBoxSize} ${stand.viewBoxSize}`}
                shapeRendering="crispEdges"
                className="h-36 w-36 max-w-full"
              >
                <rect
                  width={stand.viewBoxSize}
                  height={stand.viewBoxSize}
                  fill="#FFFFFF"
                />
                <path d={stand.pathData} fill="#0F172A" />
              </svg>
              <p className="mt-2 w-full break-all text-center font-mono-num text-[10px] font-semibold text-[#0F766E]">
                {stand.targetUrl}
              </p>
            </div>

            <button
              type="button"
              onClick={() =>
                downloadQrPosterPng({
                  url: stand.targetUrl,
                  title: stand.title,
                  subtitle: stand.subtitle,
                  badge: stand.badge,
                  fileName: stand.fileName,
                  footerText: `${settings.address} · ${settings.hours}`,
                })
              }
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-[#E11D48]"
            >
              <Download className="h-4 w-4 shrink-0" />
              <span>Скачать PNG (A5)</span>
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}
