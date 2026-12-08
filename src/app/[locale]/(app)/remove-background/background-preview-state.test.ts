import { describe, expect, it } from "vitest";
import { backgroundRequestKey, shouldAutoProcess, backgroundDownloadFormat } from "./background-preview-state";

describe("background removal auto preview", () => {
  const original = backgroundRequestKey("blob:original", 44, 18);
  it("processes only a ready source with new settings and no active operation or gesture", () => {
    expect(shouldAutoProcess(true, false, false, original, null)).toBe(true);
    expect(shouldAutoProcess(false, false, false, original, null)).toBe(false);
    expect(shouldAutoProcess(true, true, false, original, null)).toBe(false);
    expect(shouldAutoProcess(true, false, true, original, null)).toBe(false);
    expect(shouldAutoProcess(true, false, false, original, original)).toBe(false);
    expect(shouldAutoProcess(true, false, false, backgroundRequestKey("blob:original", 45, 18), original)).toBe(true);
    expect(shouldAutoProcess(true, false, false, backgroundRequestKey("blob:replacement", 44, 18), original)).toBe(true);
  });
  it("labels the actual encoded result, not the default format", () => {
    expect(["image/png", "image/jpeg", "image/webp", ""].map(backgroundDownloadFormat)).toEqual(["PNG", "JPG", "WebP", ""]);
  });
});
