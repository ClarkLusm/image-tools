// Explicit, read-only production smoke. Never reuse the full E2E suite against production.
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { request as apiRequest } from "@playwright/test";
import { validImageProxyQuery, validReleaseHealth, publicImageContract } from "./public-probe-contract.mjs";

export const PRODUCTION_ORIGIN = "https://optimges.com";
const locales = [{ code: "en", prefix: "" }, { code: "vi", prefix: "/vi" }, { code: "de", prefix: "/de" }];
const pages = ["/", "/resize-image", "/image-workflow", "/convert-to-jpg", "/compress-image", "/blog", "/workspace"];
// Independent release acceptance inventory; do not import the site's sitemap generator.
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
export function validSitemapInventory(urls, origin) {
  const expected = locales.flatMap(({ prefix }) => routes.map(path => origin + localPath(prefix, path)));
  return Array.isArray(urls) && urls.length === expected.length && new Set(urls).size === expected.length &&
    expected.every(url => urls.includes(url));
}
const localPath = (prefix, path) => path === "/" ? prefix || "/" : prefix + path;
const paths = new Set(locales.flatMap(({ prefix }) => [
  ...pages.map(path => localPath(prefix, path)), prefix + "/png-to-jpg",
]));
const httpPaths = new Set([...paths, "/api/health", "/robots.txt", "/sitemap.xml", "/opengraph-image", "/favicon.ico"]);
const shaPattern = /^[0-9a-f]{40}$/;
const publicAssets = new Set(["/logo.webp", "/no-image.svg", "/favicon.ico", ...["background.png","cn.svg","de.svg","demo-portrait.jpg","en.svg","es.svg","fr.svg","hero-raster-to-svg.webp","jp.svg","ko.svg","raster-vs-vector-zoom.webp","svg-use-cases.webp","transparent-bg.jpg","uk.svg","vi.svg"].map(name => "/images/" + name)]);

export function productionOptions(env) {
  if (env.OPTIMGES_PRODUCTION_SMOKE !== "yes") throw new Error("Explicit production smoke opt-in required.");
  if (!shaPattern.test(env.OPTIMGES_EXPECTED_SHA ?? "")) throw new Error("A full expected deployment SHA is required.");
  return { origin: PRODUCTION_ORIGIN, expectedSha: env.OPTIMGES_EXPECTED_SHA };
}

// A browser-created blob URL is not an HTTP request. WebKit intercepts these
// image loads; Playwright route.fetch cannot retrieve browser-local blobs.
// Permit only the exact current-origin object-URL shape, using native loading.
export function localBlobRequest(value, method, origin) {
  if (method !== "GET") return false;
  try {
    const url = new URL(value);
    const prefix = "blob:" + origin + "/";
    return url.protocol === "blob:" && url.origin === origin &&
      value.startsWith(prefix) &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.slice(prefix.length));
  } catch { return false; }
}

export function permittedRequest(value, method, origin) {
  if (method !== "GET" && method !== "HEAD") return false;
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.origin !== origin || url.username || url.password || url.hash) return false;
    // Next's metadata-file favicon has a content-hash cache-buster. Do not
    // accept arbitrary query strings, tokens, or a wider set of asset paths.
    if (url.pathname === "/favicon.ico" && /^\?favicon\.[0-9a-f]{8,64}\.ico$/.test(url.search)) return true;
    if (httpPaths.has(url.pathname)) return !url.search;
    if (url.pathname.startsWith("/_next/static/")) return true;
    if (url.pathname === "/_next/image") {
      // Only same-origin relative image assets, never an arbitrary remote image proxy.
      return validImageProxyQuery(url.searchParams, publicAssets);
    }
    return !url.search && publicAssets.has(url.pathname);
  } catch { return false; }
}

class SmokeCheckError extends Error {}
function check(condition, code) { if (!condition) throw new SmokeCheckError(code); }

// Only emit allowlisted route names/categories, never arbitrary Location URLs,
// query strings, cookies, response bodies or network exception text.
export function redirectEvidence(requestUrl, location, status, origin) {
  const classify = value => {
    const url = new URL(value, origin);
    if (url.origin !== origin || url.username || url.password) return "external";
    if (url.search || url.hash) return "query-or-fragment";
    if (paths.has(url.pathname)) return url.pathname;
    return permittedRequest(url.href, "GET", origin) ? "allowed-asset-or-probe" : "unexpected-path";
  };
  const safe = value => { try { return value ? classify(value) : "missing"; } catch { return "invalid"; } };
  return { status, from: safe(requestUrl), to: safe(location) };
}
function cleanRoot(value, origin) { return value === origin ? origin + "/" : value; }

export function validHealth(body, headers, status, sha) {
  return validReleaseHealth(status, headers, body, sha);
}
export function validMetadata(data, locale, path, origin) {
  const expected = origin + localPath(locale.prefix, path);
  const alternate = locales.map(item => [item.code, origin + localPath(item.prefix, path)]);
  alternate.push(["x-default", origin + localPath("", path)]);
  const actual = data.alternates.map(([code, href]) => [code, cleanRoot(href, origin)]);
  const graphLocale = { en: "en_US", vi: "vi_VN", de: "de_DE" }[locale.code];
  return data.lang === locale.code && data.graphLocale.length === 1 && data.graphLocale[0] === graphLocale && data.titleCount === 1 && !!data.title.trim() &&
    data.description.length === 1 && !!data.description[0].trim() &&
    data.canonical.length === 1 && cleanRoot(data.canonical[0], origin) === expected &&
    JSON.stringify(actual.sort()) === JSON.stringify(alternate.sort()) &&
    (path === "/workspace" ? data.robots.includes("noindex") : !data.robots.includes("noindex"));
}

export async function runSmoke(browser, { origin, expectedSha }) {
  // This exported helper supports loopback regression only, besides the exact
  // approved production origin. The CLI cannot accept a caller-supplied origin.
  const parsed = new URL(origin);
  const local = parsed.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname);
  check(parsed.origin === origin && (origin === PRODUCTION_ORIGIN || local), "unsafe-origin");
  check((typeof expectedSha === "string" && shaPattern.test(expectedSha)) || (local && expectedSha === null), "invalid-expected-sha");
  const context = await browser.newContext({
    baseURL: origin, locale: "en-US", serviceWorkers: "block",
    acceptDownloads: true, viewport: { width: 390, height: 844 },
  });
  const results = [];
  const denied = { external: 0, sameOrigin: 0, mutation: 0, prefetch: 0, redirect: 0, httpError: 0 };
  let runtimeErrors = 0;
  let stage = "setup";
  let probe;
  let browserCookieCountBeforeNavigation = null;
  const redirects = [];
  const blockedRequests = [];
  let resizeStep = null;
  const report = () => ({ origin, expectedSha, checkedAt: new Date().toISOString(), results, denied, runtimeErrors,
    browserCookieCountBeforeNavigation, redirects, blockedRequests, resizeStep });
  const recordBlocked = (url, method, kind) => {
    if (blockedRequests.length >= 12) return;
    const path = url.protocol === "blob:" ? "blob" : url.pathname === "/favicon.ico" ? "favicon" :
      url.pathname.startsWith("/_next/static/") ? "next-static" :
      url.pathname.startsWith("/api/") ? "api" :
      paths.has(url.pathname) ? url.pathname : "other";
    blockedRequests.push({ kind, path, method: ["GET", "HEAD", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"].includes(method) ? method : "other" });
  };
  try {
    // context.request shares the browser's cookie jar. Explicit VI/DE HTTP
    // probes may set NEXT_LOCALE, which would redirect the later unprefixed
    // English navigation even with Accept-Language: en-US. Use an independent
    // APIRequestContext for all HTTP probes; leave browser storage fresh.
    probe = await apiRequest.newContext({
      baseURL: origin,
      extraHTTPHeaders: { "accept-language": "en-US,en;q=0.9", "cache-control": "no-cache" },
    });
    await context.route("**/*", async route => {
      const request = route.request();
      const url = new URL(request.url());
      const headers = request.headers();
      if (localBlobRequest(request.url(), request.method(), origin)) {
        // Never proxy browser-local object URLs through the HTTP fetcher.
        try { await route.continue(); }
        catch { denied.sameOrigin++; recordBlocked(url, request.method(), "blob-load-error"); await route.abort("failed").catch(() => {}); }
        return;
      }
      // Suppress Next link prefetch; no client route navigation is exercised.
      if (request.method() === "GET" && url.origin === origin &&
          (headers["next-router-prefetch"] === "1" || headers["purpose"] === "prefetch" || url.searchParams.has("_rsc"))) {
        denied.prefetch++;
        await route.abort("blockedbyclient");
        return;
      }
      if (permittedRequest(request.url(), request.method(), origin)) {
        // Playwright continuation can follow redirects without a second route
        // callback. Fetch without redirects and fulfill only non-redirects.
        try {
          const response = await route.fetch({ maxRedirects: 0, timeout: 12000 });
          if (response.status() >= 300 && response.status() < 400 && response.status() !== 304) {
            denied.redirect++;
            if (redirects.length < 8) redirects.push(redirectEvidence(request.url(), response.headers().location, response.status(), origin));
            await route.abort("blockedbyclient");
          } else {
            if (response.status() >= 400) {
              denied.httpError++;
              recordBlocked(url, request.method(), "http-error");
            }
            await route.fulfill({ response });
          }
        } catch { denied.sameOrigin++; recordBlocked(url, request.method(), "fetch-error"); await route.abort("failed").catch(() => {}); }
      } else {
        if (!["GET", "HEAD"].includes(request.method())) denied.mutation++;
        if (new URL(request.url()).origin === origin) denied.sameOrigin++;
        else denied.external++;
        recordBlocked(url, request.method(), "denied");
        await route.abort("blockedbyclient");
      }
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.setDefaultNavigationTimeout(20000);
    page.on("pageerror", () => { runtimeErrors++; });
    const get = async path => {
      check(httpPaths.has(path), "unexpected-http-path");
      return probe.get(origin + path, { maxRedirects: 0, timeout: 12000 });
    };
    async function health(label) {
      stage = label;
      const r = await get("/api/health");
      check(validHealth(await r.json(), r.headers(), r.status(), expectedSha), "health-contract-or-sha");
      results.push({ check: label, status: "PASS" });
      await r.dispose();
    }
    await health("initial-health");
    for (const locale of locales) {
      for (const path of pages) {
        const route = localPath(locale.prefix, path);
        stage = "metadata " + route;
        const r = await get(route);
        check(r.status() === 200 && (r.headers()["content-type"] ?? "").includes("text/html"), "page-http");
        const html = await r.text();
        // Parse the raw HTTP document, not client-repaired metadata.
        const data = await page.evaluate(source => {
          const doc = new DOMParser().parseFromString(source, "text/html");
          const attrs = (selector, attribute) => [...doc.querySelectorAll(selector)].map(n => n.getAttribute(attribute) ?? "");
          return {
            lang: doc.documentElement.getAttribute("lang"),
            graphLocale: attrs('meta[property="og:locale"]', "content"), title: doc.title, titleCount: doc.querySelectorAll("title").length,
            description: attrs('meta[name="description"]', "content"),
            canonical: attrs('link[rel="canonical"]', "href"),
            alternates: [...doc.querySelectorAll('link[rel="alternate"][hreflang]')].map(n => [n.getAttribute("hreflang"), n.getAttribute("href")]),
            robots: (attrs('meta[name="robots"]', "content").join(",") || "").toLowerCase(),
          };
        }, html);
        check(validMetadata(data, locale, path, origin), "metadata-contract");
        results.push({ check: stage, status: "PASS" });
        await r.dispose();
      }
      const alias = locale.prefix + "/png-to-jpg";
      stage = "legacy alias " + alias;
      const r = await get(alias);
      check(r.status() === 307 && new URL(r.headers().location ?? "", origin).href === origin + locale.prefix + "/convert-to-jpg/png", "alias-contract");
      results.push({ check: stage, status: "PASS" });
      await r.dispose();
    }
    stage = "sitemap";
    const sitemap = await get("/sitemap.xml");
    check(sitemap.status() === 200, "sitemap-http");
    const urls = await page.evaluate(source => {
      const doc = new DOMParser().parseFromString(source, "application/xml");
      if (doc.querySelector("parsererror")) return [];
      return [...doc.getElementsByTagName("loc")].map(node => node.textContent?.trim());
    }, await sitemap.text());
    check(validSitemapInventory(urls, origin), "sitemap-inventory");
    results.push({ check: stage, status: "PASS", count: urls.length });
    await sitemap.dispose();
    stage = "robots";
    const robots = await get("/robots.txt");
    check(robots.status() === 200 && (await robots.text()).split(/\r?\n/).some(line => line.trim() === "Sitemap: " + origin + "/sitemap.xml"), "robots-contract");
    results.push({ check: stage, status: "PASS" });
    await robots.dispose();

    for (const path of ["/opengraph-image", "/favicon.ico"]) {
      stage = "public asset " + path;
      const response = await get(path);
      try {
        const bytes = await response.body();
        check(publicImageContract(path, response.status(), response.headers()["content-type"], bytes), "public-image-contract");
        results.push({ check: stage, status: "PASS", bytes: bytes.length });
      } finally { await response.dispose(); }
    }

    stage = "local resize browser";
    resizeStep = "navigation";
    browserCookieCountBeforeNavigation = (await context.cookies()).length;
    check(browserCookieCountBeforeNavigation === 0, "browser-cookie-isolation");
    const response = await page.goto("/resize-image", { waitUntil: "domcontentloaded" });
    check(response?.status() === 200 && page.url() === origin + "/resize-image", "browser-navigation");
    check(await page.locator("html").getAttribute("lang") === "en", "rendered-lang");
    resizeStep = "fixture";
    const image = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 80; canvas.height = 40;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#006386"; ctx.fillRect(0, 0, 80, 40);
      return canvas.toDataURL("image/png").split(",")[1];
    });
    resizeStep = "source-selection";
    await page.locator('input[type="file"]').setInputFiles({ name: "synthetic-smoke.png", mimeType: "image/png", buffer: Buffer.from(image, "base64") });
    const width = page.getByRole("spinbutton", { name: "Width", exact: true });
    // Wait for actual source decode/hydration, not merely input presence.
    resizeStep = "source-dimensions";
    await page.waitForFunction(() => Array.from(document.querySelectorAll('input[type="number"]')).some(el => el.value === "80"));
    check(await width.inputValue() === "80", "source-width");
    resizeStep = "settings";
    await width.fill("40");
    check(await width.inputValue() === "40", "edited-width");
    resizeStep = "processing";
    await page.getByRole("button", { name: "Resize Image", exact: true }).click();
    await page.getByRole("img", { name: "Output preview", exact: true }).waitFor({ state: "visible" });
    resizeStep = "download";
    const pending = page.waitForEvent("download", { timeout: 15000 });
    await page.getByRole("button", { name: "Download Image", exact: true }).click();
    const download = await pending;
    const bytes = await readFile(await download.path());
    check(download.suggestedFilename() === "synthetic-smoke_40x20.png" && bytes.length >= 24 &&
      bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) &&
      bytes.readUInt32BE(16) === 40 && bytes.readUInt32BE(20) === 20, "download-contract");
    check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "mobile-overflow");
    results.push({ check: stage, status: "PASS", width: 40, height: 20, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") });
    await download.delete();
    resizeStep = "complete";
    stage = "browser-network-safety";
    check(denied.mutation === 0 && denied.sameOrigin === 0 && denied.redirect === 0 && denied.httpError === 0 && runtimeErrors === 0, "unexpected-request-or-runtime-error");
    results.push({ check: stage, status: "PASS" });
    await health("final-health");
    return { ...report(), status: "PASS" };
  } catch (error) {
    const reason = error instanceof SmokeCheckError ? error.message : error?.name === "TimeoutError" ? "timeout" : "browser-or-http-error";
    results.push({ check: stage, status: "FAIL", reason });
    return { ...report(), status: "FAIL" };
  } finally {
    try { await probe?.dispose(); } finally { await context.close(); }
  }
}

