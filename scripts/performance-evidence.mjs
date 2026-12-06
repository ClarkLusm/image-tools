// Pure helpers: no browser, production network, or filesystem access.
import { validImageProxyQuery, validReleaseHealth } from "./public-probe-contract.mjs";
export const PROD_ORIGIN = "https://optimges.com";
const SHA = /^[0-9a-f]{40}$/;
const ROUTES = ["/", "/compress-image", "/resize-image", "/crop-image", "/upscale-image"];
const PROFILES = ["desktop", "mobile-emulated"];
const PUBLIC_ASSETS = new Set(["/logo.webp", "/no-image.svg", "/favicon.ico",
  ...["background.png","cn.svg","de.svg","demo-portrait.jpg","en.svg","es.svg","fr.svg","hero-raster-to-svg.webp","jp.svg","ko.svg","raster-vs-vector-zoom.webp","svg-use-cases.webp","transparent-bg.jpg","uk.svg","vi.svg"].map(name => "/images/" + name)]);
export function productionOptions(env) {
  if (env.OPTIMGES_PRODUCTION_PERF !== "yes" || !SHA.test(env.OPTIMGES_EXPECTED_SHA ?? "")) {
    throw new Error("Explicit production performance opt-in and full deployed SHA required.");
  }
  return { origin: PROD_ORIGIN, sha: env.OPTIMGES_EXPECTED_SHA };
}

// Intercept at Chromium's request stage, including each redirect request.
// Never proxy subresources through Node fetch: preserve native timing.
export function requestDecision(value, method, headers = {}, origin = PROD_ORIGIN) {
  if (method !== "GET" && method !== "HEAD") return "mutation";
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.origin !== origin || url.username || url.password || url.hash) return "external";
    const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
    if (method === "GET" && (url.searchParams.has("_rsc") || lower["next-router-prefetch"] === "1" || lower.purpose === "prefetch")) return "prefetch";
    // Match the exact Next metadata favicon cache-buster confirmed in #37's
    // Firefox trace. This is an asset exception, not a general query allowlist.
    if (url.pathname === "/favicon.ico" && /^\?favicon\.[0-9a-f]{8,64}\.ico$/.test(url.search)) return "allow";
    if (ROUTES.includes(url.pathname) && !url.search) return "allow";
    if (url.pathname.startsWith("/_next/static/") && !url.pathname.includes("..")) return "allow";
    if (url.pathname === "/_next/image") {
      return validImageProxyQuery(url.searchParams, PUBLIC_ASSETS) ? "allow" : "unexpected";
    }
    if (!url.search && PUBLIC_ASSETS.has(url.pathname)) return "allow";
    return "unexpected";
  } catch { return "unexpected"; }
}
export function validateHealth(status, headers, body, sha) {
  return validReleaseHealth(status, headers, body, sha);
}

const BUDGETS = {
  lcpMs: { relative: .20, absolute: 250 }, cls: { relative: 0, absolute: .05 },
  ttfbMs: { relative: .20, absolute: 100 }, fcpMs: { relative: .20, absolute: 200 },
  observedBlockingMs: { relative: .25, absolute: 25 },
  jsTransferBytes: { relative: .10, absolute: 20 * 1024 },
  fontTransferBytes: { relative: .10, absolute: 10 * 1024 },
  documentTransferBytes: { relative: .15, absolute: 10 * 1024 },
  searchMs: { relative: .25, absolute: 20 }, uploadReadyMs: { relative: .25, absolute: 25 },
  resizeMs: { relative: .25, absolute: 100 }, liveBlobUrlsAfterReset: { relative: 0, absolute: 1 },
};
function expectedMetric(key, route) {
  if (key === "searchMs") return route === "/";
  if (["uploadReadyMs", "resizeMs", "liveBlobUrlsAfterReset"].includes(key)) return route === "/resize-image";
  return true;
}
function median(values) {
  const ordered = [...values].sort((a, b) => a - b);
  const mid = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[mid] : (ordered[mid - 1] + ordered[mid]) / 2;
}
function keySorted(value) {
  if (Array.isArray(value)) return value.map(keySorted);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map(key => [key, keySorted(value[key])]));
  return value;
}
function same(a, b) { return JSON.stringify(keySorted(a)) === JSON.stringify(keySorted(b)); }
function group(report, profile, route) {
  return report.samples.filter(row => row.profile === profile && row.route === route);
}
function validMatrix(report) {
  if (!report || report.schemaVersion !== 1 || report.origin !== "http://localhost:3100" ||
      !SHA.test(report.commit ?? "") || report.samplesPerRouteProfile !== 3 ||
      !Array.isArray(report.samples) || report.samples.length !== 30 ||
      !Array.isArray(report.profiles) || report.profiles.length !== 2 ||
      !PROFILES.every(name => report.profiles.some(p => p.name === name)) ||
      typeof report.browserVersion !== "string" || !report.browserVersion || typeof report.node !== "string" ||
      !report.node || typeof report.platform !== "string" || !report.platform ||
      report.cache !== "fresh context, disabled HTTP cache" || report.settleMs !== 1500) return false;
  return PROFILES.every(profile => ROUTES.every(route => {
    const rows = group(report, profile, route);
    return rows.length === 3 && rows.every(r => r.status === "PASS" && r.http === 200 && r.expectedRoute === true && r.metrics && typeof r.metrics === "object") &&
      [1,2,3].every(index => rows.filter(r => r.sample === index).length === 1);
  }));
}
export function compareLab(before, after) {
  if (!validMatrix(before) || !validMatrix(after)) return { status: "BLOCKED", reason: "incomplete-or-incompatible-local-sample-matrix", groups: [] };
  for (const key of ["profiles", "browserVersion", "node", "platform", "cache", "settleMs", "samplesPerRouteProfile"]) {
    if (!same(before[key], after[key])) return { status: "BLOCKED", reason: "methodology-mismatch-" + key, groups: [] };
  }
  const groups = [];
  for (const profile of PROFILES) for (const route of ROUTES) {
    const metrics = {};
    for (const [key, budget] of Object.entries(BUDGETS)) {
      if (!expectedMetric(key, route)) continue;
      const values = report => group(report, profile, route).map(row => row.metrics[key]);
      const a = values(before), b = values(after);
      if (![...a, ...b].every(x => typeof x === "number" && Number.isFinite(x) && x >= 0)) {
        metrics[key] = { status: "MISSING", beforeSamples: a.filter(Number.isFinite).length, afterSamples: b.filter(Number.isFinite).length };
        continue;
      }
      const previous = median(a), current = median(b), delta = current - previous;
      // Both absolute and relative noise margins must be exceeded. With a
      // zero baseline use the absolute margin, never divide by zero.
      const threshold = Math.max(budget.absolute, previous * budget.relative);
      metrics[key] = { before: previous, after: current, delta, deltaPercent: previous ? 100 * delta / previous : null,
        threshold, status: delta >= threshold && delta > 0 ? "REVIEW" : "WITHIN_BUDGET" };
    }
    groups.push({ profile, route, metrics });
  }
  const metrics = groups.flatMap(g => Object.values(g.metrics));
  const status = metrics.some(m => m.status === "MISSING") ? "BLOCKED" : metrics.some(m => m.status === "REVIEW") ? "REVIEW" : "WITHIN_BUDGET";
  return { status, beforeCommit: before.commit, afterCommit: after.commit, groups,
    scope: "localhost lab regression screening; runner hardware and load not attested; not field CWV or causal proof" };
}


// Verify the four reports are the intended, distinct ABBA captures, not
// accidentally repeated files or comparisons against a different revision.
export function comparePairedLab(reports, baseline, candidate) {
  const blocked = reason => ({ status: "BLOCKED", reason, comparisons: {} });
  if (!SHA.test(baseline ?? "") || !SHA.test(candidate ?? "") || baseline === candidate) return blocked("invalid-paired-revisions");
  const { before1, after1, after2, before2 } = reports ?? {};
  const ordered = [before1, after1, after2, before2];
  const expected = [baseline, candidate, candidate, baseline];
  if (ordered.some((report, index) => report?.commit !== expected[index])) return blocked("paired-revision-mismatch");
  const dates = ordered.map(report => Date.parse(report.date));
  if (dates.some((date, i) => !Number.isFinite(date) || (i > 0 && date <= dates[i - 1]))) return blocked("paired-capture-order");
  const comparisons = {
    before1After1: compareLab(before1, after1),
    before2After2: compareLab(before2, after2),
    baselineRepeat: compareLab(before1, before2),
    candidateRepeat: compareLab(after1, after2),
  };
  const statuses = Object.values(comparisons).map(comparison => comparison.status);
  return { status: statuses.includes("BLOCKED") ? "BLOCKED" : statuses.includes("REVIEW") ? "REVIEW" : "WITHIN_BUDGET",
    baseline, candidate, comparisons, scope: "ABBA capture identity and local regression screening; timestamps do not attest same runner or field performance" };
}


// Only evaluate requests accepted by the existing read-only guard. Expected
// prefetch/third-party aborts are not resource failures. Never record raw URLs.
export function resourceFailureKind(decision, status) {
  if (decision !== "allow") return null;
  if (status === null) return "transport";
  if (status >= 400 && status <= 599) return "http";
  if (status >= 300 && status < 400 && status !== 304) return "redirect";
  return null;
}
