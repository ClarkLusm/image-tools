import { describe, expect, it } from "vitest";
import { approvedBase, artifactUrl, compressionItems } from "./backend-smoke.mjs";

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
