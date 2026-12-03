import { describe, expect, it } from "vitest";
import { centeredPercentCrop, toSourceCrop, outputExtension, validDimensions } from "./editor-geometry";

describe("editor geometry", () => {
  it("centers fixed aspect crops in source space, regardless of rendered size", () => {
    const size = { width: 320, height: 160 };
    expect(centeredPercentCrop(size, 1)).toEqual({ unit: "%", x: 25, y: 0, width: 50, height: 100 });
    expect(toSourceCrop(centeredPercentCrop(size, 1), size)).toEqual({ x: 80, y: 0, width: 160, height: 160 });
    expect(toSourceCrop(centeredPercentCrop({ width: 160, height: 320 }, 1), { width: 160, height: 320 })).toEqual({ x: 0, y: 80, width: 160, height: 160 });
  });
  it("preserves the default free crop and rounds/clamps both edges", () => {
    expect(toSourceCrop(centeredPercentCrop({ width: 100, height: 200 }), { width: 100, height: 200 })).toEqual({ x: 10, y: 20, width: 80, height: 160 });
    expect(toSourceCrop({ unit: "%", x: 95, y: 98, width: 10, height: 10 }, { width: 100, height: 100 })).toEqual({ x: 95, y: 98, width: 5, height: 2 });
    expect(toSourceCrop({ unit: "%", x: 0, y: 0, width: 0, height: 100 }, { width: 100, height: 100 })).toBeNull();
    expect(toSourceCrop(undefined, { width: 1, height: 1 })).toBeNull();
  });
  it("rejects invalid sizes and uses the actual encoded MIME type", () => {
    expect(validDimensions(0, 100)).toBe(false);
    expect(validDimensions(3.5, 100)).toBe(false);
    expect(validDimensions(Infinity, 100)).toBe(false);
    expect(validDimensions(1, 100)).toBe(true);
    expect(outputExtension("image/webp")).toBe("webp");
    expect(outputExtension("image/jpeg")).toBe("jpg");
    expect(outputExtension("image/png")).toBe("png");
  });
});
