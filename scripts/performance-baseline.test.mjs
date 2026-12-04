import { describe, expect, it } from "vitest";
import { failureKind, median, permittedRequest, summarize } from "./performance-baseline.mjs";

describe("performance baseline helpers", () => {
  it("uses the median of finite samples without mutating the input", () => {
    const input = [9, 1, 5, null];
    expect(median(input)).toBe(5);
    expect(input).toEqual([9, 1, 5, null]);
    expect(median([3, 5])).toBe(4);
    expect(median([null, undefined, NaN])).toBeNull();
  });
  it("allows only reads on the dedicated local lab origin", () => {
    expect(permittedRequest("http://127.0.0.1:3100/", "GET")).toBe(true);
    expect(permittedRequest("http://127.0.0.1:3100/_next/static/a.js", "HEAD")).toBe(true);
    for (const url of ["https://optimges.com/", "http://localhost:3000/v1", "http://127.0.0.1:3101/", "invalid"]) {
      expect(permittedRequest(url, "GET")).toBe(false);
    }
    expect(permittedRequest("http://127.0.0.1:3100/", "POST")).toBe(false);
  });
  it("classifies safe diagnostics without exposing raw error messages", () => {
    expect(failureKind({ cause: { code: "ECONNREFUSED" }, message: "private URL" })).toBe("ECONNREFUSED");
    expect(failureKind({ code: "EADDRINUSE" })).toBe("EADDRINUSE");
    expect(failureKind({ name: "TimeoutError" })).toBe("timeout");
    expect(failureKind({ code: "private-secret", message: "private data" })).toBe("unexpected-error");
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
