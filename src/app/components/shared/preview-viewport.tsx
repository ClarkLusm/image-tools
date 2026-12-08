"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { useLocale } from "next-intl";
import { useDraftHistory } from "./use-draft-history";
import { Minus, Plus, Maximize, X } from "lucide-react";
import { Button, IconButton } from "@/app/components/ui/button";
import { pickText } from "@/lib/localized-text";
import type { ImageDimensions } from "./editor-geometry";
import { MAX_PREVIEW_ZOOM, MIN_PREVIEW_ZOOM, scaledPreviewSize, stepPreviewZoom, pinchPreviewZoom, type PreviewZoom } from "./preview-geometry";

const checkerboard = {
  backgroundColor: "#fff",
  backgroundImage: "conic-gradient(#e2e8f0 25%, #fff 0 50%, #e2e8f0 0 75%, #fff 0)",
  backgroundSize: "20px 20px",
};

// Display-only: the caller owns image URLs and processing state. A different
// source/result key remounts this component and returns it to Fit.
export function PreviewViewport({ dimensions, children, fitOnly = false, compactControls = false, backgroundStyle }: {
  dimensions: ImageDimensions;
  children: ReactNode;
  fitOnly?: boolean;
  compactControls?: boolean;
  backgroundStyle?: CSSProperties;
}) {
  const locale = useLocale();
  const zoomEdits = useDraftHistory<PreviewZoom>(null);
  const zoom = zoomEdits.value;
  const [expanded, setExpanded] = useState(false);
  // Explicit image gesture mode: normal page pinch/scroll remains available
  // outside the viewport and whenever this mode is off.
  const [gestures, setGestures] = useState(false);
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ distance: number; zoom: number } | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const expandRef = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ pointer: number; x: number; y: number; left: number; top: number } | null>(null);
  const actualZoom = fitOnly ? null : zoom;
  const fit = actualZoom === null;
  const fitLabel = pickText(locale, { en: "Fit", vi: "Vừa khung", de: "Einpassen" });
  const actualLabel = pickText(locale, { en: "Actual size", vi: "Kích thước thực", de: "Originalgröße" });
  const title = pickText(locale, { en: "Image preview", vi: "Xem trước ảnh", de: "Bildvorschau" });
  const controlsLabel = pickText(locale, { en: "Preview zoom controls", vi: "Điều khiển thu phóng", de: "Vorschau-Zoomsteuerung" });
  const viewportLabel = pickText(locale, { en: "Scrollable image preview", vi: "Vùng xem ảnh có thể cuộn", de: "Scrollbare Bildvorschau" });
  const expandLabel = pickText(locale, { en: "Expand preview", vi: "Mở rộng xem trước", de: "Vorschau vergrößern" });
  const closeLabel = pickText(locale, { en: "Close expanded preview", vi: "Đóng xem trước mở rộng", de: "Vergrößerte Vorschau schließen" });
  const zoomIn = pickText(locale, { en: "Zoom in", vi: "Phóng to", de: "Vergrößern" });
  const zoomOut = pickText(locale, { en: "Zoom out", vi: "Thu nhỏ", de: "Verkleinern" });

  useEffect(() => {
    if (expanded && dialogRef.current && !dialogRef.current.open) dialogRef.current.showModal();
  }, [expanded]);

  function touchDistance() {
    const [a, b] = [...touches.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }
  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (gestures && !fitOnly && event.pointerType === "touch") {
      if (touches.current.size >= 2) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touches.current.size === 2) {
        const frame = event.currentTarget.querySelector("[data-preview-frame]");
        const fitPercent = frame ? frame.getBoundingClientRect().width / dimensions.width * 100 : 100;
        pinch.current = { distance: touchDistance(), zoom: actualZoom ?? fitPercent };
      }
      return;
    }
    const element = event.currentTarget;
    if (fit || event.pointerType !== "mouse" || event.button !== 0 ||
        (element.scrollWidth <= element.clientWidth && element.scrollHeight <= element.clientHeight)) return;
    // Preserve native scrollbar interaction; drag only on the image surface.
    if (!(event.target instanceof Element) || !event.target.closest("[data-preview-frame]")) return;
    event.preventDefault();
    element.focus({ preventScroll: true });
    element.setPointerCapture(event.pointerId);
    drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, left: element.scrollLeft, top: element.scrollTop };
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const previous = touches.current.get(event.pointerId);
    if (previous) {
      touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pinch.current && touches.current.size === 2) {
        const next = pinchPreviewZoom(pinch.current.zoom, pinch.current.distance, touchDistance());
        zoomEdits.update(() => next, "pinch");
      } else if (touches.current.size === 1) {
        event.currentTarget.scrollLeft += previous.x - event.clientX;
        event.currentTarget.scrollTop += previous.y - event.clientY;
      }
      return;
    }
    const start = drag.current;
    if (!start || start.pointer !== event.pointerId) return;
    event.currentTarget.scrollLeft = start.left + start.x - event.clientX;
    event.currentTarget.scrollTop = start.top + start.y - event.clientY;
  }

  function stopDrag(event?: PointerEvent<HTMLDivElement>) {
    drag.current = null;
    if (event) touches.current.delete(event.pointerId);
    else touches.current.clear();
    if (touches.current.size < 2 && pinch.current) { pinch.current = null; zoomEdits.finish(); }
  }

  function advancedControls() {
    if (fitOnly) return null;
    return <>
      <Button variant="ghost" size="compact" disabled={!zoomEdits.canUndo} onClick={zoomEdits.undo}>{pickText(locale, { en: "Undo zoom", vi: "Hoàn tác zoom", de: "Zoom rückgängig" })}</Button>
      <Button variant="ghost" size="compact" disabled={!zoomEdits.canRedo} onClick={zoomEdits.redo}>{pickText(locale, { en: "Redo zoom", vi: "Làm lại zoom", de: "Zoom wiederholen" })}</Button>
      <Button variant="secondary" size="compact" aria-pressed={gestures} onClick={() => { stopDrag(); setGestures(value => !value); }}>
        {pickText(locale, { en: "Touch zoom", vi: "Thu phóng cảm ứng", de: "Touch-Zoom" })}
      </Button>
    </>;
  }

  function extraControls() {
    return compactControls && !fitOnly ? <details className="min-w-0 text-sm">
      <summary className="cursor-pointer rounded-ui-md py-2 text-muted-foreground focus-visible:outline-2 focus-visible:outline-primary">{pickText(locale, { en: "More zoom controls", vi: "Điều khiển zoom khác", de: "Weitere Zoomsteuerung" })}</summary>
      <div className="flex flex-wrap items-center gap-1">{advancedControls()}</div>
    </details> : null;
  }

  function toolbar() {
    return <div role="group" aria-label={controlsLabel} className="flex min-w-0 flex-wrap items-center gap-1">
      <Button variant="secondary" size="compact" aria-pressed={fit} onClick={() => zoomEdits.update(() => null)}>{fitLabel}</Button>
      <Button variant="secondary" size="compact" aria-pressed={actualZoom === 100} disabled={fitOnly} onClick={() => zoomEdits.update(() => 100)}>{actualLabel}</Button>
      <IconButton aria-label={zoomOut} disabled={fitOnly || actualZoom === MIN_PREVIEW_ZOOM} onClick={() => zoomEdits.update(current => stepPreviewZoom(current, -1))}><Minus aria-hidden="true" className="size-4" /></IconButton>
      <span role="status" className="min-w-12 text-center text-sm font-semibold tabular-nums">{fit ? fitLabel : actualZoom + "%"}</span>
      {!compactControls && advancedControls()}
      <IconButton aria-label={zoomIn} disabled={fitOnly || actualZoom === MAX_PREVIEW_ZOOM} onClick={() => zoomEdits.update(current => stepPreviewZoom(current, 1))}><Plus aria-hidden="true" className="size-4" /></IconButton>
    </div>;
  }

  function surface(isExpanded: boolean) {
    const limit = isExpanded ? "min(72dvh, 1100px)" : "min(55dvh, 520px)";
    const size = fit ? null : scaledPreviewSize(dimensions, actualZoom);
    return <div
      role="region" aria-label={viewportLabel} tabIndex={0}
      data-preview-viewport=""
      className={"min-w-0 w-full overflow-auto rounded-ui-md border border-border bg-muted focus-visible:outline-2 focus-visible:outline-primary " + (fit ? "" : "cursor-grab active:cursor-grabbing")}
      style={{ maxHeight: limit, touchAction: gestures && !fitOnly ? "none" : undefined }}
      onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={stopDrag}
      onPointerCancel={stopDrag} onLostPointerCapture={stopDrag}>
      <div className={fit ? "flex w-full justify-center" : "flex w-max min-w-full justify-center"}>
        <div data-preview-frame="" className="relative shrink-0 overflow-hidden select-none"
          style={{
            ...(backgroundStyle ?? checkerboard),
            aspectRatio: dimensions.width / dimensions.height,
            width: size ? size.width : "min(100%, calc(" + limit + " * " + (dimensions.width / dimensions.height) + "))",
            height: size?.height,
          }}>
          {children}
        </div>
      </div>
    </div>;
  }

  return <div className="w-full min-w-0 space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-1">
      {toolbar()}
      <IconButton ref={expandRef} aria-label={expandLabel} aria-haspopup="dialog" onClick={() => setExpanded(true)}><Maximize aria-hidden="true" className="size-4" /></IconButton>
    </div>
    {fitOnly && <p className="text-xs text-muted-foreground">{pickText(locale, {
      en: "The images have different dimensions. Select Original or Result to inspect at actual size.",
      vi: "Hai ảnh có kích thước khác nhau. Chọn Ảnh gốc hoặc Kết quả để xem kích thước thực.",
      de: "Die Bilder haben unterschiedliche Abmessungen. Wähle Original oder Ergebnis für die Originalgröße.",
    })}</p>}
    {!expanded && surface(false)}
    {!expanded && extraControls()}
    {expanded && <dialog ref={dialogRef} aria-label={title}
      className="fixed inset-0 m-auto max-h-[96dvh] w-[min(96vw,1400px)] max-w-none overflow-auto rounded-ui-xl border border-border bg-surface p-3 text-foreground shadow-xl backdrop:bg-black/70 sm:p-4"
      onClose={() => { setExpanded(false); stopDrag(); expandRef.current?.focus(); }}
      onCancel={() => stopDrag()}>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">{title}</h2>
          <IconButton aria-label={closeLabel} onClick={() => dialogRef.current?.close()}><X aria-hidden="true" className="size-5" /></IconButton>
        </div>
        {toolbar()}
        {surface(true)}
        {extraControls()}
      </div>
    </dialog>}
  </div>;
}

export function ZoomableImage({ url, alt, dimensions }: { url: string; alt: string; dimensions: ImageDimensions }) {
  return <PreviewViewport key={url} dimensions={dimensions}>
    {/* eslint-disable-next-line @next/next/no-img-element -- Existing local blob, no new object URL. */}
    <img src={url} alt={alt} draggable={false} className="absolute inset-0 h-full w-full object-contain" />
  </PreviewViewport>;
}
