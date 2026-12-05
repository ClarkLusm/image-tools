import { describe, expect, it } from "vitest";
import { permittedRequest, localBlobRequest, PRODUCTION_ORIGIN } from "./production-smoke-runner.mjs";
import { requestDecision, PROD_ORIGIN } from "./performance-evidence.mjs";

describe("P3 integrated production request boundaries", () => {
  for (const origin of [PRODUCTION_ORIGIN, "http://localhost:3100"]) {
    it("permits the exact versioned favicon without permitting arbitrary queries: " + origin, () => {
      expect(PROD_ORIGIN).toBe(PRODUCTION_ORIGIN);
      const favicon = origin + "/favicon.ico?favicon.03b30d3e.ico";
      for (const method of ["GET", "HEAD"]) {
        expect(permittedRequest(favicon, method, origin)).toBe(true);
        expect(requestDecision(favicon, method, {}, origin)).toBe("allow");
      }
      for (const url of [origin + "/favicon.ico?token=secret", favicon + "&token=secret",
        origin + "/api/jobs?favicon.03b30d3e.ico", origin + "/_next/image?url=%2Fapi%2Fjobs",
        "https://other.test/favicon.ico?favicon.03b30d3e.ico", favicon + "#fragment"]) {
        expect(permittedRequest(url, "GET", origin)).toBe(false);
        expect(requestDecision(url, "GET", {}, origin)).not.toBe("allow");
      }
      expect(permittedRequest(favicon, "POST", origin)).toBe(false);
      expect(requestDecision(favicon, "POST", {}, origin)).toBe("mutation");
    });
    it("keeps browser-local blob reads separate from native HTTP policy: " + origin, () => {
      const blob = "blob:" + origin + "/d887b697-e010-4668-beb0-2388d2e33929";
      expect(localBlobRequest(blob, "GET", origin)).toBe(true);
      expect(permittedRequest(blob, "GET", origin)).toBe(false);
      expect(requestDecision(blob, "GET", {}, origin)).not.toBe("allow");
      expect(localBlobRequest(blob, "POST", origin)).toBe(false);
      expect(localBlobRequest("blob:https://other.test/d887b697-e010-4668-beb0-2388d2e33929", "GET", origin)).toBe(false);
    });
  }
});
