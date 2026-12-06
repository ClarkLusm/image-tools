// Production-only, explicitly authorized, sequential read-only lab. No upload,
// worker exercise, backend job, analytics request, or automatic CI execution.
import { chromium } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { PROFILES, ROUTES, SAMPLES, installObservers, captureInitial, exercise, summarize, median, failureKind } from "./performance-baseline.mjs";
import { productionOptions, requestDecision, validateHealth, resourceFailureKind } from "./performance-evidence.mjs";

function installExtraObservers() {
  const state = { events: [], supported: PerformanceObserver.supportedEntryTypes.includes("event") };
  window.__optimgesPerfExtra = state;
  if (state.supported) {
    const observer = new PerformanceObserver(list => {
      for (const entry of list.getEntries()) if (entry.interactionId && state.events.length < 200) {
        state.events.push({ id: entry.interactionId, duration: entry.duration });
      }
    });
    observer.observe({ type: "event", buffered: true, durationThreshold: 16 });
  }
}

async function extraMetrics(page) {
  return page.evaluate(() => {
    const state = window.__optimgesPerfExtra;
    const resources = performance.getEntriesByType("resource");
    const js = resources.filter(entry => new URL(entry.name).pathname.endsWith(".js"));
    const max = state.events.length ? Math.max(...state.events.map(e => e.duration)) : null;
    return {
      // Observed interactions only; this is NOT INP or a hydration duration.
      observedEventMaxMs: max,
      observedInteractionCount: state.supported ? new Set(state.events.map(e => e.id)).size : null,
      eventTimingSupported: state.supported,
      jsEncodedBodyBytes: js.reduce((sum, e) => sum + e.encodedBodySize, 0),
      jsDecodedBodyBytes: js.reduce((sum, e) => sum + e.decodedBodySize, 0),
      // Chromium's coarse non-standard snapshot, not peak RAM.
      jsHeapUsedBytes: Number.isFinite(performance.memory?.usedJSHeapSize) ? performance.memory.usedJSHeapSize : null,
    };
  });
}

async function health({ origin, sha }) {
  const response = await fetch(origin + "/api/health", {
    redirect: "error", cache: "no-store", signal: AbortSignal.timeout(10000),
    headers: { "accept-language": "en-US,en;q=0.9" },
  });
  const body = await response.json();
  if (!validateHealth(response.status, response.headers, body, sha)) throw new Error("Release health or SHA mismatch.");
}
async function sample(browser, options, profile, route, index) {
  const context = await browser.newContext({
    viewport: profile.viewport, deviceScaleFactor: profile.deviceScaleFactor,
    isMobile: profile.mobile, hasTouch: profile.mobile, locale: "en-US", serviceWorkers: "block",
  });
  const result = { profile: profile.name, route, sample: index, status: "FAIL", metrics: {},
    blocked: { external: 0, mutation: 0, unexpected: 0, prefetch: 0 }, resourceFailures: { http: 0, redirect: 0, transport: 0 }, runtimeErrors: 0, guardErrors: 0, workers: 0 };
  try {
    await context.addInitScript(installObservers);
    await context.addInitScript(installExtraObservers);
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on("pageerror", () => { result.runtimeErrors++; });
    page.on("worker", () => { result.workers++; });
    function observeResource(request, status) {
      const decision = requestDecision(request.url(), request.method(), request.headers(), options.origin);
      const kind = resourceFailureKind(decision, status);
      if (kind) result.resourceFailures[kind]++;
    }
    page.on("response", response => observeResource(response.request(), response.status()));
    page.on("requestfailed", request => observeResource(request, null));
    const cdp = await context.newCDPSession(page);
    result.stage = "guard-and-profile";
    // Page-target interception includes redirected requests, without replacing
    // native resource downloads or CDP throttling with a Node HTTP client.
    cdp.on("Fetch.requestPaused", async event => {
      const decision = requestDecision(event.request.url, event.request.method, event.request.headers, options.origin);
      try {
        if (decision === "allow") await cdp.send("Fetch.continueRequest", { requestId: event.requestId });
        else {
          result.blocked[decision]++;
          await cdp.send("Fetch.failRequest", { requestId: event.requestId, errorReason: "BlockedByClient" });
        }
      } catch { result.guardErrors++; }
    });
    await cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*", requestStage: "Request" }] });
    await cdp.send("Network.enable");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false, latency: profile.latency,
      downloadThroughput: profile.downKbps * 1000 / 8, uploadThroughput: profile.upKbps * 1000 / 8,
    });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.cpu });
    result.stage = "navigation";
    const response = await page.goto(options.origin + route, { waitUntil: "load", timeout: 45000 });
    result.http = response?.status() ?? null;
    result.expectedRoute = page.url() === options.origin + route && !response?.request().redirectedFrom();
    if (result.http !== 200 || !result.expectedRoute) throw new Error("Unexpected navigation response.");
    await page.getByRole("heading", { level: 1 }).first().waitFor({ state: "visible" });
    await delay(1500);
    result.stage = "initial-metrics";
    result.metrics = await captureInitial(page);
    const initialExtra = await extraMetrics(page);
    result.metrics.jsEncodedBodyBytes = initialExtra.jsEncodedBodyBytes;
    result.metrics.jsDecodedBodyBytes = initialExtra.jsDecodedBodyBytes;
    result.metrics.jsHeapInitialBytes = initialExtra.jsHeapUsedBytes;
    result.stage = "interaction";
    // Only homepage search; no file picker or image processing on live site.
    if (route === "/") await exercise(page, route, result.metrics);
    await delay(300);
    const extra = await extraMetrics(page);
    result.metrics.observedEventMaxMs = extra.observedEventMaxMs;
    result.metrics.observedInteractionCount = extra.observedInteractionCount;
    result.metrics.eventTimingSupported = extra.eventTimingSupported;
    result.metrics.jsHeapAfterBytes = extra.jsHeapUsedBytes;
    if (result.blocked.mutation || result.blocked.unexpected || result.guardErrors || result.runtimeErrors || result.workers ||
        Object.values(result.resourceFailures).some(count => count > 0)) {
      throw new Error("Unexpected network, runtime or worker activity.");
    }
    if (!["ttfbMs", "fcpMs", "lcpMs", "cls"].every(key => Number.isFinite(result.metrics[key]))) throw new Error("Missing core lab measurements.");
    result.status = "PASS";
    result.stage = "complete";
  } catch (error) { result.errorKind = failureKind(error); }
  finally { await context.close(); }
  return result;
}
async function main() {
  const options = productionOptions(process.env);
  const report = {
    schemaVersion: 2, mode: "production-read-only-lab", origin: options.origin, commit: options.sha,
    date: new Date().toISOString(), node: process.version, platform: process.platform,
    profiles: PROFILES, samplesPerRouteProfile: SAMPLES, settleMs: 1500,
    cache: "fresh context, disabled HTTP cache; page-target native request guard; third parties and prefetch blocked",
    fieldData: "unavailable", lighthouse: "not run", samples: [], initialHealth: "NOT_RUN", finalHealth: "NOT_RUN", status: "FAIL",
  };
  let browser;
  try {
    await health(options);
    report.initialHealth = "PASS";
    browser = await chromium.launch();
    report.browserVersion = browser.version();
    // Sequential, stop on first unexpected result to limit production traffic.
    for (const profile of PROFILES) for (const route of ROUTES) for (let index = 1; index <= SAMPLES; index++) {
      const row = await sample(browser, options, profile, route, index);
      report.samples.push(row);
      if (row.status !== "PASS") throw new Error("Sample did not complete.");
      await delay(500);
    }
    await health(options);
    report.finalHealth = "PASS";
    report.status = "PASS";
  } catch (error) {
    report.errorKind = failureKind(error);
    process.exitCode = 1;
  } finally {
    await browser?.close();
    report.summary = summarize(report.samples).map(group => {
      const rows = report.samples.filter(row => row.status === "PASS" && row.profile === group.profile && row.route === group.route);
      for (const key of ["jsEncodedBodyBytes", "jsDecodedBodyBytes", "jsHeapInitialBytes", "jsHeapAfterBytes", "observedEventMaxMs", "observedInteractionCount"]) {
        const values = rows.map(row => row.metrics[key]).filter(Number.isFinite);
        group.metrics[key] = { median: median(values), availableSamples: values.length };
      }
      return group;
    });
    await writeFile("production-performance-report.json", JSON.stringify(report, null, 2) + "\n");
    console.log(JSON.stringify({ status: report.status, samples: report.samples.length, report: "production-performance-report.json" }));
  }
}
main().catch(() => { console.error("Production performance run refused or could not start; verify opt-in, SHA and Chromium."); process.exitCode = 1; });
