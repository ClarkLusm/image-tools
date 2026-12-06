import { describe, expect, it } from "vitest";
import { pinchPreviewZoom } from "./preview-geometry";

describe("pinch preview scale", () => {
  it("scales from initial fit or explicit zoom and clamps to the existing range", () => {
    expect(pinchPreviewZoom(50, 100, 200)).toBe(100);
    expect(pinchPreviewZoom(100, 100, 150)).toBe(150);
    expect(pinchPreviewZoom(100, 100, 5)).toBe(25);
    expect(pinchPreviewZoom(200, 100, 500)).toBe(400);
    expect(pinchPreviewZoom(100, 0, 50)).toBe(100);
  });
});
