import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";
import JSZip from "jszip";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVR4nGP4z8DQgA8zjAwFAJKHX8FJV0QtAAAAAElFTkSuQmCC", "base64");
const LARGE_PNG = Buffer.concat([PNG, Buffer.alloc(110 * 1024)]);
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#006386"/></svg>';
const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "x-locale,x-job-token,content-type", "access-control-allow-methods": "GET,POST,OPTIONS" };
const viewportCases = [
  { width: 390, height: 844, count: 1, failures: 0 },
  { width: 1280, height: 720, count: 1, failures: 0 },
  { width: 1280, height: 720, count: 8, failures: 0 },
  { width: 1024, height: 720, count: 8, failures: 2 },
];

const pngFiles = (count: number) => Array.from({ length: count }, (_, index) => ({ name: "image-" + index + ".png", mimeType: "image/png", buffer: PNG }));

async function tryWithoutScrolling(page: Page, control: Locator) {
  // Check before actionability helpers can auto-scroll the element into view.
  await expect(control).toHaveCount(1);
  await expect(control).toBeEnabled();
  await expect(control).toBeInViewport({ ratio: 1 });
  await expect.poll(() => control.evaluate(element => {
    const r = element.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return hit !== null && element.contains(hit);
  })).toBe(true);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
}

async function download(page: Page, control: Locator) {
  await tryWithoutScrolling(page, control);
  const waiting = page.waitForEvent("download");
  await control.click();
  const result = await waiting;
  const bytes = await readFile((await result.path())!);
  const name = result.suggestedFilename();
  await result.delete();
  return { name, bytes };
}

async function stubCompression(page: Page, count: number, failures: number, target = false) {
  let submissions = 0;
  await page.addInitScript(() => Object.defineProperty(window, "EventSource", { value: undefined, configurable: true }));
  await page.route("**/image-tools/**", route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (path.endsWith("/infrastructure/deep-compression") && req.method() === "POST") {
      submissions++;
      return route.fulfill({ json: { id: "1" }, headers });
    }
    if (path.includes("/artifacts/")) return route.fulfill({ body: target && path.endsWith("/0.png") ? LARGE_PNG : PNG, contentType: "image/png", headers });
    if (path.endsWith("/jobs/1")) {
      const items = Array.from({ length: count }, (_, index) => index < count - failures
        ? { index, status: "completed", compressedUrl: "/image-tools/artifacts/" + index + ".png" }
        : { index, status: "failed", error: "Audit fixture failure" });
      return route.fulfill({ json: { id: "1", status: "completed", progress: 100, output: { items } }, headers });
    }
    return route.fulfill({ status: 404, headers });
  });
  return () => submissions;
}

for (const { width, height, count, failures } of viewportCases) {
  const successful = count - failures;
  const scenario = width + "×" + height + ", " + successful + "/" + count + " successful";
  const label = successful > 1 ? "Download All (ZIP)" : "Download Image";
  test("advanced compression download stays in the first viewport: " + scenario, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const submissions = await stubCompression(page, count, failures);
    await page.goto("/compress-image");
    await page.locator('input[type="file"]').setInputFiles(pngFiles(count));
    const primary = page.getByRole("button", { name: label, exact: true });
    const { name, bytes } = await download(page, primary);
    expect(submissions()).toBe(1);
    if (successful > 1) {
      const zip = await JSZip.loadAsync(bytes);
      expect(name).toBe("compressed-images.zip");
      expect(Object.keys(zip.files).sort()).toEqual(pngFiles(successful).map((_, index) => "image-" + index + "_compressed.png"));
      expect(await zip.file("image-0_compressed.png")!.async("nodebuffer")).toEqual(PNG);
    } else {
      expect(name).toBe("image-0_compressed.png");
      expect(bytes).toEqual(PNG);
    }
    await expect(page.getByRole("slider")).toHaveCount(1);
    if (failures) await expect(page.getByRole("button", { name: "Retry (" + failures + ")", exact: true })).toBeEnabled();
  });

  test("target compress and download stay in the first viewport: " + scenario, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const submissions = await stubCompression(page, count, failures, true);
    await page.goto("/compress-image-to/100kb");
    await page.locator('input[type="file"]').setInputFiles(pngFiles(count));
    const compress = page.getByRole("button", { name: /^Compress to 100\s*KB$/ });
    await tryWithoutScrolling(page, compress);
    expect(submissions()).toBe(0);
    await compress.click();
    const primary = page.getByRole("button", { name: label, exact: true });
    await expect(primary).toHaveAccessibleDescription(/above 100\s*KB\. Download includes these files/);
    await expect(page.getByText(/above 100\s*KB\. Download includes these files/)).toBeInViewport({ ratio: 1 });
    const { name, bytes } = await download(page, primary);
    expect(submissions()).toBe(1);
    if (successful > 1) {
      const zip = await JSZip.loadAsync(bytes);
      expect(name).toBe("compressed-100kb.zip");
      expect(Object.keys(zip.files).sort()).toEqual(pngFiles(successful).map((_, index) => "image-" + index + "_100kb.png"));
      expect(await zip.file("image-0_100kb.png")!.async("nodebuffer")).toEqual(LARGE_PNG);
      expect(await zip.file("image-1_100kb.png")!.async("nodebuffer")).toEqual(PNG);
    } else {
      expect(name).toBe("image-0_100kb.png");
      expect(bytes).toEqual(LARGE_PNG);
    }
  });
}

for (const [width, height, count] of [[390, 844, 1], [1280, 720, 8], [1023, 720, 8], [1024, 720, 8]]) {
  test("JPG automatic result stays in view: " + width + "×" + height, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.route("**/image-tools/**", route => route.abort());
    await page.goto("/convert-to-jpg");
    await page.locator('input[type="file"]').setInputFiles(pngFiles(count));
    const primary = page.getByRole("button", { name: count > 1 ? "Download All (ZIP)" : "Download Image", exact: true });
    const { name, bytes } = await download(page, primary);
    const jpeg = count > 1 ? await (async () => {
      expect(name).toBe("converted-images.zip");
      const zip = await JSZip.loadAsync(bytes);
      expect(Object.keys(zip.files).sort()).toEqual(pngFiles(count).map((_, i) => "image-" + i + ".jpg"));
      return zip.file("image-0.jpg")!.async("nodebuffer");
    })() : bytes;
    if (count === 1) expect(name).toBe("image-0.jpg");
    expect(jpeg.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
    await expect(page.getByRole("button", { name: "Toggle quality settings", exact: true })).toBeEnabled();
  });
}

test("shared converter places PNG, WebP and SVG downloads up front without changing formats", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.addInitScript(() => Object.defineProperty(window, "EventSource", { value: undefined, configurable: true }));
  let svgRequests = 0;
  await page.route("**/image-tools/**", route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (path.endsWith("/infrastructure/format-conversion") && req.method() === "POST") {
      svgRequests++;
      return route.fulfill({ json: { id: "1" }, headers });
    }
    if (path.endsWith("/jobs/1")) return route.fulfill({ json: { id: "1", status: "completed", progress: 100, output: { convertedUrl: "/image-tools/artifacts/shape.svg" } }, headers });
    if (path.endsWith("/artifacts/shape.svg")) return route.fulfill({ body: SVG, contentType: "image/svg+xml", headers });
    return route.abort();
  });
  for (const format of ["png", "webp", "svg"]) {
    await page.goto("/convert-to-" + format);
    // PNG output does not accept PNG as an input; use a real generated JPEG.
    const jpeg = format === "png" ? await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 8;
      return canvas.toDataURL("image/jpeg").split(",")[1];
    }) : null;
    await page.locator('input[type="file"]').setInputFiles({ name: jpeg ? "shape.jpg" : "shape.png", mimeType: jpeg ? "image/jpeg" : "image/png", buffer: jpeg ? Buffer.from(jpeg, "base64") : PNG });
    const { name, bytes } = await download(page, page.getByRole("button", { name: "Download Image", exact: true }));
    expect(name).toBe("shape." + format);
    if (format === "png") expect(bytes.subarray(0, 8)).toEqual(PNG.subarray(0, 8));
    if (format === "webp") {
      expect(bytes.toString("ascii", 0, 4)).toBe("RIFF");
      expect(bytes.toString("ascii", 8, 12)).toBe("WEBP");
    }
    if (format === "svg") expect(bytes.toString()).toBe(SVG);
  }
  expect(svgRequests).toBe(1);
});

for (const [width, height] of [[390, 844], [1280, 720], [1023, 720], [1024, 720]]) {
  test("background download stays accessible and moves from above preview to right sidebar: " + width, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.route("**/image-tools/**", route => route.abort());
    await page.goto("/remove-background");
    const brand = page.getByRole("banner").getByRole("link", { name: "Optimges", exact: true });
    await brand.focus();
    await page.locator('input[type="file"]').setInputFiles(pngFiles(1)[0]);
    const primary = page.getByRole("button", { name: "Download PNG", exact: true });
    await tryWithoutScrolling(page, primary);
    await expect(brand).toBeFocused();
    await primary.focus();
    await expect(primary).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Process Another", exact: true })).toBeFocused();
    const preview = page.locator("[data-preview-frame]");
    const [buttonBounds, previewBounds] = await Promise.all([primary.boundingBox(), preview.boundingBox()]);
    if (width < 1024) expect(buttonBounds!.y + buttonBounds!.height).toBeLessThan(previewBounds!.y);
    else expect(buttonBounds!.x).toBeGreaterThan(previewBounds!.x + previewBounds!.width);
    const { name, bytes } = await download(page, primary);
    expect(name).toBe("image-0_no-bg.png");
    expect(bytes.subarray(0, 8)).toEqual(PNG.subarray(0, 8));
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([8, 8]);
  });
}


test("moved background download keeps the stale notice and downloads the selected result", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/image-tools/**", route => route.abort());
  await page.goto("/remove-background");
  await page.locator('input[type="file"]').setInputFiles(pngFiles(1)[0]);
  const primary = page.getByRole("button", { name: "Download PNG", exact: true });
  const initial = await download(page, primary);
  await page.getByText("Refine edges", { exact: true }).click();
  await page.getByRole("slider", { name: "Removal strength", exact: true }).press("ArrowRight");
  await expect(primary).toBeDisabled();
  await expect(page.getByText("Removal strength: 45 · Edge softness: 18", { exact: true })).toBeVisible();
  await expect(primary).toBeEnabled();
  await page.getByText("Output history", { exact: true }).click();
  await page.getByRole("button", { name: /^Version 1 ·/ }).click();
  await expect(page.getByText(/displayed result uses earlier settings/)).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  const previous = await download(page, primary);
  expect(previous.name).toBe(initial.name);
  expect(previous.bytes).toEqual(initial.bytes);
});
