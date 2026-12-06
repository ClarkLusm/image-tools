import { describe, expect, it } from "vitest";
import { compareLab, comparePairedLab, productionOptions, requestDecision, validateHealth, resourceFailureKind, PROD_ORIGIN } from "./performance-evidence.mjs";
const sha = "a".repeat(40);
const profiles = [{ name: "desktop", cpu: 1 }, { name: "mobile-emulated", cpu: 4 }];
const routes = ["/", "/compress-image", "/resize-image", "/crop-image", "/upscale-image"];
function report() {
  return { schemaVersion: 1, origin: "http://localhost:3100", commit: sha, profiles, samplesPerRouteProfile: 3,
    browserVersion: "159", node: "v22", platform: "linux", cache: "fresh context, disabled HTTP cache", settleMs: 1500,
    samples: profiles.flatMap(p => routes.flatMap(route => [1,2,3].map(sample => ({
      profile: p.name, route, sample, status: "PASS", http: 200, expectedRoute: true,
      metrics: { lcpMs: 800, cls: 0, ttfbMs: 200, fcpMs: 300, observedBlockingMs: 40,
        jsTransferBytes: 250000, fontTransferBytes: 20000, documentTransferBytes: 10000,
        searchMs: 50, uploadReadyMs: 90, resizeMs: 500, liveBlobUrlsAfterReset: 1 },
    })))) };
}
describe("P3.5 performance evidence", () => {
  it("requires production opt-in and pins the origin", () => {
    expect(() => productionOptions({})).toThrow();
    expect(() => productionOptions({ OPTIMGES_PRODUCTION_PERF: "yes", OPTIMGES_EXPECTED_SHA: "123" })).toThrow();
    expect(productionOptions({ OPTIMGES_PRODUCTION_PERF: "yes", OPTIMGES_EXPECTED_SHA: sha, URL: "https://evil.test" })).toEqual({ origin: PROD_ORIGIN, sha });
  });
  it("blocks unsafe page requests including redirect targets, jobs and arbitrary image proxy URLs", () => {
    expect(requestDecision(PROD_ORIGIN + "/resize-image", "GET")).toBe("allow");
    expect(requestDecision(PROD_ORIGIN + "/_next/static/chunks/a.js", "GET")).toBe("allow");
    expect(requestDecision(PROD_ORIGIN + "/_next/image?url=%2Flogo.webp&w=256&q=75", "GET")).toBe("allow");
    expect(requestDecision(PROD_ORIGIN + "/resize-image?_rsc=a", "GET")).toBe("prefetch");
    expect(requestDecision(PROD_ORIGIN + "/resize-image", "POST")).toBe("mutation");
    expect(requestDecision(PROD_ORIGIN + "/api/jobs", "GET")).toBe("unexpected");
    expect(requestDecision(PROD_ORIGIN + "/_next/image?url=%2Fapi%2Fjobs&w=256&q=75", "GET")).toBe("unexpected");
    expect(requestDecision("https://api.optimges.com/v1", "GET")).toBe("external");
  });
  it("checks release identity, response status and no-store", () => {
    const headers = new Headers({ "content-type": "application/json", "cache-control": "no-store", "x-robots-tag": "noindex" });
    const body = { service: "optimges-web", status: "ok", releaseSha: sha };
    expect(validateHealth(200, headers, body, sha)).toBe(true);
    expect(validateHealth(200, headers, { ...body, token: "secret" }, sha)).toBe(false);
    expect(validateHealth(200, headers, body, "b".repeat(40))).toBe(false);
    expect(validateHealth(503, headers, body, sha)).toBe(false);
  });
  it("recomputes medians from complete raw samples and handles zero baseline", () => {
    const a = report(), b = report();
    b.samples[0].metrics.lcpMs = 99999; // outlier alone must not move median
    for (const row of b.samples.filter(r => r.profile === "desktop" && r.route === "/")) {
      row.metrics.cls = .07;
      row.metrics.jsTransferBytes = 290000;
    }
    const c = compareLab(a, b);
    expect(c.status).toBe("REVIEW");
    expect(c.groups[0].metrics.lcpMs).toMatchObject({ before: 800, after: 800, status: "WITHIN_BUDGET" });
    expect(c.groups[0].metrics.cls).toMatchObject({ deltaPercent: null, status: "REVIEW" });
    expect(c.groups[0].metrics.jsTransferBytes.status).toBe("REVIEW");
  });
  it("blocks incomplete, duplicate, failed or differently configured samples", () => {
    const a = report();
    for (const b of [{ ...report(), samples: report().samples.slice(1) }, { ...report(), browserVersion: "160" }, { ...report(), origin: PROD_ORIGIN }]) {
      expect(compareLab(a, b).status).toBe("BLOCKED");
    }
    const b = report(); b.samples[0].sample = 2;
    expect(compareLab(a, b).status).toBe("BLOCKED");
    const c = report(); c.samples[0].status = "FAIL";
    expect(compareLab(a, c).status).toBe("BLOCKED");
  });
  it("never treats missing measurements as zero or compares non-applicable interaction metrics", () => {
    const a = report(), b = report();
    b.samples[0].metrics.lcpMs = null;
    const c = compareLab(a, b);
    expect(c.status).toBe("BLOCKED");
    expect(c.groups[0].metrics.lcpMs.status).toBe("MISSING");
    expect(c.groups[1].metrics.searchMs).toBeUndefined();
    expect(compareLab(report(), report()).status).toBe("WITHIN_BUDGET");
  });
});


describe("paired local performance evidence", () => {
  const candidate = "b".repeat(40);
  const capture = (commit, minute) => ({ ...report(), commit, date: new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString() });
  const pair = () => ({ before1: capture(sha, 0), after1: capture(candidate, 1), after2: capture(candidate, 2), before2: capture(sha, 3) });
  it("validates all four comparisons and intended revisions", () => {
    const result = comparePairedLab(pair(), sha, candidate);
    expect(result.status).toBe("WITHIN_BUDGET");
    expect(Object.keys(result.comparisons)).toHaveLength(4);
    expect(comparePairedLab(pair(), sha, sha).status).toBe("BLOCKED");
  });
  it("rejects stale, duplicate, reversed or mismatched captures", () => {
    const p = pair();
    expect(comparePairedLab({ ...p, after2: p.after1 }, sha, candidate).reason).toBe("paired-capture-order");
    expect(comparePairedLab({ ...p, before2: p.after2 }, sha, candidate).reason).toBe("paired-revision-mismatch");
    expect(comparePairedLab({ ...p, before1: p.before2 }, sha, candidate).reason).toBe("paired-capture-order");
  });
  it("propagates missing metrics and repeat noise, not just before/after verdicts", () => {
    const p = pair();
    p.after2.samples[0].metrics.lcpMs = null;
    expect(comparePairedLab(p, sha, candidate).status).toBe("BLOCKED");
    const q = pair();
    for (const row of q.before2.samples) row.metrics.lcpMs = 1500;
    expect(comparePairedLab(q, sha, candidate).status).toBe("REVIEW");
  });
});


describe("production lab resource failure classification", () => {
  it("fails allowed HTTP errors, redirects and transport errors but not deliberate blocks", () => {
    for (const status of [400, 404, 500, 503]) expect(resourceFailureKind("allow", status)).toBe("http");
    expect(resourceFailureKind("allow", 302)).toBe("redirect");
    expect(resourceFailureKind("allow", null)).toBe("transport");
    for (const status of [200, 206, 304]) expect(resourceFailureKind("allow", status)).toBeNull();
    for (const decision of ["external", "prefetch", "unexpected", "mutation"]) {
      expect(resourceFailureKind(decision, null)).toBeNull();
    }
  });
});
