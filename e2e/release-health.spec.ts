import { expect, test } from "@playwright/test";

test("frontend health is uncached, unlocalized and identifies the built release", async ({ request }) => {
  const response = await request.get("/api/health", {
    maxRedirects: 0, headers: { "accept-language": "de-DE,de;q=0.9" },
  });
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("application/json");
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(response.headers()["x-robots-tag"]).toContain("noindex");
  const sha = process.env.GITHUB_SHA;
  expect(await response.json()).toEqual({
    service: "optimges-web", status: "ok",
    releaseSha: sha && /^[0-9a-f]{40}$/.test(sha) ? sha : null,
  });
  const head = await request.head("/api/health", { maxRedirects: 0 });
  expect(head.status()).toBe(200);
  expect(head.headers()["cache-control"]).toContain("no-store");
  expect(await head.text()).toBe("");
});
