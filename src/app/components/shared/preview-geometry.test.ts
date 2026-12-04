import { describe, expect, it } from "vitest";
import { scaledPreviewSize, stepPreviewZoom } from "./preview-geometry";

describe("preview geometry", () => {
  it("uses original CSS pixel dimensions at actual size", () => {
    expect(scaledPreviewSize({ width: 1920, height: 1080 }, 100)).toEqual({ width: 1920, height: 1080 });
  });
  it("scales both axes without rounding away fractional pixels", () => {
    expect(scaledPreviewSize({ width: 101, height: 53 }, 25)).toEqual({ width: 25.25, height: 13.25 });
    expect(scaledPreviewSize({ width: 101, height: 53 }, 400)).toEqual({ width: 404, height: 212 });
  });
  it("steps by 25 percentage points and clamps at 25–400", () => {
    expect(stepPreviewZoom(null, 1)).toBe(125);
    expect(stepPreviewZoom(null, -1)).toBe(75);
    expect(stepPreviewZoom(25, -1)).toBe(25);
    expect(stepPreviewZoom(400, 1)).toBe(400);
    expect(stepPreviewZoom(100, 1)).toBe(125);
  });
});
