import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

const routes = [
  "/convert-to-jpg", "/convert-to-jpg/png", "/convert-to-jpg/webp", "/convert-to-jpg/svg",
  "/convert-to-png", "/convert-to-png/jpg", "/convert-to-png/webp", "/convert-to-png/svg",
  "/convert-to-webp", "/convert-to-webp/jpg", "/convert-to-webp/png", "/convert-to-webp/svg",
];

for (const { code, prefix, selectLabel } of [
  { code: "en", prefix: "", selectLabel: /Select images?/i },
  { code: "vi", prefix: "/vi", selectLabel: /Chọn ảnh/i },
  { code: "de", prefix: "/de", selectLabel: /Bilder? auswählen/i },
]) {
  test("shared converter remains available for all JPG/PNG/WebP routes: " + code, async ({ page, request }) => {
    test.setTimeout(90_000);
    // Routing disables the browser HTTP cache. HTTP contract is tested independently
    // with APIRequestContext, while the page verifies real rendered navigation.
    await page.route("**/*", route => route.continue());
    const alias = await request.get(prefix + "/png-to-jpg", { maxRedirects: 0 });
    expect(alias.status()).toBe(307);
    const target = new URL(alias.headers().location, alias.url());
    expect(target.origin).toBe(new URL(alias.url()).origin);
    expect(target.pathname).toBe(prefix + "/convert-to-jpg/png");
    for (const route of [...routes, "/png-to-jpg"]) {
      await test.step(prefix + route, async () => {
        const response = await page.goto(prefix + route);
        expect(response?.status()).toBe(200);
        expect(new URL(page.url()).pathname).toBe(prefix + (route === "/png-to-jpg" ? "/convert-to-jpg/png" : route));
        await expect(page.locator("html")).toHaveAttribute("lang", code);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        const input = page.locator('input[type="file"]');
        await expect(input).toHaveCount(1);
        await expect(input).toHaveAttribute("multiple", "");
        // The removed V1 modules selected a single file; the shared V2 UI is batch-capable.
        await expect(page.getByRole("button", { name: selectLabel }).first()).toBeVisible();
      });
    }
  });
}

test("generic PNG converter auto-processes a JPEG and exports real PNG pixels locally", async ({ page }) => {
  const remoteRequests: string[] = [];
  page.on("request", request => {
    if (request.url().includes("/image-tools/")) remoteRequests.push(request.url());
  });
  await page.goto("/convert-to-png");
  const jpeg = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 16;
    canvas.height = 8;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#006386";
    ctx.fillRect(0, 0, 16, 8);
    return canvas.toDataURL("image/jpeg").split(",")[1];
  });
  const bytes = Buffer.from(jpeg, "base64");
  expect([...bytes.subarray(0, 3)]).toEqual([255, 216, 255]);
  await page.locator('input[type="file"]').setInputFiles({ name: "synthetic.jpg", mimeType: "image/jpeg", buffer: bytes });
  const region = page.getByRole("region", { name: "Your images", exact: true });
  await expect(region.getByText("Ready", { exact: true })).toBeVisible();
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download Image", exact: true }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe("synthetic.png");
  const output = await readFile((await download.path())!);
  expect([...output.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  expect([output.readUInt32BE(16), output.readUInt32BE(20)]).toEqual([16, 8]);
  expect(remoteRequests).toEqual([]);
  await page.getByRole("button", { name: "Clear list", exact: true }).click();
  await expect(region).toHaveCount(0);
});
