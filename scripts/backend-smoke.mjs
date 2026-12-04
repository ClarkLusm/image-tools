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

function check(condition, message) { if (!condition) throw new Error(message); }
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const signal = (ms) => AbortSignal.timeout(ms);

// All requests stay on the explicitly approved origin; redirects are never followed.
async function request(url, options = {}, ms = 15000) {
  try {
    return await fetch(url, { ...options, redirect: "error", signal: signal(ms) });
  } catch { throw new Error("HTTP request failed, timed out, or redirected (details withheld)."); }
}

async function json(response) {
  try { return await response.json(); } catch { throw new Error("Invalid or incomplete JSON response."); }
}

function validateJob(job, id) {
  check(job && job.id === id, "Unexpected job identity.");
  check(["queued", "running", ...TERMINAL].includes(job.status), "Unknown job status.");
  check(Number.isFinite(job.progress) && job.progress >= 0 && job.progress <= 100, "Invalid progress.");
  return job;
}

async function readSse(url, id, evidence) {
  // Bounded stream; fast jobs may only expose a terminal event. Never log payloads.
  try {
    const response = await request(url, { headers: { accept: "text/event-stream" } }, 12000);
    evidence.sseHttp = response.status;
    if (!response.ok || !response.body || !response.headers.get("content-type")?.includes("text/event-stream")) {
      await response.body?.cancel();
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
          const data = frame.split(/\r?\n/).filter(line => line.startsWith("data:")).map(line => line.slice(5).trimStart()).join("\n");
          if (!data) continue;
          const job = validateJob(JSON.parse(data), id);
          evidence.sseEvents++;
          if (TERMINAL.has(job.status)) return job;
        }
      }
    } finally { await reader.cancel().catch(() => {}); }
  } catch { evidence.sseFallback = true; }
  return null;
}

async function boundedBytes(response) {
  check(response.body, "Missing artifact body.");
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      check(size <= MAX_ARTIFACT, "Artifact exceeds QA size limit.");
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

async function run(base) {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  // Blank page is used only to generate and decode synthetic raster bytes.
  await page.route("**/*", route => route.abort());
  let submitted = 0;
  const results = [];
  const headers = { "x-locale": "en" };
  const endpoint = path => new URL(base.pathname + "/image-tools/" + path, base.origin);

  async function submit(path, fields, files, evidence, { allowRejection = false } = {}) {
    check(submitted < MAX_JOBS, "QA job budget exhausted.");
    submitted++;
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) form.append(key, String(value));
    for (const { field, bytes, name } of files) form.append(field, new Blob([bytes], { type: "image/png" }), name);
    const response = await request(endpoint(path), { method: "POST", headers, body: form });
    evidence.submitHttp = response.status;
    if (!response.ok) {
      await response.body?.cancel();
      if (allowRejection && [400, 413, 415, 422].includes(response.status)) return null;
      throw new Error("Job submission did not succeed.");
    }
    const data = await json(response);
    check(typeof data.id === "string" && data.id.length > 0, "Missing job identity.");
    check(typeof data.accessToken === "string" && data.accessToken.length > 0, "Missing job access token.");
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
    let state = await readSse(stream, id, evidence);
    // Independently verify authenticated status even if SSE reported completion.
    do {
      const response = await request(statusUrl, { headers: { ...headers, "x-job-token": token } });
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
    return state;
  }

  async function artifact(job, path, evidence, svg = false) {
    const response = await request(artifactUrl(base, path, job.id, job.token), { headers }, 30000);
    check(response.ok, "Artifact request failed.");
    const mime = (response.headers.get("content-type") ?? "").split(";")[0].toLowerCase();
    const bytes = await boundedBytes(response);
    const item = { http: response.status, mime: ["image/png", "image/jpeg", "image/webp", "image/svg+xml", "image/avif", "image/gif"].includes(mime) ? mime : "other", bytes: bytes.length };
    (evidence.artifacts ??= []).push(item);
    if (svg) {
      check(mime === "image/svg+xml" && /<svg(?:\s|>)/i.test(bytes.toString("utf8")), "Invalid SVG MIME or markup.");
    } else {
      check(["image/png", "image/jpeg", "image/webp", "image/avif", "image/gif"].includes(mime), "Unexpected raster MIME.");
      const dimensions = await page.evaluate(async ({ data, type }) => {
        const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))], { type }));
        const size = [bitmap.width, bitmap.height]; bitmap.close(); return size;
      }, { data: bytes.toString("base64"), type: mime });
      item.dimensions = dimensions;
    }
    return item;
  }

  async function caseRun(name, action) {
    const evidence = {};
    const start = Date.now();
    try { await action(evidence); results.push({ name, status: "PASS", elapsedMs: Date.now() - start, ...evidence }); }
    catch { results.push({ name, status: "FAIL", elapsedMs: Date.now() - start, ...evidence, note: "Check sanitized stage evidence and authorized service logs; raw exceptions withheld." }); }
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
    await caseRun("recompress at quality 68", e => compress([file(noise)], { quality: 68 }, e));
    await caseRun("target compression 100 KB (below and above input)", async e => {
      await compress([file(small, "small.png"), file(noise, "noise.png")], { targetSizeKb: 100 }, e);
      e.targetReached = e.artifacts.map(item => item.bytes <= 100 * 1024);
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
    await caseRun("own job status rejects missing token", async e => {
      check(ownedJob, "No owned job from batch case.");
      const response = await request(endpoint("jobs/" + encodeURIComponent(ownedJob.id)), { headers });
      e.statusHttp = response.status;
      await response.body?.cancel();
      check([401, 403, 404].includes(response.status), "Unauthenticated job status was not rejected.");
    });
  } finally { await browser.close(); }
  const report = { environment: "owner-approved non-production", time: new Date().toISOString(), submitted, results };
  console.log(JSON.stringify(report, null, 2));
  if (results.some(result => result.status !== "PASS" || result.observation?.startsWith("whole-") || (result.sseEvents === 0 && result.terminal === "completed"))) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { await run(approvedBase(process.env)); }
  catch { console.error("Live QA did not complete: verify opt-in, approved URL, browser installation and connectivity. No raw error data emitted."); process.exitCode = 1; }
}
