// The platform cannot abort createImageBitmap. A timed-out native decode
// remains accounted for until it settles, and its late bitmap is closed.
export const BITMAP_DECODE_TIMEOUT_MS = 30_000;
export const MAX_PENDING_BITMAP_DECODES = 2;
const DEFAULT_SVG_WIDTH = 300;
const DEFAULT_SVG_HEIGHT = 150;

const CSS_UNIT_TO_PX: Record<string, number> = {
  "": 1,
  px: 1,
  pt: 96 / 72,
  pc: 16,
  in: 96,
  cm: 96 / 2.54,
  mm: 96 / 25.4,
};

function isSvgBlob(blob: Blob): boolean {
  const mime = blob.type.toLowerCase().split(";")[0]?.trim() ?? "";
  if (mime === "image/svg+xml") return true;
  if (!mime && "name" in blob && typeof (blob as { name?: unknown }).name === "string") {
    return (blob as { name: string }).name.toLowerCase().endsWith(".svg");
  }
  return false;
}

export function parseSvgLength(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed.endsWith("%") || trimmed === "auto") return null;
  const match = /^([+-]?\d+(?:\.\d+)?)\s*(px|pt|pc|in|cm|mm)?$/.exec(trimmed);
  if (!match) return null;
  const numeric = Number(match[1]);
  const scale = CSS_UNIT_TO_PX[match[2] ?? ""];
  if (!Number.isFinite(numeric) || numeric <= 0 || !scale) return null;
  return numeric * scale;
}

export function parseSvgIntrinsicSize(svgText: string): {
  width: number | null;
  height: number | null;
  viewBoxWidth: number | null;
  viewBoxHeight: number | null;
} {
  let widthAttr: string | null = null;
  let heightAttr: string | null = null;
  let viewBoxAttr: string | null = null;

  if (typeof DOMParser !== "undefined") {
    try {
      const doc = new DOMParser().parseFromString(svgText, "image/svg+xml");
      const root = doc.documentElement;
      if (root && root.tagName.toLowerCase() === "svg") {
        widthAttr = root.getAttribute("width");
        heightAttr = root.getAttribute("height");
        viewBoxAttr = root.getAttribute("viewBox");
      }
    } catch {
      // Fall through to lightweight attribute scan.
    }
  }

  if (widthAttr === null && heightAttr === null && viewBoxAttr === null) {
    const tagMatch = /<svg\b([^>]*)>/i.exec(svgText);
    const attrs = tagMatch?.[1] ?? "";
    widthAttr = /\bwidth\s*=\s*["']([^"']+)["']/i.exec(attrs)?.[1] ?? null;
    heightAttr = /\bheight\s*=\s*["']([^"']+)["']/i.exec(attrs)?.[1] ?? null;
    viewBoxAttr = /\bviewBox\s*=\s*["']([^"']+)["']/i.exec(attrs)?.[1] ?? null;
  }

  let viewBoxWidth: number | null = null;
  let viewBoxHeight: number | null = null;
  if (viewBoxAttr) {
    const nums = viewBoxAttr
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (
      nums.length === 4 &&
      nums.every((n) => Number.isFinite(n)) &&
      nums[2] > 0 &&
      nums[3] > 0
    ) {
      viewBoxWidth = nums[2];
      viewBoxHeight = nums[3];
    }
  }

  return {
    width: parseSvgLength(widthAttr),
    height: parseSvgLength(heightAttr),
    viewBoxWidth,
    viewBoxHeight,
  };
}

export function resolveSvgCanvasDimensions(
  parsed: ReturnType<typeof parseSvgIntrinsicSize>,
  naturalWidth = 0,
  naturalHeight = 0,
): { width: number; height: number } {
  const { width, height, viewBoxWidth, viewBoxHeight } = parsed;
  if (width && height) {
    return {
      width: Math.max(1, Math.round(width)),
      height: Math.max(1, Math.round(height)),
    };
  }
  if (width && viewBoxWidth && viewBoxHeight) {
    return {
      width: Math.max(1, Math.round(width)),
      height: Math.max(1, Math.round((width * viewBoxHeight) / viewBoxWidth)),
    };
  }
  if (height && viewBoxWidth && viewBoxHeight) {
    return {
      width: Math.max(1, Math.round((height * viewBoxWidth) / viewBoxHeight)),
      height: Math.max(1, Math.round(height)),
    };
  }
  if (viewBoxWidth && viewBoxHeight) {
    return {
      width: Math.max(1, Math.round(viewBoxWidth)),
      height: Math.max(1, Math.round(viewBoxHeight)),
    };
  }
  if (naturalWidth > 0 && naturalHeight > 0) {
    return {
      width: Math.max(1, Math.round(naturalWidth)),
      height: Math.max(1, Math.round(naturalHeight)),
    };
  }
  return { width: DEFAULT_SVG_WIDTH, height: DEFAULT_SVG_HEIGHT };
}

async function rasterizeSvgToBitmap(blob: Blob): Promise<ImageBitmap> {
  if (typeof document === "undefined" || typeof Image === "undefined") {
    throw new Error("SVG decoding requires a browser document");
  }

  const svgText = await blob.text();
  const parsed = parseSvgIntrinsicSize(svgText);
  const svgBlob =
    blob.type.toLowerCase().split(";")[0]?.trim() === "image/svg+xml"
      ? blob
      : new Blob([svgText], { type: "image/svg+xml" });

  const url = URL.createObjectURL(svgBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("Failed to decode SVG image"));
      element.src = url;
    });

    const { width, height } = resolveSvgCanvasDimensions(
      parsed,
      img.naturalWidth,
      img.naturalHeight,
    );
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not create 2D canvas context for SVG");
    ctx.drawImage(img, 0, 0, width, height);
    return await createImageBitmap(canvas);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export class BitmapDecoder {
  private pending = 0;

  decode(blob: Blob): Promise<ImageBitmap> {
    if (this.pending >= MAX_PENDING_BITMAP_DECODES) {
      return Promise.reject(new Error("Image decoder is busy with unfinished requests. Try again or reload this tab."));
    }
    this.pending++;
    return new Promise<ImageBitmap>((resolve, reject) => {
      let expired = false;
      const timer = setTimeout(() => {
        expired = true;
        reject(new Error("Image decode timed out"));
      }, BITMAP_DECODE_TIMEOUT_MS);
      const failed = (error: unknown) => {
        this.pending--;
        clearTimeout(timer);
        if (!expired) reject(error);
      };
      try {
        const decoding = isSvgBlob(blob)
          ? rasterizeSvgToBitmap(blob)
          : createImageBitmap(blob);
        void decoding.then(bitmap => {
          this.pending--;
          clearTimeout(timer);
          if (expired) bitmap.close();
          else resolve(bitmap);
        }, failed);
      } catch (error) {
        failed(error);
      }
    });
  }
}

// Shared by worker input and workflow dimension checks within this document.
const decoder = new BitmapDecoder();
export const decodeBitmap = (blob: Blob) => decoder.decode(blob);
