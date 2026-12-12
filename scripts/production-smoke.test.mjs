import { describe, it, expect } from "vitest";
import { productionOptions, permittedRequest, localBlobRequest, validHealth, validMetadata, validSitemapInventory, redirectEvidence, PRODUCTION_ORIGIN } from "./production-smoke-runner.mjs";
const sha = "a".repeat(40);
describe("production smoke safety", () => {
  it("requires explicit opt-in and exact SHA and fixes production origin", () => {
    expect(() => productionOptions({})).toThrow();
    expect(() => productionOptions({ OPTIMGES_PRODUCTION_SMOKE: "yes", OPTIMGES_EXPECTED_SHA: "abc" })).toThrow();
    expect(productionOptions({ OPTIMGES_PRODUCTION_SMOKE: "yes", OPTIMGES_EXPECTED_SHA: sha, E2E_BASE_URL: "https://evil.test" })).toEqual({ origin: PRODUCTION_ORIGIN, expectedSha: sha });
  });
  it("permits only known pages and safe same-origin static assets", () => {
    for (const path of ["/", "/vi", "/de/workspace", "/resize-image", "/api/health", "/sitemap.xml", "/_next/static/chunks/test.js", "/logo.webp", "/_next/image?url=%2Flogo.webp&w=256&q=75"]) {
      expect(permittedRequest(PRODUCTION_ORIGIN + path, "GET", PRODUCTION_ORIGIN), path).toBe(true);
    }
    for (const path of ["/api/jobs", "/v1/image-tools/jobs", "/api/private.png", "/_next/image?url=%2Fapi%2Fprivate.png&w=128&q=75", "/unlisted.png", "/resize-image?token=test", "/_next/image?url=https%3A%2F%2Fevil.test%2Fimage.png", "/_next/image?url=%2F%2Fevil.test%2Fimage.png"]) {
      expect(permittedRequest(PRODUCTION_ORIGIN + path, "GET", PRODUCTION_ORIGIN), path).toBe(false);
    }
    expect(permittedRequest(PRODUCTION_ORIGIN + "/api/health", "POST", PRODUCTION_ORIGIN)).toBe(false);
    expect(permittedRequest("https://api.optimges.com/api/health", "GET", PRODUCTION_ORIGIN)).toBe(false);
  });
  it("allows Next versioned favicon only with its exact cache-buster syntax", () => {
    const origin = PRODUCTION_ORIGIN;
    const actual = "/favicon.ico?favicon.03b30d3e.ico";
    expect(permittedRequest(origin + actual, "GET", origin)).toBe(true);
    expect(permittedRequest(origin + actual, "HEAD", origin)).toBe(true);
    for (const path of ["/favicon.ico?token=secret", actual + "&token=secret",
      "/favicon.ico?favicon.nope.ico", "/api/private.ico?favicon.03b30d3e.ico",
      "/favicon.ico?favicon.03b30d3e.ico#fragment"]) {
      expect(permittedRequest(origin + path, "GET", origin)).toBe(false);
    }
    expect(permittedRequest(origin + actual, "POST", origin)).toBe(false);
    expect(permittedRequest("https://other.test" + actual, "GET", origin)).toBe(false);
  });
  it("separates native same-origin blob reads from HTTP fetching", () => {
    const uuid = "d887b697-e010-4668-beb0-2388d2e33929";
    for (const origin of [PRODUCTION_ORIGIN, "http://localhost:3100"]) {
      const url = "blob:" + origin + "/" + uuid;
      expect(localBlobRequest(url, "GET", origin)).toBe(true);
      expect(permittedRequest(url, "GET", origin)).toBe(false);
      expect(localBlobRequest(url, "POST", origin)).toBe(false);
      for (const bad of ["blob:https://other.test/" + uuid, "blob:null/" + uuid,
        url + "?token=secret", url + "#fragment", "blob:" + origin + "/api/jobs",
        origin + "/" + uuid, "data:image/png;base64,AA=="]) {
        expect(localBlobRequest(bad, "GET", origin)).toBe(false);
      }
    }
  });
  it("requires exact SHA, strict schema, status and no-store/noindex", () => {
    const body = { service: "optimges-web", status: "ok", releaseSha: sha };
    const headers = { "content-type": "application/json", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" };
    expect(validHealth(body, headers, 200, sha)).toBe(true);
    expect(validHealth(body, headers, 200, "b".repeat(40))).toBe(false);
    expect(validHealth({ ...body, token: "secret" }, headers, 200, sha)).toBe(false);
    expect(validHealth(body, headers, 503, sha)).toBe(false);
    expect(validHealth(body, { ...headers, "cache-control": "public" }, 200, sha)).toBe(false);
  });
  it("reports only sanitized categories for blocked redirects", () => {
    const origin = PRODUCTION_ORIGIN;
    expect(redirectEvidence(origin + "/resize-image", "/de/resize-image", 307, origin)).toEqual({ status: 307, from: "/resize-image", to: "/de/resize-image" });
    expect(redirectEvidence(origin + "/resize-image", "https://example.test/private?token=secret", 302, origin)).toEqual({ status: 302, from: "/resize-image", to: "external" });
    expect(redirectEvidence(origin + "/resize-image", "/api/private?token=secret", 302, origin)).toEqual({ status: 302, from: "/resize-image", to: "query-or-fragment" });
    expect(redirectEvidence(origin + "/resize-image", "/private-secret-path", 302, origin)).toEqual({ status: 302, from: "/resize-image", to: "unexpected-path" });
    expect(redirectEvidence(origin + "/resize-image", "", 302, origin).to).toBe("missing");
  });
  it("requires localized canonical/hreflang and correct index policy", () => {
    const path = "/workspace";
    const origin = PRODUCTION_ORIGIN;
    const data = { lang: "vi", graphLocale: ["vi_VN"], titleCount: 1, title: "Workspace", description: ["Description"],
      canonical: [origin + "/vi" + path], alternates: [["en", origin + path], ["vi", origin + "/vi" + path], ["de", origin + "/de" + path], ["x-default", origin + path]], robots: "noindex, follow" };
    const locale = { code: "vi", prefix: "/vi" };
    expect(validMetadata(data, locale, path, origin)).toBe(true);
    expect(validMetadata({ ...data, graphLocale: ["en_US"] }, locale, path, origin)).toBe(false);
    expect(validMetadata({ ...data, lang: "en" }, locale, path, origin)).toBe(false);
    expect(validMetadata({ ...data, lang: null }, locale, path, origin)).toBe(false);
    expect(validMetadata({ ...data, robots: "index" }, locale, path, origin)).toBe(false);
    expect(validMetadata({ ...data, canonical: [origin + path] }, locale, path, origin)).toBe(false);
    expect(validMetadata({ ...data, alternates: data.alternates.slice(1) }, locale, path, origin)).toBe(false);
  });
});


describe("exact public sitemap inventory", () => {
  it("rejects substituted or duplicated paths even with the original count", () => {
    const staticRoutes = [
      "/", "/compress-image", "/resize-image", "/image-workflow", "/upscale-image", "/remove-metadata",
      "/remove-background", "/crop-image", "/convert-to-jpg", "/convert-to-jpg/png",
      "/convert-to-jpg/webp", "/convert-to-jpg/svg", "/convert-to-webp",
      "/convert-to-webp/jpg", "/convert-to-webp/png", "/convert-to-webp/svg",
      "/convert-to-png", "/convert-to-png/jpg", "/convert-to-png/webp",
      "/convert-to-png/svg", "/convert-to-svg", "/convert-to-svg/png", "/convert-to-svg/jpg", "/resize-instagram", "/resize-tiktok",
      "/resize-youtube", "/resize-facebook", "/blog", "/about", "/privacy", "/terms",
    ];
    const routes = [
      ...staticRoutes,
      ...["10kb", "20kb", "30kb", "40kb", "50kb", "100kb", "200kb", "300kb", "500kb", "1mb", "2mb"].map(size => "/compress-image-to/" + size),
      ...["email-attachments", "gmail", "whatsapp", "telegram", "shopify-product", "etsy-listing", "wordpress", "linkedin-banner", "shopee-product", "tiktok-shop", "passport-photo", "visa-application", "cv-resume"].map(slug => "/compress-image/for/" + slug),
      ...["webp-vs-jpg-vs-png", "how-to-upload-webp-wordpress-shopify", "what-is-exif-and-why-remove-it", "how-to-check-if-photo-has-gps"].map(slug => "/blog/" + slug),
    ];
    const urls = ["", "/vi", "/de"].flatMap(prefix => routes.map(path => PRODUCTION_ORIGIN + (path === "/" ? prefix || "/" : prefix + path)));
    expect(urls).toHaveLength(177);
    expect(validSitemapInventory([...urls].reverse(), PRODUCTION_ORIGIN)).toBe(true);
    for (const prefix of ["", "/vi", "/de"]) {
      expect(urls).toContain(PRODUCTION_ORIGIN + prefix + "/blog");
      expect(urls).toContain(PRODUCTION_ORIGIN + prefix + "/blog/webp-vs-jpg-vs-png");
    }
    const substituted = [...urls]; substituted[20] = PRODUCTION_ORIGIN + "/not-a-canonical-tool";
    expect(validSitemapInventory(substituted, PRODUCTION_ORIGIN)).toBe(false);
    const duplicates = [...urls]; duplicates[20] = duplicates[21];
    expect(validSitemapInventory(duplicates, PRODUCTION_ORIGIN)).toBe(false);
    expect(validSitemapInventory(urls.slice(1), PRODUCTION_ORIGIN)).toBe(false);
  });
});
