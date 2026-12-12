import { expect, test } from "@playwright/test";
// The operator CLI is separate; CI exercises exactly its shared smoke runner
// on localhost only, never the production origin or real backend.
import { runSmoke } from "../scripts/production-smoke-runner.mjs";

test("production smoke contract runs against local build only", async ({ browser, baseURL }) => {
  test.setTimeout(180_000);
  const url = new URL(baseURL!);
  expect(["localhost", "127.0.0.1", "[::1]"]).toContain(url.hostname);
  const sha = process.env.GITHUB_SHA ?? null;
  const result = await runSmoke(browser, { origin: url.origin, expectedSha: sha });
  await test.info().attach("local-production-smoke-report", { body: JSON.stringify(result, null, 2), contentType: "application/json" });
  expect(result.status, JSON.stringify(result)).toBe("PASS");
  expect(result.results).toHaveLength(32);
  expect(result.results).toEqual(expect.arrayContaining([
    expect.objectContaining({ check: "public asset /opengraph-image", status: "PASS" }),
    expect.objectContaining({ check: "public asset /favicon.ico", status: "PASS" }),
  ]));
  expect(result.browserCookieCountBeforeNavigation).toBe(0);
  expect(result.redirects).toEqual([]);
  expect(result.denied.redirect).toBe(0);
  expect(result.denied.httpError).toBe(0);
});
