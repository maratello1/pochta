"use client";

import React, { useState } from "react";
import { Box, Layers } from "lucide-react";
import { GiftMockupPreview } from "@/components/GiftMockupPreview";
import { Mug3DPreview } from "@/components/Mug3DPreview";
import type { MockupCustomization } from "@/lib/mockup";

interface ServiceMockupViewerProps {
  mockupType: string;
  customText: string;
  serviceLabel: string;
  customization?: MockupCustomization;
  onChangeCustomization?: (next: MockupCustomization) => void;
  defaultMugView?: "3d" | "2d";
  surfaceClassName?: string;
}

export function isMugMockup(mockupType: string): boolean {
  return (
    mockupType === "mug" ||
    mockupType === "mug-wood" ||
    mockupType === "mug-chameleon"
  );
}

/**
 * Unified mockup viewer shared by the homepage calculator and /services/[id] detail pages.
 * Automatically offers an interactive 3D cylindrical preview + 2D flat crop view for mug services.
 */
export function ServiceMockupViewer({
  mockupType,
  customText,
  serviceLabel,
  customization,
  onChangeCustomization,
  defaultMugView = "3d",
  surfaceClassName = "flex min-h-[250px] flex-col items-center justify-center rounded-2xl bg-[#F4F5F7] p-3",
}: ServiceMockupViewerProps) {
  const [mugViewMode, setMugViewMode] = useState<"3d" | "2d">(defaultMugView);
  const supports3D = isMugMockup(mockupType);

  return (
    <div className="space-y-2.5">
      {supports3D && (
        <div
          role="group"
          aria-label="Режим предпросмотра кружки"
          className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#E4E7EC] bg-[#F4F5F7] p-1"
        >
          <button
            type="button"
            onClick={() => setMugViewMode("3d")}
            aria-pressed={mugViewMode === "3d"}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
              mugViewMode === "3d"
                ? "bg-[#E11D48] text-white shadow-xs"
                : "text-[#111318] hover:bg-white"
            }`}
          >
            <Box className="h-3.5 w-3.5 shrink-0" />
            <span>3D Кружка</span>
          </button>

          <button
            type="button"
            onClick={() => setMugViewMode("2d")}
            aria-pressed={mugViewMode === "2d"}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
              mugViewMode === "2d"
                ? "bg-[#111318] text-white shadow-xs"
                : "text-[#111318] hover:bg-white"
            }`}
          >
            <Layers className="h-3.5 w-3.5 shrink-0" />
            <span>2D Макет</span>
          </button>
        </div>
      )}

      <div className={surfaceClassName}>
        {supports3D && mugViewMode === "3d" ? (
          <Mug3DPreview
            mockupType={mockupType}
            customText={customText}
            serviceLabel={serviceLabel}
            customization={customization}
          />
        ) : (
          <GiftMockupPreview
            mockupType={mockupType}
            customText={customText}
            serviceLabel={serviceLabel}
            customization={customization}
            onChangeCustomization={onChangeCustomization}
          />
        )}
      </div>
    </div>
  );
}
