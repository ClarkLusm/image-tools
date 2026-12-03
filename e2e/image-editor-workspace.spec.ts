import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

async function selectLandscape(page: Page) {
  const data = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 160;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#006386";
    context.fillRect(0, 0, 320, 160);
    context.fillStyle = "#f1f5f9";
    context.fillRect(80, 0, 160, 160);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.locator('input[type="file"]').setInputFiles({ name: "landscape.png", mimeType: "image/png", buffer: Buffer.from(data, "base64") });
}

async function downloadImage(page: Page, name: string) {
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name, exact: true }).click();
  const result = await pending;
  const bytes = await readFile((await result.path()) as string);
  return { filename: result.suggestedFilename(), bytes };
}

test("resize locks ratio, validates dimensions, exports real pixels and allows editing again", async ({ page }) => {
  await page.goto("/resize-image");
  await selectLandscape(page);
  const width = page.getByRole("spinbutton", { name: "Width", exact: true });
  const height = page.getByRole("spinbutton", { name: "Height", exact: true });
  const resize = page.getByRole("button", { name: "Resize Image", exact: true });
  await expect(width).toHaveValue("320");
  await expect(height).toHaveValue("160");
  await width.fill("0");
  await expect(resize).toBeDisabled();
  await width.fill("160");
  await expect(height).toHaveValue("80");
  const lock = page.getByRole("button", { name: "Lock aspect ratio", exact: true });
  await expect(lock).toHaveAttribute("aria-pressed", "true");
  await lock.click();
  await height.fill("100");
  await expect(width).toHaveValue("160");
  await resize.click();
  await expect(page.getByRole("img", { name: "Output preview", exact: true })).toBeVisible();
  const exported = await downloadImage(page, "Download Image");
  expect(exported.filename).toBe("landscape_160x100.png");
  expect([exported.bytes.readUInt32BE(16), exported.bytes.readUInt32BE(20)]).toEqual([160, 100]);
  await page.getByRole("button", { name: "Edit again", exact: true }).click();
  await expect(width).toHaveValue("160");
  await expect(height).toHaveValue("100");
  await page.getByRole("button", { name: "Reset dimensions", exact: true }).click();
  await expect(width).toHaveValue("320");
  await expect(height).toHaveValue("160");
});

test("crop exports source-pixel dimensions after changing viewport", async ({ page }) => {
  await page.goto("/crop-image");
  await selectLandscape(page);
  const square = page.getByRole("button", { name: "1:1", exact: true });
  await expect(square).toBeEnabled();
  await square.click();
  await expect(square).toHaveAttribute("aria-pressed", "true");
  const area = page.getByText("Crop area", { exact: true }).locator("..");
  await expect(area).toContainText("160 × 160 px");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(area).toContainText("160 × 160 px");
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole("button", { name: "Crop Image", exact: true }).click();
  const exported = await downloadImage(page, "Download Cropped Image");
  expect(exported.filename).toBe("landscape_crop.png");
  expect([exported.bytes.readUInt32BE(16), exported.bytes.readUInt32BE(20)]).toEqual([160, 160]);
  await page.getByRole("button", { name: "Adjust Crop Again", exact: true }).click();
  await expect(area).toContainText("160 × 160 px");
  await expect(square).toHaveAttribute("aria-pressed", "true");
});

test("Instagram preset exports the selected dimensions and actual JPEG extension", async ({ page }) => {
  const apiRequests: string[] = [];
  page.on("request", (request) => { if (request.url().includes("/image-tools/")) apiRequests.push(request.url()); });
  await page.goto("/resize-instagram");
  await selectLandscape(page);
  const square = page.getByRole("button", { name: /Square.*1080/ });
  await square.click();
  await expect(square).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("checkbox", { name: /Instagram Optimization Engine/ })).toBeChecked();
  await page.getByRole("button", { name: "Resize Image", exact: true }).click();
  const exported = await downloadImage(page, "Download Image");
  expect(exported.filename).toBe("landscape_1080x1080.jpg");
  expect([...exported.bytes.subarray(0, 3)]).toEqual([255, 216, 255]);
  const dimensions = await page.evaluate(async (base64) => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))], { type: "image/jpeg" }));
    const result = [bitmap.width, bitmap.height];
    bitmap.close();
    return result;
  }, exported.bytes.toString("base64"));
  expect(dimensions).toEqual([1080, 1080]);
  expect(apiRequests).toEqual([]);
});
