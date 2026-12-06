import { loadImageFromUrl } from "./image-utils";

export const EXPORT_FORMATS = ["image/jpeg", "image/png", "image/webp"] as const;
export type ExportFormat = typeof EXPORT_FORMATS[number];
export const MAX_EXPORT_PIXELS = 16 * 1024 * 1024;
export function canReencode(width: number, height: number) {
  return Number.isSafeInteger(width) && Number.isSafeInteger(height) &&
    width > 0 && height > 0 && width <= 8192 && height <= 8192 && width * height <= MAX_EXPORT_PIXELS;
}

// Re-encode the successful result, not the original. Never change a filename
// extension to simulate conversion. Fail if the browser silently falls back.
export async function reencodeResult(url: string, width: number, height: number, mime: ExportFormat): Promise<Blob> {
  if (!canReencode(width, height) || !EXPORT_FORMATS.includes(mime)) throw new Error("Unsupported export");
  const image = await loadImageFromUrl(url);
  if (image.naturalWidth !== width || image.naturalHeight !== height) throw new Error("Unexpected dimensions");
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  try {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    if (mime === "image/jpeg") {
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(image, 0, 0);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => {
        if (!blob || blob.type !== mime || !blob.size) reject(new Error("Requested encoder unavailable"));
        else resolve(blob);
      }, mime, 0.92);
    });
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
