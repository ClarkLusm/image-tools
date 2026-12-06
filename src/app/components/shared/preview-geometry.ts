import type { ImageDimensions } from "./editor-geometry";

export type PreviewZoom = number | null; // null = contain fit
export const MIN_PREVIEW_ZOOM = 25;
export const MAX_PREVIEW_ZOOM = 400;

export function stepPreviewZoom(zoom: PreviewZoom, direction: -1 | 1): number {
  return Math.max(MIN_PREVIEW_ZOOM, Math.min(MAX_PREVIEW_ZOOM, (zoom ?? 100) + direction * 25));
}

export function scaledPreviewSize(size: ImageDimensions, zoom: number): ImageDimensions {
  return { width: size.width * zoom / 100, height: size.height * zoom / 100 };
}


export function pinchPreviewZoom(start: number, startDistance: number, distance: number): number {
  if (!Number.isFinite(start) || !Number.isFinite(startDistance) || !Number.isFinite(distance) || startDistance <= 0 || distance < 0) return Math.max(MIN_PREVIEW_ZOOM, Math.min(MAX_PREVIEW_ZOOM, Number.isFinite(start) ? start : 100));
  return Math.max(MIN_PREVIEW_ZOOM, Math.min(MAX_PREVIEW_ZOOM, Math.round(start * distance / startDistance)));
}
