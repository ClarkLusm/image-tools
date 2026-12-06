import { describe, expect, it } from "vitest";
import { validReleaseHealth, publicImageContract } from "./public-probe-contract.mjs";
import { validHealth } from "./production-smoke-runner.mjs";
import { validateHealth } from "./performance-evidence.mjs";

describe("public HTTP acceptance contracts", () => {
  const sha = "a".repeat(40);
  const body = { service: "optimges-web", status: "ok", releaseSha: sha };
  const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" };
  it("requires the same exact health directives in both probe adapters", () => {
    const verify = value => {
      const result = validReleaseHealth(200, value, body, sha);
      expect(validHealth(body, value, 200, sha)).toBe(result);
      expect(validateHealth(200, new Headers(value), body, sha)).toBe(result);
      return result;
    };
    expect(verify(headers)).toBe(true);
    for (const invalid of [
      { "content-type": "text/plain; application/json" },
      { "cache-control": "x-no-store" },
      { "cache-control": "no-store-elsewhere" },
      { "x-robots-tag": "noindexing" },
      { "x-robots-tag": "" },
    ]) expect(verify({ ...headers, ...invalid })).toBe(false);
    expect(validReleaseHealth(503, headers, body, sha)).toBe(false);
    expect(validReleaseHealth(200, headers, { ...body, secret: "extra" }, sha)).toBe(false);
  });
  it("checks the fixed PNG signature and IHDR dimensions, not just HTTP 200", () => {
    const png = Buffer.alloc(24);
    Buffer.from([137,80,78,71,13,10,26,10]).copy(png);
    png.writeUInt32BE(13, 8);
    png.write("IHDR", 12, "ascii");
    png.writeUInt32BE(1200, 16);
    png.writeUInt32BE(630, 20);
    expect(publicImageContract("/opengraph-image", 200, "image/png", png)).toBe(true);
    expect(publicImageContract("/opengraph-image", 200, "text/html", png)).toBe(false);
    expect(publicImageContract("/opengraph-image", 302, "image/png", png)).toBe(false);
    expect(publicImageContract("/opengraph-image", 200, "image/png", png.subarray(0, 23))).toBe(false);
    png.writeUInt32BE(640, 20);
    expect(publicImageContract("/opengraph-image", 200, "image/png", png)).toBe(false);
  });
  it("checks favicon ICO header and directory length", () => {
    const ico = Buffer.alloc(22);
    ico.writeUInt16LE(1, 2);
    ico.writeUInt16LE(1, 4);
    expect(publicImageContract("/favicon.ico", 200, "image/x-icon", ico)).toBe(true);
    expect(publicImageContract("/favicon.ico", 200, "text/html", ico)).toBe(false);
    ico.writeUInt16LE(2, 4);
    expect(publicImageContract("/favicon.ico", 200, "image/x-icon", ico)).toBe(false);
    expect(publicImageContract("/arbitrary-image", 200, "image/x-icon", ico)).toBe(false);
  });
});
