import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import JSZip from "jszip";

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVR4nGP4z8DQgA8zjAwFAJKHX8FJV0QtAAAAAElFTkSuQmCC";
const image = (name: string) => ({ name, mimeType: "image/png", buffer: Buffer.from(PNG, "base64") });

test("conversion batch keeps applied quality and downloads all outputs locally", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => { if (request.url().includes("/image-tools/")) requests.push(request.url()); });
  await page.goto("/convert-to-jpg");
  await page.getByRole("button", { name: "Toggle quality settings", exact: true }).click();
  const quality = page.getByRole("slider");
  await expect(quality).toHaveValue("0.92");
  await page.locator('input[type="file"]').setInputFiles([image("first.png"), image("second.png")]);
  const region = page.getByRole("region", { name: "Your images", exact: true });
  await expect(region.getByText("Ready", { exact: true })).toHaveCount(2);
  await expect(region.getByText(/Quality 92%/)).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Download All (ZIP)", exact: true })).toBeEnabled();
  await quality.press("Home");
  await expect(quality).toHaveValue("0.1");
  await expect(region.getByText(/Quality 92%/)).toHaveCount(2);
  await page.getByRole("button", { name: "Apply new quality (2)", exact: true }).click();
  await expect(region.getByText(/Quality 10%/)).toHaveCount(2);
  await expect(region.getByText("Ready", { exact: true })).toHaveCount(2);
  await expect(region.getByText("first.png", { exact: true })).toHaveCount(1);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download All (ZIP)", exact: true }).click();
  const result = await download;
  expect(result.suggestedFilename()).toBe("converted-images.zip");
  const zip = await JSZip.loadAsync(await readFile((await result.path()) as string));
  expect(Object.keys(zip.files).sort()).toEqual(["first.jpg", "second.jpg"]);
  expect([...(await zip.file("first.jpg")!.async("uint8array")).slice(0, 3)]).toEqual([255, 216, 255]);
  expect(requests).toEqual([]);
});

test("target workspace reports above-target outputs and retries only the failed original", async ({ page }) => {
  const submitted: string[] = [];
  const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "x-locale,x-job-token,content-type", "access-control-allow-methods": "GET,POST,OPTIONS" };
  await page.addInitScript(() => Object.defineProperty(window, "EventSource", { value: undefined, configurable: true }));
  await page.route("**/image-tools/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() === "OPTIONS") await route.fulfill({ status: 204, headers });
    else if (path.endsWith("/infrastructure/deep-compression") && request.method() === "POST") {
      submitted.push(request.postData() ?? "");
      await route.fulfill({ json: { id: String(submitted.length) }, headers });
    } else if (path.endsWith("/artifacts/large.png")) {
      // Mock a downloadable response above the target size, without changing the API schema.
      await route.fulfill({ contentType: "image/png", body: Buffer.concat([Buffer.from(PNG, "base64"), Buffer.alloc(110 * 1024)]), headers });
    } else if (path.endsWith("/artifacts/small.png")) {
      await route.fulfill({ contentType: "image/png", body: Buffer.from(PNG, "base64"), headers });
    } else if (/\/jobs\/\d+$/.test(path)) {
      const id = path.split("/").pop();
      const items = id === "1" ? [
        { index: 0, status: "completed", compressedUrl: "/image-tools/artifacts/large.png" },
        { index: 1, status: "failed", error: "Mock target failure" },
      ] : [{ index: 0, status: "completed", compressedUrl: "/image-tools/artifacts/small.png" }];
      await route.fulfill({ json: { id, status: "completed", progress: 100, output: { items } }, headers });
    } else await route.fulfill({ status: 404, headers });
  });
  await page.goto("/compress-image-to/100kb");
  await page.locator('input[type="file"]').setInputFiles([image("first.png"), image("second.png")]);
  const region = page.getByRole("region", { name: "Your images", exact: true });
  await expect(region.getByText("first.png", { exact: true })).toBeVisible();
  expect(submitted).toHaveLength(0);
  await page.getByRole("button", { name: /^Compress to 100\s*KB$/i }).click();
  await expect(region.getByText(/Best effort: above/)).toBeVisible();
  await expect(region.getByText("Mock target failure")).toBeVisible();
  await expect(page.getByRole("button", { name: "Download Image", exact: true })).toBeEnabled();
  expect(submitted[0]).toMatch(/name="targetSizeKb"\r?\n\r?\n100/);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download Image", exact: true }).click();
  expect((await download).suggestedFilename()).toBe("first_100kb.png");
  await page.getByRole("textbox", { name: "File name prefix", exact: true }).fill("web");
  const renamed = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download Image", exact: true }).click();
  expect((await renamed).suggestedFilename()).toBe("web_first_100kb.png");
  expect(submitted).toHaveLength(1);
  await page.getByRole("button", { name: "Retry (1)", exact: true }).click();
  await expect(page.getByRole("button", { name: "Download All (ZIP)", exact: true })).toBeEnabled();
  await expect(region.getByText("Target reached.", { exact: true })).toBeVisible();
  await expect(region.getByText("second.png", { exact: true })).toHaveCount(1);
  expect(submitted[1]).toContain('filename="second.png"');
  expect(submitted[1]).not.toContain('filename="first.png"');
  await expect(page.getByRole("textbox", { name: "File name prefix", exact: true })).toHaveValue("web");
  await expect(page.getByRole("progressbar", { name: "Batch Progress" })).toHaveAttribute("aria-valuenow", "100");
});
