import { describe, expect, it } from "vitest";
import { catalogTools, targetLinks, normalizeToolQuery, toolCategories, toolPathMatches } from "./tool-catalog";

describe("tool catalog", () => {
  it("contains unique routes, four categories and valid target links", () => {
    const paths = [...catalogTools.map((item) => item.path), ...targetLinks.map((item) => item.path)];
    expect(paths).toHaveLength(18);
    expect(new Set(paths).size).toBe(paths.length);
    expect(new Set(catalogTools.map((item) => item.category))).toEqual(new Set(toolCategories));
    expect(targetLinks.map((item) => item.path)).toContain("/compress-image-to/100kb");
  });
  it("normalizes Vietnamese and German search terms", () => {
    expect(normalizeToolQuery("  Đổi KÍCH thước  ")).toBe("doi kich thuoc");
    expect(normalizeToolQuery("Größe Ändern")).toBe("große andern");
    expect(normalizeToolQuery("große andern")).toBe(normalizeToolQuery("Größe Ändern"));
  });
  it("matches nested tool paths without matching unrelated path prefixes", () => {
    const compress = catalogTools.find((item) => item.translationKey === "compressImage")!;
    expect(toolPathMatches("/compress-image-to/100kb", compress)).toBe(true);
    expect(toolPathMatches("/compress-image/for/gmail", compress)).toBe(true);
    expect(toolPathMatches("/compress-image-unrelated", compress)).toBe(false);
  });
});
