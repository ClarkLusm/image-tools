import { describe, expect, it } from "vitest";
import { getWebpSubpageContent, type WebpSubpageKey } from "./webp-subpage-content";
import { getRemoveMetadataContent } from "@/app/[locale]/(app)/remove-metadata/content";

const locales = ["en", "vi", "de"] as const;
const subpages: WebpSubpageKey[] = ["png-to-webp", "jpg-to-webp", "webp-to-jpg"];

describe("WebP & EXIF localized SEO content", () => {
  it("loads complete WebP subpage content across en, vi, and de", async () => {
    for (const locale of locales) {
      for (const key of subpages) {
        const content = await getWebpSubpageContent(key, locale);
        expect(content.metaTitle.length).toBeGreaterThan(20);
        expect(content.metaDescription.length).toBeGreaterThan(60);
        expect(content.steps).toHaveLength(3);
        expect(content.faqs.length).toBeGreaterThanOrEqual(5);
        expect(content.highlights).toHaveLength(4);
        expect(content.sections.length).toBeGreaterThanOrEqual(2);
        expect(content.relatedTools.length).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("loads remove-metadata content with iPhone/Windows/Mac guide and no leaked SEO meta copy", async () => {
    for (const locale of locales) {
      const content = await getRemoveMetadataContent(locale);
      expect(content.deviceGuide.platforms).toHaveLength(3);
      expect(content.deviceGuide.platforms.map((p) => p.name).join(" ")).toMatch(/iPhone/i);
      expect(content.deviceGuide.platforms.map((p) => p.name).join(" ")).toMatch(/Windows/i);
      expect(content.deviceGuide.platforms.map((p) => p.name).join(" ")).toMatch(/Mac/i);
      expect(content.faqs.length).toBeGreaterThanOrEqual(5);

      const serialized = JSON.stringify(content).toLowerCase();
      expect(serialized).not.toContain("strong for seo");
      expect(serialized).not.toContain("long-tail authority page");
    }
  });
});
