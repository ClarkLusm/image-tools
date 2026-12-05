// The platform cannot abort createImageBitmap. A timed-out native decode
// remains accounted for until it settles, and its late bitmap is closed.
export const BITMAP_DECODE_TIMEOUT_MS = 30_000;
export const MAX_PENDING_BITMAP_DECODES = 2;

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
        void createImageBitmap(blob).then(bitmap => {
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
