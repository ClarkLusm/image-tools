import { describe, expect, it } from "vitest";
import sitemap from "../sitemap";
import robots from "../robots";
import { buildLocaleUrl, buildLanguageAlternates, localizeBreadcrumbUrl } from "./metadata";

const base = "https://optimges.example.test";

describe("SEO route contracts", () => {
  it("lists 177 unique indexable URLs, including all use cases, SVG subpages, and blog posts once per locale", () => {
    const urls = sitemap().map(entry => entry.url);
    expect(urls).toHaveLength(177);
    expect(new Set(urls).size).toBe(urls.length);
    for (const locale of ["en", "vi", "de"] as const) {
      expect(urls.filter(url => url === buildLocaleUrl(locale, "/compress-image/for/gmail"))).toHaveLength(1);
      expect(urls.filter(url => url === buildLocaleUrl(locale, "/compress-image/for/shopee-product"))).toHaveLength(1);
      expect(urls.filter(url => url === buildLocaleUrl(locale, "/compress-image/for/passport-photo"))).toHaveLength(1);
      expect(urls.filter(url => url === buildLocaleUrl(locale, "/compress-image-to/30kb"))).toHaveLength(1);
      expect(urls.filter(url => url === buildLocaleUrl(locale, "/convert-to-svg/png"))).toHaveLength(1);
      expect(urls.filter(url => url === buildLocaleUrl(locale, "/image-workflow"))).toHaveLength(1);
      expect(urls.filter(url => url === buildLocaleUrl(locale, "/blog"))).toHaveLength(1);
      expect(urls.filter(url => url === buildLocaleUrl(locale, "/blog/webp-vs-jpg-vs-png"))).toHaveLength(1);
      expect(urls.filter(url => url === buildLocaleUrl(locale, "/blog/how-to-check-if-photo-has-gps"))).toHaveLength(1);
      expect(urls).not.toContain(buildLocaleUrl(locale, "/png-to-jpg"));
      expect(urls).not.toContain(buildLocaleUrl(locale, "/coming-soon"));
      expect(urls).not.toContain(buildLocaleUrl(locale, "/workspace"));
    }
    expect(robots().sitemap).toBe(base + "/sitemap.xml");
  });
  it("localizes same-site breadcrumb destinations without double prefixes", () => {
    expect(localizeBreadcrumbUrl(base + "/", "vi")).toBe(base + "/vi");
    expect(localizeBreadcrumbUrl(base + "/convert-to-jpg/png", "de")).toBe(base + "/de/convert-to-jpg/png");
    expect(localizeBreadcrumbUrl(base + "/vi/resize-image", "vi")).toBe(base + "/vi/resize-image");
    expect(localizeBreadcrumbUrl(base + "/de/resize-image", "en")).toBe(base + "/resize-image");
    expect(localizeBreadcrumbUrl("https://external.example.test/path", "de")).toBe("https://external.example.test/path");
  });
  it("maps hreflang and x-default to the same logical route", () => {
    expect(buildLanguageAlternates("/convert-to-jpg/png")).toEqual({
      en: base + "/convert-to-jpg/png", vi: base + "/vi/convert-to-jpg/png",
      de: base + "/de/convert-to-jpg/png", "x-default": base + "/convert-to-jpg/png",
    });
  });
});
