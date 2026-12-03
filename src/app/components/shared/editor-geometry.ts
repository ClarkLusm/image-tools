import type { PercentCrop } from "react-image-crop";

export type ImageDimensions = { width: number; height: number };

export function centeredPercentCrop(size: ImageDimensions, aspect = 0): PercentCrop {
  let width = 80;
  let height = 80;
  if (aspect > 0) {
    const sourceAspect = size.width / size.height;
    width = Math.min(100, 100 * aspect / sourceAspect);
    height = Math.min(100, 100 * sourceAspect / aspect);
  }
  return { unit: "%", x: (100 - width) / 2, y: (100 - height) / 2, width, height };
}

/** Convert normalized crop edges to source pixels, independent of viewport size. */
export function toSourceCrop(crop: PercentCrop | undefined, size: ImageDimensions | null) {
  if (!crop || !size || ![crop.x, crop.y, crop.width, crop.height].every(Number.isFinite)
      || crop.width <= 0 || crop.height <= 0 || size.width <= 0 || size.height <= 0) return null;
  const x = Math.min(size.width - 1, Math.max(0, Math.round(crop.x * size.width / 100)));
  const y = Math.min(size.height - 1, Math.max(0, Math.round(crop.y * size.height / 100)));
  const right = Math.min(size.width, Math.max(x + 1, Math.round((crop.x + crop.width) * size.width / 100)));
  const bottom = Math.min(size.height, Math.max(y + 1, Math.round((crop.y + crop.height) * size.height / 100)));
  return { x, y, width: right - x, height: bottom - y };
}

export function validDimensions(width: number, height: number) {
  return Number.isSafeInteger(width) && Number.isSafeInteger(height) && width > 0 && height > 0;
}

export function outputExtension(mime: string, fallback = "png") {
  return ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/avif": "avif" } as Record<string, string>)[mime] ?? fallback;
}
