import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

async function makePng(page: Page, width: number, height: number) {
  const base64 = await page.evaluate(({ width, height }) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.fillStyle = "#006386";
    context.fillRect(width / 4, height / 4, width / 2, height / 2);
    return canvas.toDataURL("image/png").split(",")[1];
  }, { width, height });
  return Buffer.from(base64, "base64");
}

async function downloadImage(page: Page, label: string) {
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: label, exact: true }).click();
  const download = await pending;
  return { filename: download.suggestedFilename(), bytes: await readFile((await download.path()) as string) };
}

test("background removal compares actual PNG output with keyboard controls and reuses the source", async ({ page }) => {
  const apiRequests: string[] = [];
  page.on("request", (request) => { if (request.url().includes("/image-tools/")) apiRequests.push(request.url()); });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/remove-background");
  await expect(page.getByText("Refine edges", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Download settings", { exact: true })).toHaveCount(0);
  await page.locator('input[type="file"]').setInputFiles({ name: "subject.png", mimeType: "image/png", buffer: await makePng(page, 64, 32) });
  const comparison = page.getByRole("slider", { name: "Before and after comparison", exact: true });
  await expect(comparison).toHaveValue("50"); // automatic first result
  const threshold = page.getByRole("slider", { name: "Removal strength", exact: true });
  await expect(threshold).toHaveCount(0);
  await page.getByText("Refine edges", { exact: true }).click();
  await expect(threshold).toHaveValue("44");
  await comparison.press("Home");
  await expect(comparison).toHaveValue("0");
  await comparison.press("End");
  await expect(comparison).toHaveValue("100");
  await comparison.press("ArrowLeft");
  await expect(comparison).toHaveValue("99");
  await page.getByRole("button", { name: "Original", exact: true }).click();
  await expect(page.getByRole("img", { name: "Original", exact: true })).toBeVisible();
  await expect(page.getByRole("img", { name: "Result", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Result", exact: true }).click();
  await expect(page.getByRole("img", { name: "Result", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(comparison).toHaveValue("99");
  const background = page.getByRole("button", { name: "Black background", exact: true });
  await background.click();
  await expect(background).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-preview-frame]")).toHaveCSS("background-color", "rgb(23, 23, 23)");
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const output = await downloadImage(page, "Download PNG");
  expect(output.filename).toBe("subject_no-bg.png");
  expect([output.bytes.readUInt32BE(16), output.bytes.readUInt32BE(20)]).toEqual([64, 32]);
  const alpha = await page.evaluate(async (base64) => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: "image/png" }));
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    return [context.getImageData(0, 0, 1, 1).data[3], context.getImageData(32, 16, 1, 1).data[3]];
  }, output.bytes.toString("base64"));
  expect(alpha).toEqual([0, 255]);
  await threshold.press("ArrowRight");
  await expect(threshold).toHaveValue("45");
  await expect(page.getByText("Removal strength: 45 · Edge softness: 18", { exact: true })).toBeVisible();
  await expect(comparison).toHaveValue("99"); // refinement keeps the comparison position
  await expect(background).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Download PNG", exact: true })).toBeEnabled();
  await page.getByText("Download settings", { exact: true }).click();
  await page.getByRole("combobox", { name: "Output format", exact: true }).selectOption("image/jpeg");
  await page.getByRole("button", { name: "Convert result", exact: true }).click();
  const jpg = await downloadImage(page, "Download JPG");
  expect(jpg.filename).toBe("subject_no-bg.jpg");
  expect([...jpg.bytes.subarray(0, 3)]).toEqual([255, 216, 255]);
  await expect(page.getByRole("button", { name: "Download PNG", exact: true })).toHaveCount(0);
  await page.getByText("Output history", { exact: true }).click();
  const history = page.getByRole("region", { name: "Edit history", exact: true });
  await expect(history.getByRole("listitem")).toHaveCount(4);
  await history.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByRole("button", { name: "Download PNG", exact: true })).toBeEnabled();
  await expect(history.getByRole("listitem")).toHaveCount(4);
  expect(apiRequests).toEqual([]);
  await page.getByRole("button", { name: "Process Another", exact: true }).click();
  await expect(page.getByRole("button", { name: "Select image", exact: true })).toBeVisible();
  await expect(threshold).toHaveCount(0);
  await page.locator('input[type="file"]').setInputFiles({ name: "replacement.png", mimeType: "image/png", buffer: await makePng(page, 64, 32) });
  await expect(page.getByText("Removal strength: 44 · Edge softness: 18", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Download PNG", exact: true })).toBeEnabled();
});

test("upscale uses the existing API, displays actual output size and preserves the last successful result on retry failure", async ({ page }) => {
  const submitted: string[] = [];
  const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "x-locale,x-job-token,content-type", "access-control-allow-methods": "GET,POST,OPTIONS" };
  await page.addInitScript(() => Object.defineProperty(window, "EventSource", { value: undefined, configurable: true }));
  await page.goto("/upscale-image");
  const source = await makePng(page, 32, 16);
  const artifact = await makePng(page, 48, 24);
  const retriedArtifact = await makePng(page, 128, 64);
  await page.route("**/image-tools/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() === "OPTIONS") await route.fulfill({ status: 204, headers });
    else if (path.endsWith("/ai/super-resolution") && request.method() === "POST") {
      submitted.push(request.postData() ?? "");
      await route.fulfill({ json: { id: String(submitted.length) }, headers });
    } else if (path.endsWith("/artifacts/first.png")) {
      await route.fulfill({ contentType: "image/png", body: artifact, headers });
    } else if (path.endsWith("/artifacts/retried.png")) {
      await route.fulfill({ contentType: "image/png", body: retriedArtifact, headers });
    } else if (/\/jobs\/\d+$/.test(path)) {
      const id = path.split("/").pop();
      if (id === "2") await route.fulfill({ json: { id, status: "failed", progress: 20, error: "Mock upscale failure" }, headers });
      else await route.fulfill({ json: { id, status: "completed", progress: 100, output: { enhancedUrl: id === "1" ? "/image-tools/artifacts/first.png" : "/image-tools/artifacts/retried.png" } }, headers });
    } else await route.fulfill({ status: 404, headers });
  });
  await expect(page.getByText("Images are uploaded to the server for processing.", { exact: true })).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles({ name: "subject.png", mimeType: "image/png", buffer: source });
  await page.getByRole("button", { name: "2x", exact: true }).click();
  await page.getByRole("button", { name: /Portrait \(Face Enhance\)/ }).click();
  const estimate = page.getByText("Estimated output dimensions", { exact: true }).locator("..");
  await expect(estimate).toContainText("64 × 32 px");
  await page.getByRole("button", { name: "Upscale 2x", exact: true }).click();
  const outputSize = page.getByText("Output size", { exact: true }).locator("..");
  await expect(outputSize).toContainText("48 × 24 px");
  // Unequal-size split stays fitted; individual output uses its true dimensions.
  await expect(page.getByRole("button", { name: "Actual size", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Result", exact: true }).click();
  await page.getByRole("button", { name: "Actual size", exact: true }).click();
  await expect.poll(async () => Math.round((await page.getByRole("img", { name: "Result", exact: true }).boundingBox())!.width)).toBe(48);
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(page.getByRole("button", { name: "Actual size", exact: true })).toBeDisabled();
  expect(submitted[0]).toMatch(/name="scale"\r?\n\r?\n2/);
  expect(submitted[0]).toMatch(/name="faceEnhance"\r?\n\r?\ntrue/);
  const comparison = page.getByRole("slider", { name: "Before and after comparison", exact: true });
  await expect(comparison).toHaveValue("50");
  const customName = page.getByRole("textbox", { name: "File name (without extension)", exact: true });
  await customName.fill("kept.result");
  await page.getByRole("button", { name: "4x", exact: true }).click();
  await page.getByRole("button", { name: "Upscale 4x", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Mock upscale failure" })).toBeVisible();
  await expect(outputSize).toContainText("48 × 24 px");
  const old = await downloadImage(page, "Download Image");
  expect(old.filename).toBe("kept.result.png");
  await expect(customName).toHaveValue("kept.result");
  expect(old.bytes.equals(artifact)).toBe(true);
  await page.getByRole("button", { name: "Upscale 4x", exact: true }).click();
  await expect(outputSize).toContainText("128 × 64 px");
  await expect(page.getByRole("alert").filter({ hasText: "Mock upscale failure" })).toHaveCount(0);
  await expect(customName).toHaveValue("");
  const latest = await downloadImage(page, "Download Image");
  expect(latest.filename).toBe("subject_upscaled_4x.png");
  expect(latest.bytes.equals(retriedArtifact)).toBe(true);
  const history = page.getByRole("region", { name: "Edit history", exact: true });
  // Only successful outputs enter history; navigating must not submit a new job.
  await expect(history.getByRole("listitem")).toHaveCount(3);
  await history.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(outputSize).toContainText("48 × 24 px");
  expect((await downloadImage(page, "Download Image")).bytes.equals(artifact)).toBe(true);
  await history.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(outputSize).toContainText("128 × 64 px");
  expect((await downloadImage(page, "Download Image")).bytes.equals(retriedArtifact)).toBe(true);
  await page.getByRole("button", { name: "Processing queue", exact: true }).click();
  const queue = page.getByRole("dialog", { name: "Processing queue", exact: true });
  await expect(queue.getByRole("listitem")).toHaveCount(3);
  await expect(queue.getByText("Completed", { exact: true })).toHaveCount(2);
  await expect(queue.getByText("Failed", { exact: true })).toHaveCount(1);
  await expect(queue.getByRole("button", { name: /Cancel local task/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(queue).toHaveCount(0);
  expect(submitted).toHaveLength(3);
});
