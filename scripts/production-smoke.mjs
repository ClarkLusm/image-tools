// Explicit, read-only production smoke. Never reuse the full E2E suite against production.
import { chromium } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";

export const PRODUCTION_ORIGIN = "https://optimges.com";
const locales = [{ code: "en", prefix: "" }, { code: "vi", prefix: "/vi" }, { code: "de", prefix: "/de" }];
const pages = ["/", "/resize-image", "/image-workflow", "/convert-to-jpg", "/compress-image", "/workspace"];
const localPath = (prefix, path) => path === "/" ? prefix || "/" : prefix + path;
const paths = new Set(locales.flatMap(({ prefix }) => [
  ...pages.map(path => localPath(prefix, path)), prefix + "/png-to-jpg",
]));
const httpPaths = new Set([...paths, "/api/health", "/robots.txt", "/sitemap.xml"]);
const shaPattern = /^[0-9a-f]{40}$/;
const publicAssets = new Set(["/logo.webp", "/no-image.svg", "/favicon.ico", ...["background.png","cn.svg","de.svg","demo-portrait.jpg","en.svg","es.svg","fr.svg","hero-raster-to-svg.webp","jp.svg","ko.svg","raster-vs-vector-zoom.webp","svg-use-cases.webp","transparent-bg.jpg","uk.svg","vi.svg"].map(name => "/images/" + name)]);

export function productionOptions(env) {
  if (env.OPTIMGES_PRODUCTION_SMOKE !== "yes") throw new Error("Explicit production smoke opt-in required.");
  if (!shaPattern.test(env.OPTIMGES_EXPECTED_SHA ?? "")) throw new Error("A full expected deployment SHA is required.");
  return { origin: PRODUCTION_ORIGIN, expectedSha: env.OPTIMGES_EXPECTED_SHA };
}

export function permittedRequest(value, method, origin) {
  if (method !== "GET" && method !== "HEAD") return false;
  try {
    const url = new URL(value);
    if (url.origin !== origin || url.username || url.password || url.hash) return false;
    if (httpPaths.has(url.pathname)) return !url.search;
    if (url.pathname.startsWith("/_next/static/")) return true;
    if (url.pathname === "/_next/image") {
      // Only same-origin relative image assets, never an arbitrary remote image proxy.
      const image = url.searchParams.get("url") ?? "";
      return publicAssets.has(image);
    }
    return !url.search && publicAssets.has(url.pathname);
  } catch { return false; }
}

function check(condition, code) { if (!condition) throw new Error(code); }
function cleanRoot(value, origin) { return value === origin ? origin + "/" : value; }

export function validHealth(body, headers, status, sha) {
  return status === 200 && (headers["content-type"] ?? "").includes("application/json") &&
    (headers["cache-control"] ?? "").includes("no-store") &&
    (headers["x-robots-tag"] ?? "").includes("noindex") &&
    body?.service === "optimges-web" && body?.status === "ok" && body?.releaseSha === sha &&
    Object.keys(body).sort().join(",") === "releaseSha,service,status";
}
export function validMetadata(data, locale, path, origin) {
  const expected = origin + localPath(locale.prefix, path);
  const alternate = locales.map(item => [item.code, origin + localPath(item.prefix, path)]);
  alternate.push(["x-default", origin + localPath("", path)]);
  const actual = data.alternates.map(([code, href]) => [code, cleanRoot(href, origin)]);
  const graphLocale = { en: "en_US", vi: "vi_VN", de: "de_DE" }[locale.code];
  return data.graphLocale.length === 1 && data.graphLocale[0] === graphLocale && data.titleCount === 1 && !!data.title.trim() &&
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
  const denied = { external: 0, sameOrigin: 0, mutation: 0, prefetch: 0, redirect: 0 };
  let runtimeErrors = 0;
  let stage = "setup";
  const report = () => ({ origin, expectedSha, checkedAt: new Date().toISOString(), results, denied, runtimeErrors });
  try {
    await context.route("**/*", async route => {
      const request = route.request();
      const url = new URL(request.url());
      const headers = request.headers();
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
            await route.abort("blockedbyclient");
          } else await route.fulfill({ response });
        } catch { denied.sameOrigin++; await route.abort("failed").catch(() => {}); }
      } else {
        if (!["GET", "HEAD"].includes(request.method())) denied.mutation++;
        if (new URL(request.url()).origin === origin) denied.sameOrigin++;
        else denied.external++;
        await route.abort("blockedbyclient");
      }
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.setDefaultNavigationTimeout(20000);
    page.on("pageerror", () => { runtimeErrors++; });
    const get = async path => {
      check(httpPaths.has(path), "unexpected-http-path");
      return context.request.get(origin + path, {
        maxRedirects: 0, timeout: 12000,
        headers: { "accept-language": "en-US,en;q=0.9", "cache-control": "no-cache" },
      });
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
      return [...doc.getElementsByTagName("loc")].map(node => node.textContent?.trim());
    }, await sitemap.text());
    check(urls.length === 138 && new Set(urls).size === 138, "sitemap-inventory-count");
    check(urls.every(value => {
      const url = new URL(value);
      return url.origin === origin && !url.search && !url.hash && !url.pathname.endsWith("/workspace") &&
        !url.pathname.startsWith("/api/") && !url.pathname.endsWith("/png-to-jpg");
    }), "sitemap-origin-or-exclusions");
    for (const locale of locales) for (const path of pages.filter(p => p !== "/workspace")) {
      check(urls.includes(origin + localPath(locale.prefix, path)), "sitemap-missing-route");
    }
    results.push({ check: stage, status: "PASS", count: urls.length });
    await sitemap.dispose();
    stage = "robots";
    const robots = await get("/robots.txt");
    check(robots.status() === 200 && (await robots.text()).split(/\r?\n/).some(line => line.trim() === "Sitemap: " + origin + "/sitemap.xml"), "robots-contract");
    results.push({ check: stage, status: "PASS" });
    await robots.dispose();

    stage = "local resize browser";
    const response = await page.goto("/resize-image", { waitUntil: "domcontentloaded" });
    check(response?.status() === 200 && page.url() === origin + "/resize-image", "browser-navigation");
    check(await page.locator("html").getAttribute("lang") === "en", "rendered-lang");
    const image = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 80; canvas.height = 40;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#006386"; ctx.fillRect(0, 0, 80, 40);
      return canvas.toDataURL("image/png").split(",")[1];
    });
    await page.locator('input[type="file"]').setInputFiles({ name: "synthetic-smoke.png", mimeType: "image/png", buffer: Buffer.from(image, "base64") });
    const width = page.getByRole("spinbutton", { name: "Width", exact: true });
    // Wait for actual source decode/hydration, not merely input presence.
    await page.waitForFunction(() => Array.from(document.querySelectorAll('input[type="number"]')).some(el => el.value === "80"));
    check(await width.inputValue() === "80", "source-width");
    await width.fill("40");
    check(await width.inputValue() === "40", "edited-width");
    await page.getByRole("button", { name: "Resize Image", exact: true }).click();
    await page.getByRole("img", { name: "Output preview", exact: true }).waitFor({ state: "visible" });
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
    stage = "browser-network-safety";
    check(denied.mutation === 0 && denied.sameOrigin === 0 && denied.redirect === 0 && runtimeErrors === 0, "unexpected-request-or-runtime-error");
    results.push({ check: stage, status: "PASS" });
    await health("final-health");
    return { ...report(), status: "PASS" };
  } catch {
    results.push({ check: stage, status: "FAIL" });
    return { ...report(), status: "FAIL" };
  } finally { await context.close(); }
}

async function main() {
  const options = productionOptions(process.env);
  const browser = await chromium.launch();
  try {
    const report = await runSmoke(browser, options);
    console.log(JSON.stringify(report, null, 2));
    if (report.status !== "PASS") process.exitCode = 1;
  } finally { await browser.close(); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => { console.error("Production smoke refused or could not start; check explicit opt-in, full SHA and Chromium installation."); process.exitCode = 1; });
}
