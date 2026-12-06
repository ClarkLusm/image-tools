// Local production-build lab baseline; never visits production or submits jobs.
import { chromium, expect } from "@playwright/test";
import { spawn, execFileSync } from "node:child_process";
import { access, cp, mkdir, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const ORIGIN = "http://localhost:3100";
export const ROUTES = ["/", "/compress-image", "/resize-image", "/crop-image", "/upscale-image"];
export const SAMPLES = 3;
export const PROFILES = [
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
    server.listen(3100, "localhost", () => server.close(error => error ? reject(error) : resolve()));
  });
}

// Keep diagnostic output limited to known stages and error categories, never URLs,
// raw exception messages, environment values, or server response bodies.
export function failureKind(error) {
  const code = error?.code ?? error?.cause?.code;
  if (["EADDRINUSE", "ENOENT", "EACCES", "ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "ENOTFOUND", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_SOCKET"].includes(code)) return code;
  if (error?.name === "TimeoutError" || error?.name === "AbortError") return "timeout";
  return "unexpected-error";
}

// Match the origin used by the successful E2E suite and build-time site URL.
// Never follow an external redirect or count a redirect as successful readiness.
export async function probeLocalPage(path, fetcher = fetch) {
  const expected = new URL(path, ORIGIN);
  if (expected.origin !== ORIGIN) throw new Error("Non-local probe refused.");
  let current = expected;
  const visited = new Set([current.href]);
  const result = { lastHttp: null, redirects: 0, redirectIssue: null, ready: false };
  for (;;) {
    const response = await fetcher(current.href, {
      headers: { "accept-language": "en-US,en;q=0.9" },
      signal: AbortSignal.timeout(5000), redirect: "manual",
    });
    result.lastHttp = response.status;
    const location = response.headers.get("location");
    await response.body?.cancel().catch(() => {});
    if (![301, 302, 303, 307, 308].includes(response.status)) {
      result.ready = response.status === 200 && current.pathname === expected.pathname && !current.search;
      if (response.status === 200 && !result.ready) result.redirectIssue = "unexpected-final-path";
      return result;
    }
    result.redirects++;
    if (!location) { result.redirectIssue = "missing-location"; return result; }
    let target;
    try { target = new URL(location, current); }
    catch { result.redirectIssue = "invalid-location"; return result; }
    if (target.origin !== ORIGIN || target.username || target.password) {
      result.redirectIssue = "outside-local-origin"; return result;
    }
    if (visited.has(target.href)) { result.redirectIssue = "redirect-loop"; return result; }
    if (result.redirects > 4) { result.redirectIssue = "redirect-limit"; return result; }
    visited.add(target.href);
    current = target;
  }
}

async function startServer(startup) {
  startup.stage = "check-build";
  await access(".next/BUILD_ID");
  await access(".next/standalone/server.js");
  startup.stage = "prepare-static-assets";
  // Next's standalone output intentionally omits these directories.
  await mkdir(".next/standalone/.next", { recursive: true });
  await cp(".next/static", ".next/standalone/.next/static", { recursive: true });
  await cp("public", ".next/standalone/public", { recursive: true });
  startup.stage = "check-port";
  await assertPortFree();
  startup.stage = "spawn-standalone";
  console.log("[perf:lab] Starting standalone build on loopback port 3100");
  const server = spawn(process.execPath, [".next/standalone/server.js"], {
    env: {
      ...process.env, NODE_ENV: "production", HOSTNAME: "localhost", PORT: "3100",
      NEXT_PUBLIC_SITE_URL: "http://localhost:3100",
      NEXT_PUBLIC_IMAGE_TOOLS_API_URL: "http://localhost:3000/v1",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  // Drain both pipes. Record only whether Next emitted its Ready marker and
  // whether stderr was used, rather than persisting unsanitized server logs.
  server.stdout.on("data", chunk => {
    if (/Ready in/i.test(String(chunk))) startup.serverReadyMarker = true;
  });
  server.stderr.on("data", () => { startup.serverStderr = true; });
  let spawnFailed = false;
  server.once("error", error => { spawnFailed = true; startup.spawnError = failureKind(error); });
  startup.stage = "http-readiness";
  startup.attempts = 0;
  const deadline = Date.now() + 60000;
  try {
    while (Date.now() < deadline) {
      if (spawnFailed || server.exitCode !== null || server.signalCode !== null) {
        startup.exitCode = server.exitCode;
        startup.exitedBySignal = server.signalCode !== null;
        throw new Error("Local standalone process exited.");
      }
      startup.attempts++;
      try {
        Object.assign(startup, await probeLocalPage("/"));
        delete startup.lastProbeError;
        if (startup.ready) {
          startup.stage = "ready";
          console.log("[perf:lab] Standalone ready: HTTP 200");
          return server;
        }
      } catch (error) { startup.lastProbeError = failureKind(error); }
      if (startup.redirectIssue) {
        throw new Error("Local readiness redirect rejected.");
      }
      if (startup.attempts === 1 || startup.attempts % 10 === 0) {
        console.log("[perf:lab] Readiness", JSON.stringify(startup));
      }
      await delay(500);
    }
    throw new Error("Local standalone server did not become ready.");
  } catch (error) { server.kill(); throw error; }
}

export function installObservers() {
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

// Diagnostic only: keep known local Next chunk filenames and numeric sizes,
// never raw URLs, queries, response bodies or third-party resources.
export function summarizeLocalChunks(entries) {
  const chunks = new Map();
  for (const entry of entries) {
    try {
      const url = new URL(entry.name);
      if (url.origin !== ORIGIN || url.search || url.hash || url.username || url.password ||
          !/^\/_next\/static\/chunks\/[a-zA-Z0-9._~-]+\.js$/.test(url.pathname)) continue;
      const sizes = [entry.transferSize, entry.encodedBodySize, entry.decodedBodySize];
      if (!sizes.every(value => Number.isFinite(value) && value >= 0)) continue;
      const name = url.pathname.split("/").pop();
      const row = chunks.get(name) ?? { name, transferBytes: 0, encodedBytes: 0, decodedBytes: 0, requests: 0 };
      row.transferBytes += sizes[0]; row.encodedBytes += sizes[1]; row.decodedBytes += sizes[2]; row.requests++;
      chunks.set(name, row);
    } catch { /* Ignore unrecognized resources. */ }
  }
  return [...chunks.values()].sort((a, b) => b.transferBytes - a.transferBytes || a.name.localeCompare(b.name)).slice(0, 100);
}

export async function captureInitial(page, includeLocalChunks = false) {
  const { chunkTimings, ...metrics } = await page.evaluate(includeChunks => {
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
      chunkTimings: includeChunks ? js.map(entry => ({ name: entry.name, transferSize: entry.transferSize, encodedBodySize: entry.encodedBodySize, decodedBodySize: entry.decodedBodySize })) : [],
      fontTransferBytes: fonts.reduce((sum, entry) => sum + entry.transferSize, 0),
      fontResourceCount: fonts.length,
      observedUntilMs: performance.now(),
    };
  }, includeLocalChunks);
  return includeLocalChunks ? { ...metrics, jsChunks: summarizeLocalChunks(chunkTimings) } : metrics;
}

export async function exercise(page, route, metrics) {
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
    result.stage = "routing";
    await context.route("**/*", requestRoute => {
      const request = requestRoute.request();
      if (permittedRequest(request.url(), request.method())) return requestRoute.continue();
      blockedRequests++;
      return requestRoute.abort();
    });
    result.stage = "browser-init";
    await context.addInitScript(installObservers);
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on("worker", () => { workers++; });
    result.stage = "cdp-profile";
    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false, latency: profile.latency,
      downloadThroughput: profile.downKbps * 1000 / 8,
      uploadThroughput: profile.upKbps * 1000 / 8,
    });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.cpu });
    result.stage = "navigation";
    const response = await page.goto(ORIGIN + route, { waitUntil: "load", timeout: 45000 });
    result.http = response?.status() ?? null;
    const finalUrl = new URL(page.url());
    result.expectedRoute = finalUrl.origin === ORIGIN && finalUrl.pathname === route && !finalUrl.search;
    if (result.http !== 200 || !result.expectedRoute) throw new Error("Unexpected page response or final route.");
    result.stage = "heading-visible";
    await page.getByRole("heading", { level: 1 }).first().waitFor({ state: "visible" });
    await delay(1500);
    result.stage = "initial-metrics";
    result.metrics = await captureInitial(page, true);
    result.metrics.workerCountBefore = workers;
    result.stage = "interaction";
    await exercise(page, route, result.metrics);
    result.metrics.workerCountAfter = workers;
    result.status = "PASS";
    result.stage = "complete";
  } catch (error) {
    result.errorKind = failureKind(error);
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
    samples: [], startup: {},
  };
  if (!report.commit) {
    try { report.commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(); } catch { /* optional metadata */ }
  }
  let server, browser;
  try {
    server = await startServer(report.startup);
    report.stage = "route-preflight";
    report.preflight = [];
    for (const route of ROUTES) {
      const probe = await probeLocalPage(route);
      report.preflight.push({ route, ...probe });
      console.log("[perf:lab] Preflight", route, JSON.stringify(probe));
      if (!probe.ready) throw new Error("Local route preflight failed.");
    }
    report.stage = "browser-launch";
    browser = await chromium.launch();
    report.browserVersion = browser.version();
    report.stage = "sampling";
    for (const profile of PROFILES) {
      for (const route of ROUTES) {
        for (let index = 1; index <= SAMPLES; index++) {
          const result = await sample(browser, profile, route, index);
          report.samples.push(result);
          console.log(profile.name, route, index, result.status, result.stage, result.errorKind ?? "", result.http ?? "");
        }
      }
    }
  } catch (error) {
    report.errorKind = failureKind(error);
    console.error("[perf:lab] Setup or sampling failed", JSON.stringify({ stage: report.stage ?? report.startup.stage, errorKind: report.errorKind, startup: report.startup }));
    report.note = "Lab setup or sampling failed; inspect stage and safe diagnostics.";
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
