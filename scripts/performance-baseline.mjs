// Local production-build lab baseline; never visits production or submits jobs.
import { chromium, expect } from "@playwright/test";
import { spawn, execFileSync } from "node:child_process";
import { access, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const ORIGIN = "http://127.0.0.1:3100";
const ROUTES = ["/", "/compress-image", "/resize-image", "/crop-image", "/upscale-image"];
const SAMPLES = 3;
const PROFILES = [
  { name: "desktop", viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, mobile: false, cpu: 1, latency: 20, downKbps: 20000, upKbps: 10000 },
  { name: "mobile-emulated", viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, mobile: true, cpu: 4, latency: 150, downKbps: 1600, upKbps: 750 },
];

export function median(values) {
  const finite = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!finite.length) return null;
  const mid = Math.floor(finite.length / 2);
  return finite.length % 2 ? finite[mid] : (finite[mid - 1] + finite[mid]) / 2;
}

export function summarize(samples) {
  const groups = [];
  for (const profile of PROFILES) {
    for (const route of ROUTES) {
      const rows = samples.filter(s => s.profile === profile.name && s.route === route && s.status === "PASS");
      const metrics = {};
      for (const key of ["ttfbMs", "fcpMs", "lcpMs", "cls", "observedBlockingMs", "jsTransferBytes", "fontTransferBytes", "documentTransferBytes", "workerCountBefore", "searchMs", "uploadReadyMs", "resizeMs", "liveBlobUrlsAfterReset"]) {
        const values = rows.map(row => row.metrics[key]).filter(Number.isFinite);
        metrics[key] = { median: median(values), availableSamples: values.length };
      }
      groups.push({ profile: profile.name, route, successfulSamples: rows.length, metrics });
    }
  }
  return groups;
}

export function permittedRequest(url, method) {
  try { return new URL(url).origin === ORIGIN && ["GET", "HEAD"].includes(method); }
  catch { return false; }
}

async function assertPortFree() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(3100, "127.0.0.1", () => server.close(error => error ? reject(error) : resolve()));
  });
}

async function startServer() {
  await access(".next/BUILD_ID");
  await assertPortFree();
  const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], {
    env: { ...process.env, NEXT_PUBLIC_SITE_URL: "http://localhost:3100", NEXT_PUBLIC_IMAGE_TOOLS_API_URL: "http://localhost:3000/v1" },
    stdio: "ignore",
  });
  let spawnFailed = false;
  server.once("error", () => { spawnFailed = true; });
  try {
    for (let i = 0; i < 60; i++) {
      if (spawnFailed || server.exitCode !== null) throw new Error("Local Next server stopped.");
      try {
        const response = await fetch(ORIGIN, { signal: AbortSignal.timeout(1000), redirect: "error" });
        await response.body?.cancel();
        if (response.ok) return server;
      } catch { /* bounded startup probe */ }
      await delay(500);
    }
    throw new Error("Local Next server did not become ready.");
  } catch (error) { server.kill(); throw error; }
}

function installObservers() {
  const state = {
    lcp: null, shifts: [], longTasks: [], supported: [],
    created: 0, revoked: 0, live: new Set(),
  };
  window.__optimgesPerf = state;
  function observe(type, consume) {
    if (!PerformanceObserver.supportedEntryTypes.includes(type)) return;
    state.supported.push(type);
    const observer = new PerformanceObserver(list => {
      for (const entry of list.getEntries()) consume(entry);
    });
    observer.observe({ type, buffered: true });
  }
  observe("largest-contentful-paint", entry => { state.lcp = entry.startTime; });
  observe("layout-shift", entry => {
    if (!entry.hadRecentInput) state.shifts.push({ time: entry.startTime, value: entry.value });
  });
  observe("longtask", entry => { state.longTasks.push(entry.duration); });
  const create = URL.createObjectURL.bind(URL);
  const revoke = URL.revokeObjectURL.bind(URL);
  URL.createObjectURL = blob => {
    const url = create(blob); state.created++; state.live.add(url); return url;
  };
  URL.revokeObjectURL = url => {
    if (state.live.delete(url)) state.revoked++;
    revoke(url);
  };
}

async function captureInitial(page) {
  return page.evaluate(() => {
    const state = window.__optimgesPerf;
    const nav = performance.getEntriesByType("navigation")[0];
    const resources = performance.getEntriesByType("resource");
    const js = resources.filter(entry => new URL(entry.name).pathname.endsWith(".js"));
    const fonts = resources.filter(entry => /\.(woff2?|ttf|otf)$/i.test(new URL(entry.name).pathname));
    let maxCls = 0, windowValue = 0, start = -Infinity, previous = -Infinity;
    for (const shift of state.shifts) {
      if (shift.time - previous >= 1000 || shift.time - start >= 5000) {
        start = shift.time; windowValue = 0;
      }
      windowValue += shift.value;
      maxCls = Math.max(maxCls, windowValue);
      previous = shift.time;
    }
    return {
      ttfbMs: nav?.responseStart ?? null,
      fcpMs: performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null,
      lcpMs: state.lcp,
      cls: state.supported.includes("layout-shift") ? maxCls : null,
      observedBlockingMs: state.supported.includes("longtask") ? state.longTasks.reduce((sum, ms) => sum + Math.max(0, ms - 50), 0) : null,
      documentTransferBytes: nav?.transferSize ?? null,
      jsTransferBytes: js.reduce((sum, entry) => sum + entry.transferSize, 0),
      jsResourceCount: js.length,
      fontTransferBytes: fonts.reduce((sum, entry) => sum + entry.transferSize, 0),
      fontResourceCount: fonts.length,
      observedUntilMs: performance.now(),
    };
  });
}

async function exercise(page, route, metrics) {
  if (route === "/") {
    const directory = page.getByRole("region", { name: "All image tools", exact: true });
    const search = directory.getByRole("searchbox", { name: "Search tools", exact: true });
    await expect(directory.getByRole("heading", { level: 3 })).toHaveCount(18, { timeout: 10000 });
    const start = performance.now();
    await search.fill("100kb");
    await expect(directory.getByRole("heading", { level: 3 })).toHaveCount(1, { timeout: 10000 });
    metrics.searchMs = performance.now() - start;
  }
  if (route !== "/resize-image") return;
  const data = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 320; canvas.height = 160;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#006386"; ctx.fillRect(0, 0, 320, 160);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const start = performance.now();
  await page.locator('input[type="file"]').setInputFiles({ name: "synthetic.png", mimeType: "image/png", buffer: Buffer.from(data, "base64") });
  const width = page.getByRole("spinbutton", { name: "Width", exact: true });
  await expect(width).toHaveValue("320", { timeout: 10000 });
  metrics.uploadReadyMs = performance.now() - start;
  await width.fill("160");
  await expect(page.getByRole("spinbutton", { name: "Height", exact: true })).toHaveValue("80");
  const processStart = performance.now();
  await page.getByRole("button", { name: "Resize Image", exact: true }).click();
  await expect(page.getByRole("img", { name: "Output preview", exact: true })).toBeVisible({ timeout: 15000 });
  metrics.resizeMs = performance.now() - processStart;
  await page.getByRole("button", { name: "Resize Another", exact: true }).click();
  await expect(page.getByRole("button", { name: "Select image", exact: true })).toBeVisible();
  await delay(500);
  Object.assign(metrics, await page.evaluate(() => ({
    blobUrlsCreated: window.__optimgesPerf.created,
    blobUrlsRevoked: window.__optimgesPerf.revoked,
    liveBlobUrlsAfterReset: window.__optimgesPerf.live.size,
  })));
}

async function sample(browser, profile, route, index) {
  const context = await browser.newContext({
    viewport: profile.viewport, deviceScaleFactor: profile.deviceScaleFactor,
    isMobile: profile.mobile, hasTouch: profile.mobile, locale: "en-US",
    serviceWorkers: "block",
  });
  let blockedRequests = 0;
  let workers = 0;
  const result = { profile: profile.name, route, sample: index, status: "FAIL", metrics: {} };
  try {
    await context.route("**/*", requestRoute => {
      const request = requestRoute.request();
      if (permittedRequest(request.url(), request.method())) return requestRoute.continue();
      blockedRequests++;
      return requestRoute.abort();
    });
    await context.addInitScript(installObservers);
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on("worker", () => { workers++; });
    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false, latency: profile.latency,
      downloadThroughput: profile.downKbps * 1000 / 8,
      uploadThroughput: profile.upKbps * 1000 / 8,
    });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.cpu });
    const response = await page.goto(ORIGIN + route, { waitUntil: "load", timeout: 45000 });
    result.http = response?.status() ?? null;
    if (result.http !== 200) throw new Error("Unexpected page response.");
    await page.getByRole("heading", { level: 1 }).first().waitFor({ state: "visible" });
    await delay(1500);
    result.metrics = await captureInitial(page);
    result.metrics.workerCountBefore = workers;
    await exercise(page, route, result.metrics);
    result.metrics.workerCountAfter = workers;
    result.status = "PASS";
  } catch {
    result.note = "Sample did not complete; inspect local build and selectors. Raw error withheld.";
  } finally {
    result.blockedRequests = blockedRequests;
    await context.close();
  }
  return result;
}

async function run() {
  const report = {
    schemaVersion: 1, date: new Date().toISOString(), commit: process.env.GITHUB_SHA ?? null,
    node: process.version, platform: process.platform, profiles: PROFILES,
    origin: ORIGIN, cache: "fresh context, disabled HTTP cache", settleMs: 1500,
    samplesPerRouteProfile: SAMPLES, fieldData: "unavailable", lighthouse: "not run",
    samples: [],
  };
  if (!report.commit) {
    try { report.commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(); } catch { /* optional metadata */ }
  }
  let server, browser;
  try {
    server = await startServer();
    browser = await chromium.launch();
    report.browserVersion = browser.version();
    for (const profile of PROFILES) {
      for (const route of ROUTES) {
        for (let index = 1; index <= SAMPLES; index++) {
          const result = await sample(browser, profile, route, index);
          report.samples.push(result);
          console.log(profile.name, route, index, result.status);
        }
      }
    }
  } catch {
    report.note = "Lab setup or sampling failed; check build, port 3100 and Chromium installation.";
    process.exitCode = 1;
  } finally {
    await browser?.close();
    server?.kill();
    report.summary = summarize(report.samples);
    await writeFile("performance-report.json", JSON.stringify(report, null, 2) + "\n");
  }
  if (report.samples.length !== PROFILES.length * ROUTES.length * SAMPLES || report.samples.some(row => row.status !== "PASS")) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await run();
}
