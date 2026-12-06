import { describe, expect, it } from "vitest";
import { failureKind, median, permittedRequest, probeLocalPage, summarize, summarizeLocalChunks } from "./performance-baseline.mjs";

describe("performance baseline helpers", () => {
  it("uses the median of finite samples without mutating the input", () => {
    const input = [9, 1, 5, null];
    expect(median(input)).toBe(5);
    expect(input).toEqual([9, 1, 5, null]);
    expect(median([3, 5])).toBe(4);
    expect(median([null, undefined, NaN])).toBeNull();
  });
  it("allows only reads on the dedicated local lab origin", () => {
    expect(permittedRequest("http://localhost:3100/", "GET")).toBe(true);
    expect(permittedRequest("http://localhost:3100/_next/static/a.js", "HEAD")).toBe(true);
    for (const url of ["https://optimges.com/", "http://localhost:3000/v1", "http://127.0.0.1:3100/", "http://localhost:3101/", "invalid"]) {
      expect(permittedRequest(url, "GET")).toBe(false);
    }
    expect(permittedRequest("http://localhost:3100/", "POST")).toBe(false);
  });
  it("classifies safe diagnostics without exposing raw error messages", () => {
    expect(failureKind({ cause: { code: "ECONNREFUSED" }, message: "private URL" })).toBe("ECONNREFUSED");
    expect(failureKind({ code: "EADDRINUSE" })).toBe("EADDRINUSE");
    expect(failureKind({ name: "TimeoutError" })).toBe("timeout");
    expect(failureKind({ code: "private-secret", message: "private data" })).toBe("unexpected-error");
  });
  it("requires a final HTTP 200 on the expected local page", async () => {
    const calls = [];
    const result = await probeLocalPage("/", async (url, options) => {
      calls.push(url);
      expect(options.redirect).toBe("manual");
      return new Response(null, { status: 200 });
    });
    expect(result).toEqual({ lastHttp: 200, redirects: 0, redirectIssue: null, ready: true });
    expect(calls).toEqual(["http://localhost:3100/"]);
  });
  it("bounds local redirects, rejects redirect loops and never fetches an external destination", async () => {
    const calls = [];
    const redirect = location => new Response(null, { status: 307, headers: { location } });
    const external = await probeLocalPage("/", async url => {
      calls.push(url);
      return redirect("https://optimges.com/");
    });
    expect(external.redirectIssue).toBe("outside-local-origin");
    expect(external.ready).toBe(false);
    expect(calls).toEqual(["http://localhost:3100/"]);
    const loop = await probeLocalPage("/", async () => redirect("/"));
    expect(loop.redirectIssue).toBe("redirect-loop");
    let count = 0;
    const limit = await probeLocalPage("/", async () => redirect("/step-" + ++count));
    expect(limit.redirectIssue).toBe("redirect-limit");
    expect(count).toBe(5);
    const wrongPage = await probeLocalPage("/", async url =>
      url.endsWith("/vi") ? new Response(null, { status: 200 }) : redirect("/vi"));
    expect(wrongPage).toMatchObject({ lastHttp: 200, redirects: 1, redirectIssue: "unexpected-final-path", ready: false });
  });
  it("summarizes only local static chunks, combines duplicate requests and excludes private URLs", () => {
    const entry = (name, transferSize = 10) => ({ name, transferSize, encodedBodySize: 8, decodedBodySize: 20 });
    const root = "http://localhost:3100/_next/static/chunks/";
    expect(summarizeLocalChunks([
      entry(root + "a.js"), entry(root + "a.js", 12), entry(root + "b.js", 30),
      entry(root + "secret.js?token=private"), entry("https://optimges.com/_next/static/chunks/x.js"),
      entry("http://localhost:3100/api/private.js"), entry(root + "bad.js", -1),
    ])).toEqual([
      { name: "b.js", transferBytes: 30, encodedBytes: 8, decodedBytes: 20, requests: 1 },
      { name: "a.js", transferBytes: 22, encodedBytes: 16, decodedBytes: 40, requests: 2 },
    ]);
    expect(summarizeLocalChunks(Array.from({ length: 110 }, (_, i) => entry(root + i + ".js")))).toHaveLength(100);
  });
  it("reports missing measurements explicitly and excludes failed samples", () => {
    const rows = summarize([
      { profile: "desktop", route: "/", status: "PASS", metrics: { lcpMs: 100, cls: 0 } },
      { profile: "desktop", route: "/", status: "PASS", metrics: { lcpMs: 300, cls: null } },
      { profile: "desktop", route: "/", status: "FAIL", metrics: { lcpMs: 999 } },
    ]);
    expect(rows).toHaveLength(10);
    expect(rows[0].metrics.lcpMs).toEqual({ median: 200, availableSamples: 2 });
    expect(rows[0].metrics.cls).toEqual({ median: 0, availableSamples: 1 });
    expect(rows[0].metrics.fcpMs).toEqual({ median: null, availableSamples: 0 });
    expect(rows[1].successfulSamples).toBe(0);
  });
});
