// Opt-in, non-production API contract smoke. No mocked HTTP, no automatic CI execution.
import { chromium } from "@playwright/test";
import { pathToFileURL } from "node:url";

const MAX_JOBS = 14;
const MAX_ARTIFACT = 16 * 1024 * 1024;
const TERMINAL = new Set(["completed", "failed", "cancelled"]);

export function approvedBase(env) {
  if (env.OPTIMGES_QA_ENV !== "non-production" || env.OPTIMGES_QA_ALLOW_JOBS !== "yes") {
    throw new Error("Explicit non-production approval and job opt-in required.");
  }
  let url;
  try { url = new URL(env.OPTIMGES_QA_API_URL ?? ""); }
  catch { throw new Error("An approved test API URL is required."); }
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(host);
  if ((!loopback && url.protocol !== "https:") || !["http:", "https:"].includes(url.protocol)
    || host === "optimges.com" || host.endsWith(".optimges.com")
    || url.username || url.password || url.search || url.hash || !url.pathname.endsWith("/v1")) {
    throw new Error("Refused unsafe API URL; use approved test HTTPS or local /v1 (no production domain or credentials).");
  }
  return url;
}

export function artifactUrl(base, value, jobId, token) {
  if (typeof value !== "string" || !value) throw new Error("Missing artifact URL.");
  const url = /^https?:\/\//i.test(value) ? new URL(value)
    : new URL(value.startsWith("/v1/") ? value : base.pathname + "/" + value.replace(/^\//, ""), base.origin);
  if (url.origin !== base.origin || url.username || url.password || url.hash) {
    throw new Error("Artifact outside approved origin; manual review required.");
  }
  const match = url.pathname.match(/\/image-tools\/jobs\/([^/]+)/);
  if (match && decodeURIComponent(match[1]) !== jobId) throw new Error("Artifact belongs to a different job.");
  if (match && token && !url.searchParams.has("token")) url.searchParams.set("token", token);
  return url;
}

export function compressionItems(job) {
  const items = job.output?.items;
  if (Array.isArray(items) && items.length) {
    return items.map((item, i) => ({
      index: item.index ?? i, failed: item.status === "failed", url: item.compressedUrl,
    })).sort((a, b) => a.index - b.index);
  }
  return (job.output?.temporaryArtifacts ?? []).map((item, index) => ({ index, failed: false, url: item.downloadUrl }));
}

class QaFailure extends Error {}
class QaBlocked extends Error {}
function check(condition, message) { if (!condition) throw new QaFailure(message); }

// Stop creating jobs after ambiguous submission or loss of terminal status.
// A local timeout is not remote cancellation. Never automatically retry POST.
export function createJobLedger(limit = MAX_JOBS) {
  let attempted = 0, accepted = 0, terminal = 0, uncertain = false;
  return {
    begin() {
      if (uncertain) throw new QaBlocked("Previous submission or job status is uncertain; inspect service before another POST.");
      if (attempted >= limit) throw new QaBlocked("QA job budget exhausted.");
      attempted++;
      uncertain = true;
    },
    rejected() { uncertain = false; },
    accepted() { accepted++; },
    terminal() { terminal++; uncertain = false; },
    snapshot() { return { attempted, accepted, terminalObserved: terminal, uncertain }; },
  };
}

export function sseData(frame) {
  return frame.split(/\r?\n/).filter(line => line.startsWith("data:"))
    .map(line => line.slice(5).replace(/^ /, "")).join("\n");
}

export function validateTerminalAgreement(sse, polled) {
  check(TERMINAL.has(polled.status), "Polling did not observe terminal status.");
  if (sse) check(sse.id === polled.id && sse.status === polled.status,
    "SSE and authenticated polling disagree on terminal status.");
}

export function reportOutcome(results, ledger) {
  if (ledger.uncertain || results.some(result => result.status === "FAIL")) return "FAIL";
  if (results.some(result => result.status !== "PASS")) return "BLOCKED";
  return "PASS";
}

export function rasterSignature(bytes, mime) {
  if (mime === "image/png") return bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if (mime === "image/jpeg") return bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (mime === "image/webp") return bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  if (mime === "image/gif") return ["GIF87a", "GIF89a"].includes(bytes.toString("ascii", 0, 6));
  if (mime === "image/avif") return bytes.length >= 16 && bytes.toString("ascii", 4, 8) === "ftyp" &&
    (["avif", "avis"].includes(bytes.toString("ascii", 8, 12)) ||
     (bytes.readUInt32BE(0) >= 16 && bytes.readUInt32BE(0) <= Math.min(bytes.length, 4096) &&
      /avif|avis/.test(bytes.toString("ascii", 16, bytes.readUInt32BE(0)))));
  return false;
}

export function approvedBrowserOrigin(value = "http://localhost:3100") {
  let url;
  try { url = new URL(value); } catch { throw new QaFailure("Invalid local browser origin."); }
  check(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) &&
    url.pathname === "/" && !url.username && !url.password && !url.search && !url.hash,
    "Browser CORS origin must be loopback HTTP.");
  return url.origin;
}

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const signal = (ms) => AbortSignal.timeout(ms);

// All requests stay on the explicitly approved origin; redirects are never followed.
async function request(url, options = {}, ms = 15000) {
  try {
    return await fetch(url, { ...options, redirect: "error", signal: signal(ms) });
  } catch { throw new Error("HTTP request failed, timed out, or redirected (details withheld)."); }
}

async function json(response) {
  try { return JSON.parse((await boundedBytes(response, 1024 * 1024)).toString("utf8")); }
  catch { throw new QaFailure("Invalid, incomplete or oversized JSON response."); }
}

export function validateJob(job, id) {
  check(job && job.id === id, "Unexpected job identity.");
  check(["queued", "running", ...TERMINAL].includes(job.status), "Unknown job status.");
  check(Number.isFinite(job.progress) && job.progress >= 0 && job.progress <= 100, "Invalid progress.");
  return job;
}

export async function readSse(url, id, evidence) {
  // Bounded stream; fast jobs may only expose a terminal event. Never log payloads.
  try {
    const response = await request(url, { headers: { accept: "text/event-stream" } }, 12000);
    evidence.sseHttp = response.status;
    if (!response.ok || !response.body || !response.headers.get("content-type")?.includes("text/event-stream")) {
      await response.body?.cancel();
      evidence.sseFallback = true;
      return null;
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    try {
      while (true) {
        const next = await reader.read();
        if (next.done) break;
        buffer += decoder.decode(next.value, { stream: true });
        if (buffer.length > 256000) throw new Error("SSE frame exceeded limit.");
        let boundary;
        while ((boundary = buffer.match(/\r?\n\r?\n/))) {
          const frame = buffer.slice(0, boundary.index);
          buffer = buffer.slice(boundary.index + boundary[0].length);
          const data = sseData(frame);
          if (!data) continue;
          const job = validateJob(JSON.parse(data), id);
          evidence.sseEvents++;
          if (TERMINAL.has(job.status)) return job;
        }
      }
    } finally { await reader.cancel().catch(() => {}); }
  } catch { /* Stream unavailable or invalid; authenticated polling still verifies status. */ }
  evidence.sseFallback = true;
  return null;
}

export async function boundedBytes(response, limit = MAX_ARTIFACT) {
  check(response.body, "Missing artifact body.");
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      check(size <= limit, "Response exceeds QA size limit.");
      chunks.push(Buffer.from(next.value));
    }
  } finally { await reader.cancel().catch(() => {}); }
  check(size > 0, "Empty artifact.");
  return Buffer.concat(chunks);
}

async function fixture(page, width, height, noisy = false) {
  const base64 = await page.evaluate(({ width, height, noisy }) => {
    const canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext("2d");
    const pixels = ctx.createImageData(width, height);
    let seed = 0x12345678;
    for (let i = 0; i < pixels.data.length; i += 4) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      pixels.data[i] = noisy ? seed >>> 24 : 0;
      pixels.data[i + 1] = noisy ? seed >>> 16 & 255 : 99;
      pixels.data[i + 2] = noisy ? seed >>> 8 & 255 : 134;
      pixels.data[i + 3] = 255;
    }
    ctx.putImageData(pixels, 0, 0);
    return canvas.toDataURL("image/png").split(",")[1];
  }, { width, height, noisy });
  return Buffer.from(base64, "base64");
}

async function run(base, browserOrigin) {
  check(base.origin !== browserOrigin, "CORS test requires distinct frontend and API origins.");
  const browser = await chromium.launch();
  const page = await browser.newPage({ serviceWorkers: "block" });
  // Blank page is used only to generate and decode synthetic raster bytes.
  await page.route("**/*", route => route.abort());
  const ledger = createJobLedger();
  let ownedArtifact;
  const results = [];
  const headers = { "x-locale": "en" };
  const endpoint = path => new URL(base.pathname + "/image-tools/" + path, base.origin);

  async function submit(path, fields, files, evidence, { allowRejection = false } = {}) {
    ledger.begin();
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) form.append(key, String(value));
    for (const { field, bytes, name } of files) form.append(field, new Blob([bytes], { type: "image/png" }), name);
    const response = await request(endpoint(path), { method: "POST", headers, body: form });
    evidence.submitHttp = response.status;
    if (!response.ok) {
      await response.body?.cancel();
      if ([400, 401, 403, 404, 413, 415, 422].includes(response.status)) ledger.rejected();
      if (allowRejection && [400, 413, 415, 422].includes(response.status)) return null;
      throw new QaFailure("Job submission did not succeed.");
    }
    const data = await json(response);
    check(typeof data.id === "string" && data.id.length > 0, "Missing job identity.");
    check(typeof data.accessToken === "string" && data.accessToken.length > 0, "Missing job access token.");
    ledger.accepted();
    return { id: data.id, token: data.accessToken };
  }

  async function wait(job, evidence) {
    const { id, token } = job;
    const statusUrl = endpoint("jobs/" + encodeURIComponent(id));
    const stream = endpoint("jobs/" + encodeURIComponent(id) + "/stream");
    stream.searchParams.set("token", token);
    evidence.sseEvents = 0;
    evidence.polls = 0;
    const started = Date.now();
    const sseTerminal = await readSse(stream, id, evidence);
    evidence.sseTerminal = sseTerminal?.status ?? null;
    let state;
    // Independently verify authenticated status even if SSE reported completion.
    do {
      const remaining = 120000 - (Date.now() - started);
      check(remaining > 0, "Job did not reach terminal status within QA deadline.");
      const response = await request(statusUrl, { headers: { ...headers, "x-job-token": token }, cache: "no-store" }, Math.min(remaining, 15000));
      evidence.statusHttp = response.status;
      check(response.ok, "Job status request failed.");
      state = validateJob(await json(response), id);
      evidence.polls++;
      if (TERMINAL.has(state.status)) break;
      await sleep(1500);
    } while (Date.now() - started < 120000);
    evidence.terminal = state?.status;
    evidence.progress = state?.progress;
    check(state && TERMINAL.has(state.status), "Job did not reach terminal status within QA deadline.");
    ledger.terminal();
    validateTerminalAgreement(sseTerminal, state);
    return state;
  }

  async function artifact(job, path, evidence, svg = false) {
    const url = artifactUrl(base, path, job.id, job.token);
    const response = await request(url, { headers }, 30000);
    check(response.ok, "Artifact request failed.");
    const mime = (response.headers.get("content-type") ?? "").split(";")[0].toLowerCase();
    const bytes = await boundedBytes(response);
    const item = { http: response.status, mime: ["image/png", "image/jpeg", "image/webp", "image/svg+xml", "image/avif", "image/gif"].includes(mime) ? mime : "other", bytes: bytes.length };
    (evidence.artifacts ??= []).push(item);
    if (svg) {
      check(mime === "image/svg+xml" && /<svg(?:\s|>)/i.test(bytes.toString("utf8")), "Invalid SVG MIME or markup.");
    } else {
      check(["image/png", "image/jpeg", "image/webp", "image/avif", "image/gif"].includes(mime), "Unexpected raster MIME.");
      check(rasterSignature(bytes, mime), "Raster bytes do not match reported MIME.");
      const dimensions = await page.evaluate(async ({ data, type }) => {
        const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))], { type }));
        const size = [bitmap.width, bitmap.height]; bitmap.close(); return size;
      }, { data: bytes.toString("base64"), type: mime });
      item.dimensions = dimensions;
    }
    if (!ownedArtifact && /\/image-tools\/jobs\//.test(url.pathname)) ownedArtifact = { url, job };
    return item;
  }

  async function caseRun(name, action) {
    const evidence = {};
    const start = Date.now();
    try {
      await action(evidence);
      const status = evidence.observation?.startsWith("whole-") ? "FAIL" : evidence.terminal === "completed" && !evidence.sseTerminal ? "BLOCKED" : "PASS";
      results.push({ name, status, elapsedMs: Date.now() - start, ...evidence });
    } catch (error) {
      results.push({ name, status: error instanceof QaBlocked ? "BLOCKED" : "FAIL", elapsedMs: Date.now() - start, ...evidence,
        reason: error instanceof QaFailure || error instanceof QaBlocked ? error.message : "Unexpected test failure; raw exception withheld." });
    }
  }

  const file = (bytes, name = "synthetic.png", field = "files") => ({ bytes, name, field });
  const complete = state => check(state.status === "completed", "Expected completed job.");
  async function compress(files, fields, e) {
    const job = await submit("infrastructure/deep-compression", fields, files, e);
    const state = await wait(job, e); complete(state);
    const items = compressionItems(state);
    check(items.length === files.length && items.every((item, i) => item.index === i && !item.failed), "Unexpected batch result mapping.");
    for (const item of items) await artifact(job, item.url, e);
    return job;
  }

  try {
    const small = await fixture(page, 64, 64);
    const noise = await fixture(page, 512, 512, true);
    let ownedJob;
    await caseRun("compress batch with duplicate names", async e => {
      ownedJob = await compress([file(small), file(noise)], { quality: 82 }, e);
      check(e.artifacts[0].dimensions.join("x") === "64x64" && e.artifacts[1].dimensions.join("x") === "512x512", "Unexpected compression dimensions.");
    });
    // Run authorization and browser checks while the newly created job/artifact
    // is still fresh; a 404 on an expired job is not authentication evidence.
    async function confirmOwnedJob() {
      if (!ownedJob) throw new QaBlocked("No owned job from batch case.");
      const response = await request(endpoint("jobs/" + encodeURIComponent(ownedJob.id)), {
        headers: { ...headers, "x-job-token": ownedJob.token }, cache: "no-store",
      }, 5000);
      if (!response.ok) {
        await response.body?.cancel();
        throw new QaBlocked("Authenticated positive control no longer available.");
      }
      const state = validateJob(await json(response), ownedJob.id);
      if (state.status !== "completed") throw new QaBlocked("Owned job not completed.");
    }
    await caseRun("own job status rejects missing token", async e => {
      await confirmOwnedJob();
      const response = await request(endpoint("jobs/" + encodeURIComponent(ownedJob.id)), { headers, cache: "no-store" });
      e.statusHttp = response.status;
      await response.body?.cancel();
      check([401, 403, 404].includes(response.status), "Unauthenticated job status was not rejected.");
    });
    await caseRun("own job rejects incorrect status token", async e => {
      await confirmOwnedJob();
      const invalid = ownedJob.token + "-invalid-smoke";
      const response = await request(endpoint("jobs/" + encodeURIComponent(ownedJob.id)), { headers: { ...headers, "x-job-token": invalid } });
      e.statusHttp = response.status;
      await response.body?.cancel();
      check([401, 403, 404].includes(response.status), "Incorrect job token was not rejected.");
    });
    await caseRun("own job stream rejects missing and incorrect token", async e => {
      await confirmOwnedJob();
      const url = endpoint("jobs/" + encodeURIComponent(ownedJob.id) + "/stream");
      const positive = new URL(url);
      positive.searchParams.set("token", ownedJob.token);
      const control = await request(positive, { headers: { ...headers, accept: "text/event-stream" } }, 5000);
      const usable = control.ok && control.headers.get("content-type")?.includes("text/event-stream");
      await control.body?.cancel();
      if (!usable) throw new QaBlocked("Authenticated stream positive control unavailable.");
      e.http = [];
      for (const token of [null, ownedJob.token + "-invalid-smoke"]) {
        if (token) url.searchParams.set("token", token);
        const response = await request(url, { headers: { ...headers, accept: "text/event-stream" } }, 5000);
        e.http.push(response.status);
        await response.body?.cancel();
        check([401, 403, 404].includes(response.status), "Unauthenticated job stream was not rejected.");
      }
    });
    await caseRun("owned artifact rejects missing and incorrect token", async e => {
      if (!ownedArtifact) throw new QaBlocked("No job-scoped artifact available for authorization check.");
      const url = new URL(ownedArtifact.url);
      // Do not strip an unrelated signed URL or probe another user's job.
      if ([...url.searchParams.keys()].some(key => key !== "token")) throw new QaBlocked("Artifact uses additional signature parameters; manual review required.");
      const control = await request(url, { headers, cache: "no-store" }, 5000);
      const usable = control.ok && control.headers.get("content-type")?.startsWith("image/");
      await control.body?.cancel();
      if (!usable) throw new QaBlocked("Authenticated artifact positive control unavailable.");
      url.searchParams.delete("token");
      e.http = [];
      for (const token of [null, ownedArtifact.job.token + "-invalid-smoke"]) {
        if (token) url.searchParams.set("token", token);
        const response = await request(url, { headers }, 5000);
        e.http.push(response.status);
        await response.body?.cancel();
        check([401, 403, 404].includes(response.status), "Unauthenticated owned artifact was not rejected.");
      }
    });
    await caseRun("browser CORS authenticated status EN VI DE", async e => {
      await confirmOwnedJob();
      const context = await browser.newContext({ serviceWorkers: "block" });
      try {
        const statusUrl = endpoint("jobs/" + encodeURIComponent(ownedJob.id)).href;
        const documentUrl = browserOrigin + "/__optimges_qa_cors";
        await context.route("**/*", async route => {
          const req = route.request();
          if (req.url() === documentUrl && req.isNavigationRequest() && req.method() === "GET") {
            await route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>QA</title>" });
          } else if (req.url() === statusUrl && ["GET", "OPTIONS"].includes(req.method())) {
            // Native browser fetch below enforces CORS and refuses redirects.
            await route.continue();
          } else await route.abort();
        });
        const corsPage = await context.newPage();
        await corsPage.goto(documentUrl, { timeout: 10000 });
        e.locales = [];
        for (const locale of ["en", "vi", "de"]) {
          const result = await corsPage.evaluate(async ({ url, token, id, locale }) => {
            try {
              const response = await fetch(url, { headers: { "x-locale": locale, "x-job-token": token },
                cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000) });
              const data = await response.json();
              return { http: response.status, correctJob: data?.id === id, terminal: data?.status === "completed" };
            } catch { return { http: null, correctJob: false, terminal: false }; }
          }, { url: statusUrl, token: ownedJob.token, id: ownedJob.id, locale });
          e.locales.push({ locale, http: result.http });
          check(result.http === 200 && result.correctJob && result.terminal, "Browser CORS authenticated status failed.");
        }
      } finally { await context.close(); }
    });
    await caseRun("recompress at quality 68", async e => {
      await compress([file(noise)], { quality: 68 }, e);
      check(e.artifacts[0].dimensions.join("x") === "512x512", "Unexpected recompress dimensions.");
    });
    await caseRun("target compression 100 KB (below and above input)", async e => {
      await compress([file(small, "small.png"), file(noise, "noise.png")], { targetSizeKb: 100 }, e);
      e.targetReached = e.artifacts.map(item => item.bytes <= 100 * 1024);
      check(e.artifacts[0].dimensions.join("x") === "64x64" && e.artifacts[1].dimensions.join("x") === "512x512", "Unexpected target compression dimensions.");
    });
    await caseRun("SVG conversion", async e => {
      const job = await submit("infrastructure/format-conversion", { targetFormat: "svg" }, [file(small, "shape.png", "file")], e);
      const state = await wait(job, e); complete(state);
      await artifact(job, state.output?.convertedUrl ?? state.output?.resultUrl ?? state.output?.temporaryArtifacts?.[0]?.downloadUrl, e, true);
    });
    for (const scale of [2, 4, 8]) {
      for (const faceEnhance of [false, true]) {
        await caseRun("upscale " + scale + "x " + (faceEnhance ? "face enhance" : "standard"), async e => {
          const job = await submit("ai/super-resolution", { scale, faceEnhance }, [file(small, "shape.png", "file")], e);
          const state = await wait(job, e); complete(state);
          const item = await artifact(job, state.output?.enhancedUrl ?? state.output?.temporaryArtifacts?.[0]?.downloadUrl, e);
          check(item.dimensions.every(value => value === 64 * scale), "Unexpected upscale dimensions.");
        });
      }
    }
    await caseRun("corrupt image rejection or terminal failure", async e => {
      const job = await submit("infrastructure/format-conversion", { targetFormat: "svg" }, [file(Buffer.from("not a PNG"), "invalid.png", "file")], e, { allowRejection: true });
      if (job) {
        const state = await wait(job, e);
        check(state.status === "failed", "Corrupt image did not fail.");
      }
    });
    await caseRun("mixed compression valid plus corrupt", async e => {
      const job = await submit("infrastructure/deep-compression", { quality: 82 }, [file(small, "valid.png"), file(Buffer.from("not a PNG"), "invalid.png")], e, { allowRejection: true });
      if (!job) { e.observation = "whole-request-rejected"; return; }
      const state = await wait(job, e);
      if (state.status === "failed") { e.observation = "whole-job-failed"; return; }
      complete(state);
      const items = compressionItems(state);
      check(items.length === 2 && items[0].index === 0 && !items[0].failed && items[1].index === 1 && items[1].failed, "Unexpected mixed batch result.");
      await artifact(job, items[0].url, e);
      e.observation = "partial-success";
    });
    await caseRun("valid retry after corrupt input", e => compress([file(small)], { quality: 82 }, e));

  } finally { await browser.close(); }
  const state = ledger.snapshot();
  const report = { environment: "owner-approved non-production", time: new Date().toISOString(),
    status: reportOutcome(results, state), submitted: state.attempted, ledger: state, results };
  console.log(JSON.stringify(report, null, 2));
  if (report.status !== "PASS") process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { await run(approvedBase(process.env), approvedBrowserOrigin(process.env.OPTIMGES_QA_BROWSER_ORIGIN)); }
  catch { console.error("Live QA did not complete: verify opt-in, approved URL, browser installation and connectivity. No raw error data emitted."); process.exitCode = 1; }
}
