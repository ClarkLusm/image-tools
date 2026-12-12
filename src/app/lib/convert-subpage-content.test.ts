import { describe, expect, it } from "vitest";
import {
  getConvertSubpageContent,
  type ConvertSubpageKey,
} from "./convert-subpage-content";

const locales = ["en", "vi", "de"] as const;
const subpages: ConvertSubpageKey[] = [
  "webp-to-png",
  "jpg-to-png",
  "svg-to-png",
  "svg-to-jpg",
  "svg-to-webp",
  "png-to-svg",
  "jpg-to-svg",
];

describe("remaining convert subpage localized SEO content", () => {
  it("loads complete content across en, vi, and de with concise visible headers", async () => {
    for (const locale of locales) {
      for (const key of subpages) {
        const content = await getConvertSubpageContent(key, locale);
        expect(content.metaTitle.length).toBeGreaterThan(25);
        expect(content.metaDescription.length).toBeGreaterThan(60);
        expect(content.title.length).toBeLessThanOrEqual(30);
        expect(content.description.length).toBeLessThanOrEqual(110);
        expect(content.steps).toHaveLength(3);
        expect(content.faqs.length).toBeGreaterThanOrEqual(5);
        expect(content.highlights).toHaveLength(4);
        expect(content.sections.length).toBeGreaterThanOrEqual(2);
        expect(content.relatedTools.length).toBeGreaterThanOrEqual(4);
      }
    }
  });
});
