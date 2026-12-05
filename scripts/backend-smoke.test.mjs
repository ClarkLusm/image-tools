import { describe, expect, it } from "vitest";
import { approvedBase, artifactUrl, compressionItems, createJobLedger, sseData, validateTerminalAgreement, reportOutcome, rasterSignature, approvedBrowserOrigin, boundedBytes, readSse, validateJob } from "./backend-smoke.mjs";

const env = { OPTIMGES_QA_ENV: "non-production", OPTIMGES_QA_ALLOW_JOBS: "yes", OPTIMGES_QA_API_URL: "https://api.example.test/v1" };

describe("live backend smoke safety and contract helpers (no network)", () => {
  it("requires explicit approval and refuses known production domains, credentials, and unsafe URLs", () => {
    expect(() => approvedBase({})).toThrow();
    expect(() => approvedBase({ ...env, OPTIMGES_QA_ALLOW_JOBS: "no" })).toThrow();
    for (const url of ["https://optimges.com/v1", "https://api.optimges.com/v1", "https://api.optimges.com./v1", "http://remote.example.test/v1", "https://u:p@api.example.test/v1", "https://api.example.test/v1?token=x", "https://api.example.test/"]) {
      expect(() => approvedBase({ ...env, OPTIMGES_QA_API_URL: url })).toThrow();
    }
    expect(approvedBase(env).origin).toBe("https://api.example.test");
    expect(approvedBase({ ...env, OPTIMGES_QA_API_URL: "http://localhost:3000/v1" }).origin).toBe("http://localhost:3000");
  });
  it("only permits same-origin artifact URLs and uses the owned job token", () => {
    const base = approvedBase(env);
    const url = artifactUrl(base, "/image-tools/jobs/j/files/a.png", "j", "synthetic token");
    expect(url.pathname).toBe("/v1/image-tools/jobs/j/files/a.png");
    expect(url.searchParams.get("token")).toBe("synthetic token");
    expect(artifactUrl(base, "/v1/image-tools/jobs/j/files/a.png?token=existing", "j", "other").searchParams.get("token")).toBe("existing");
    expect(() => artifactUrl(base, "https://other.example.test/file.png", "j", "token")).toThrow();
    expect(() => artifactUrl(base, "/image-tools/jobs/other/files/a.png", "j", "token")).toThrow();
  });
  it("maps partial results by index and supports legacy artifact output", () => {
    expect(compressionItems({ output: { items: [{ index: 1, status: "failed" }, { index: 0, compressedUrl: "/a" }] } })).toEqual([
      { index: 0, failed: false, url: "/a" }, { index: 1, failed: true, url: undefined },
    ]);
    expect(compressionItems({ output: { temporaryArtifacts: [{ downloadUrl: "/a" }] } })).toEqual([{ index: 0, failed: false, url: "/a" }]);
  });
});


describe("P3.4 evidence and failure boundaries", () => {
  it("never submits again after ambiguous submission or loss of monitoring", () => {
    const ledger = createJobLedger(3);
    ledger.begin();
    expect(() => ledger.begin()).toThrow("uncertain");
    ledger.accepted();
    expect(() => ledger.begin()).toThrow("uncertain");
    ledger.terminal();
    ledger.begin();
    ledger.rejected();
    ledger.begin();
    ledger.accepted();
    ledger.terminal();
    expect(ledger.snapshot()).toEqual({ attempted: 3, accepted: 2, terminalObserved: 2, uncertain: false });
    expect(() => ledger.begin()).toThrow("budget exhausted");
  });
  it("distinguishes blocked, failed, and fully passed acceptance", () => {
    expect(reportOutcome([{ status: "PASS" }], { uncertain: false })).toBe("PASS");
    expect(reportOutcome([{ status: "BLOCKED" }], { uncertain: false })).toBe("BLOCKED");
    expect(reportOutcome([{ status: "FAIL" }, { status: "BLOCKED" }], { uncertain: false })).toBe("FAIL");
    expect(reportOutcome([{ status: "PASS" }], { uncertain: true })).toBe("FAIL");
  });
  it("parses SSE comments, multiline data and CRLF; checks terminal agreement", () => {
    expect(sseData(': heartbeat\r\nevent: message\r\ndata: {"id":"job",\r\ndata: "status":"completed"}')).toBe('{"id":"job",\n"status":"completed"}');
    expect(sseData(": keepalive")).toBe("");
    const completed = { id: "job", status: "completed", progress: 100 };
    expect(validateJob(completed, "job")).toEqual(completed);
    expect(() => validateJob({ ...completed, progress: 101 }, "job")).toThrow();
    expect(() => validateJob(completed, "different")).toThrow();
    expect(() => validateTerminalAgreement(completed, { ...completed, status: "failed" })).toThrow("disagree");
    expect(() => validateTerminalAgreement(completed, { ...completed, id: "other" })).toThrow("disagree");
    expect(() => validateTerminalAgreement(null, { ...completed, status: "running" })).toThrow();
    expect(() => validateTerminalAgreement(completed, completed)).not.toThrow();
  });
  it("checks byte signatures before raster decode", () => {
    const png = Buffer.alloc(24); Buffer.from([137,80,78,71,13,10,26,10]).copy(png);
    expect(rasterSignature(png, "image/png")).toBe(true);
    expect(rasterSignature(png, "image/jpeg")).toBe(false);
    expect(rasterSignature(Buffer.from([255,216,255]), "image/jpeg")).toBe(true);
    expect(rasterSignature(Buffer.from("RIFF0000WEBP"), "image/webp")).toBe(true);
    expect(rasterSignature(Buffer.from("GIF89a"), "image/gif")).toBe(true);
    expect(rasterSignature(Buffer.from("<html>"), "image/png")).toBe(false);
  });
  it("allows only a loopback HTTP browser CORS origin", () => {
    expect(approvedBrowserOrigin()).toBe("http://localhost:3100");
    expect(approvedBrowserOrigin("http://127.0.0.1:3100")).toBe("http://127.0.0.1:3100");
    for (const value of ["https://optimges.com", "https://localhost:3100", "http://localhost:3100/path", "http://user:pass@localhost:3100", "http://localhost:3100?token=x"]) expect(() => approvedBrowserOrigin(value)).toThrow();
  });
  it("bounds response bytes and rejects empty responses", async () => {
    expect(await boundedBytes(new Response("1234"), 4)).toEqual(Buffer.from("1234"));
    await expect(boundedBytes(new Response("12345"), 4)).rejects.toThrow("size limit");
    await expect(boundedBytes(new Response(""), 4)).rejects.toThrow("Empty");
  });
  it("reads fragmented terminal SSE from a real loopback HTTP stream and records fallback", async () => {
    const { createServer } = await import("node:http");
    const server = createServer((req, res) => {
      if (req.url === "/wrong-type") { res.writeHead(200, { "Content-Type": "application/json" }); res.end("{}"); return; }
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.write(': heartbeat\r\n\r\ndata: {"id":"job","status":"running","progress":10}\r\n\r\n');
      res.write('data: {"id":"job","status":"com');
      res.end('pleted","progress":100}\n\n');
    });
    await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
    try {
      const origin = "http://127.0.0.1:" + server.address().port;
      const evidence = { sseEvents: 0 };
      expect(await readSse(new URL(origin + "/stream"), "job", evidence)).toEqual({ id: "job", status: "completed", progress: 100 });
      expect(evidence.sseEvents).toBe(2);
      const fallback = { sseEvents: 0 };
      expect(await readSse(new URL(origin + "/wrong-type"), "job", fallback)).toBeNull();
      expect(fallback.sseFallback).toBe(true);
    } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  });
});
