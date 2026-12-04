"use client";

import { useId, useState } from "react";
import { useLocale } from "next-intl";
import { Button } from "@/app/components/ui/button";
import { Slider } from "@/app/components/ui/slider";
import { pickText } from "@/lib/localized-text";
import type { ImageDimensions } from "./editor-geometry";
import { PreviewViewport } from "./preview-viewport";

const checkerboard = {
  backgroundColor: "#fff",
  backgroundImage: "conic-gradient(#e2e8f0 25%, #fff 0 50%, #e2e8f0 0 75%, #fff 0)",
  backgroundSize: "20px 20px",
};

type Mode = "before" | "split" | "after";

export function ComparisonCanvas({ beforeUrl, afterUrl, beforeDimensions, afterDimensions }: {
  beforeUrl: string; afterUrl: string; beforeDimensions: ImageDimensions; afterDimensions: ImageDimensions;
}) {
  const locale = useLocale();
  const rangeId = useId();
  const [mode, setMode] = useState<Mode>("split");
  const [position, setPosition] = useState(50);
  const beforeLabel = pickText(locale, { en: "Original", vi: "Ảnh gốc", de: "Original" });
  const afterLabel = pickText(locale, { en: "Result", vi: "Kết quả", de: "Ergebnis" });
  const compareLabel = pickText(locale, { en: "Compare", vi: "So sánh", de: "Vergleichen" });
  const rangeLabel = pickText(locale, { en: "Before and after comparison", vi: "So sánh trước và sau", de: "Vorher-nachher-Vergleich" });
  const modes: { key: Mode; label: string }[] = [
    { key: "before", label: beforeLabel }, { key: "split", label: compareLabel }, { key: "after", label: afterLabel },
  ];
  const dimensions = mode === "after" ? afterDimensions : beforeDimensions;
  const differentDimensions = beforeDimensions.width !== afterDimensions.width || beforeDimensions.height !== afterDimensions.height;
  return (
    <div className="w-full min-w-0 space-y-3">
      <div role="group" aria-label={pickText(locale, { en: "Preview mode", vi: "Chế độ xem trước", de: "Vorschaumodus" })} className="grid grid-cols-3 gap-1 rounded-ui-md bg-surface p-1">
        {modes.map(({ key, label }) => (
          <Button key={key} variant={mode === key ? "primary" : "ghost"} size="compact" className="min-w-0 px-1"
            aria-pressed={mode === key} onClick={() => setMode(key)}>{label}</Button>
        ))}
      </div>
      <PreviewViewport key={mode} dimensions={dimensions} fitOnly={mode === "split" && differentDimensions}>
        {mode !== "before" && (
          // eslint-disable-next-line @next/next/no-img-element -- Local blob preview.
          <img src={afterUrl} alt={afterLabel} draggable={false} className="absolute inset-0 h-full w-full object-contain" />
        )}
        {mode !== "after" && <div className="absolute inset-0" style={{ ...checkerboard, clipPath: mode === "split" ? `inset(0 ${100 - position}% 0 0)` : undefined }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- Local blob preview. */}
          <img src={beforeUrl} alt={beforeLabel} draggable={false} className="absolute inset-0 h-full w-full object-contain" />
        </div>}
        {mode === "split" && <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-white shadow-[0_0_0_1px_#006386]" style={{ left: `calc(${position}% - 1px)` }} />}
        {mode !== "after" && <span aria-hidden="true" className="pointer-events-none absolute left-2 top-2 rounded bg-black/70 px-2 py-1 text-xs text-white">{beforeLabel}</span>}
        {mode !== "before" && <span aria-hidden="true" className="pointer-events-none absolute right-2 top-2 rounded bg-black/70 px-2 py-1 text-xs text-white">{afterLabel}</span>}
      </PreviewViewport>
      {mode === "split" && (
        <div className="rounded-ui-md bg-surface px-3 pt-2">
          <label htmlFor={rangeId} className="block text-sm font-medium">{rangeLabel}</label>
          <Slider id={rangeId} min={0} max={100} step={1} value={position}
            aria-valuetext={`${beforeLabel} ${position}%, ${afterLabel} ${100 - position}%`}
            onChange={(event) => setPosition(Number(event.target.value))} />
          <div className="flex justify-between gap-2 pb-2 text-xs text-muted-foreground"><span>{afterLabel}</span><span>{beforeLabel}</span></div>
        </div>
      )}
    </div>
  );
}
