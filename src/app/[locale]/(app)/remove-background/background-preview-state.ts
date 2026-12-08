// A request identity belongs to the source and the draft settings, not to
// the selected output version. Navigating history must never auto-run again.
export const DEFAULT_BACKGROUND = { threshold: 44, softness: 18 };
export const REFINE_DELAY_MS = 350;
export function backgroundRequestKey(sourceUrl: string, threshold: number, softness: number) {
  return JSON.stringify([sourceUrl, threshold, softness]);
}
export function shouldAutoProcess(ready: boolean, busy: boolean, adjusting: boolean, key: string, lastAttempt: string | null) {
  return ready && !busy && !adjusting && key !== lastAttempt;
}
export function backgroundDownloadFormat(mime: string) {
  return mime === "image/png" ? "PNG" : mime === "image/jpeg" ? "JPG" : mime === "image/webp" ? "WebP" : "";
}
