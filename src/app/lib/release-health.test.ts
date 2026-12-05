import { describe, expect, it } from "vitest";
import { normalizeReleaseSha, releaseHealth } from "./release-health";

describe("release health", () => {
  it("accepts an exact lowercase full commit SHA", () => {
    const sha = "0123456789abcdef0123456789abcdef01234567";
    expect(normalizeReleaseSha(sha)).toBe(sha);
    expect(releaseHealth(sha)).toEqual({ service: "optimges-web", status: "ok", releaseSha: sha });
  });
  it("does not reflect untrusted or missing values", () => {
    for (const value of [undefined, null, "", "abc1234", "A".repeat(40), "g".repeat(40), "a".repeat(41), "a".repeat(40) + "\n", "secret-token", 42, {}]) {
      expect(normalizeReleaseSha(value)).toBeNull();
      expect(releaseHealth(value)).toEqual({ service: "optimges-web", status: "ok", releaseSha: null });
    }
  });
});
