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
