import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import JSZip from "jszip";

async function fixture(page: Page, name: string) {
  const encoded = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 80; canvas.height = 40;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 80, 40);
    ctx.fillStyle = "#006386"; ctx.fillRect(20, 10, 40, 20);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  return { name, mimeType: "image/png", buffer: Buffer.from(encoded, "base64") };
}
async function dimensions(page: Page, bytes: Buffer, mime: string) {
  return page.evaluate(async ({ base64, mime }) => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(base64), c => c.charCodeAt(0))], { type: mime }));
    try { return [bitmap.width, bitmap.height]; } finally { bitmap.close(); }
  }, { base64: bytes.toString("base64"), mime });
}

test("local workflow reorders steps, processes a batch and exports actual JPEG ZIP without API", async ({ page }) => {
  const calls: string[] = [];
  await page.route("**/image-tools/**", route => { calls.push(route.request().url()); return route.abort(); });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/resize-image");
  await page.getByRole("link", { name: "Open Image Workflow", exact: true }).click();
  await expect(page).toHaveURL(/\/image-workflow$/);
  await page.locator('input[type="file"]').setInputFiles([await fixture(page, "first.png"), await fixture(page, "second.png")]);
  await page.getByRole("spinbutton", { name: "Maximum width (px)", exact: true }).fill("40");
  await page.getByRole("combobox", { name: "Output format", exact: true }).selectOption("jpg");
  await page.getByRole("button", { name: "Add step", exact: true }).click();
  await page.getByRole("button", { name: "Move step up 3", exact: true }).click();
  const steps = page.getByRole("combobox", { name: "Operation", exact: true });
  await expect(steps.nth(0)).toHaveValue("resize");
  await expect(steps.nth(1)).toHaveValue("metadata");
  await expect(steps.nth(2)).toHaveValue("convert");
  await page.getByRole("button", { name: "Run workflow", exact: true }).click();
  const results = page.getByRole("region", { name: "Workflow results" });
  await expect(results.getByText("Ready", { exact: true })).toHaveCount(2);
  await expect(results.getByText(/40 × 20 px/)).toHaveCount(2);
  await page.getByRole("textbox", { name: "File name prefix", exact: true }).fill("site");
  await page.getByRole("textbox", { name: "ZIP file name (without extension)", exact: true }).fill("assets");
  const pending = page.waitForEvent("download");
  await page.getByRole("region", { name: "Workflow actions" }).getByRole("button", { name: "Download All (ZIP)", exact: true }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe("assets.zip");
  const zip = await JSZip.loadAsync(await readFile((await download.path())!));
  expect(Object.keys(zip.files).sort()).toEqual(["site_first_workflow.jpg", "site_second_workflow.jpg"]);
  for (const name of Object.keys(zip.files)) {
    const bytes = await zip.file(name)!.async("nodebuffer");
    expect([...bytes.subarray(0, 3)]).toEqual([255, 216, 255]);
    expect(await dimensions(page, bytes, "image/jpeg")).toEqual([40, 20]);
  }
  expect(calls).toEqual([]);
  await test.info().attach("workflow-mobile", { body: await page.screenshot(), contentType: "image/png" });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole("spinbutton", { name: "Maximum width (px)", exact: true }).fill("20");
  await expect(page.getByRole("region", { name: "Workflow actions" }).getByRole("button", { name: "Download All (ZIP)" })).toHaveCount(0);
  await expect(results.getByText("Waiting", { exact: true })).toHaveCount(2);
});

test("local workflow isolates a corrupt image and saves only validated settings across reload", async ({ page }) => {
  await page.goto("/image-workflow");
  const width = page.getByRole("spinbutton", { name: "Maximum width (px)", exact: true });
  await expect(width).toBeEnabled();
  await width.fill("32");
  await expect(width).toHaveValue("32");
  await page.getByRole("combobox", { name: "Output format", exact: true }).selectOption("png");
  await expect(width).toHaveValue("32");
  await page.getByRole("button", { name: "Save preset", exact: true }).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("optimges.workflow.v1")!))).toEqual([{ kind: "resize", width: 32 }, { kind: "convert", format: "png", quality: 85 }]);
  await page.reload();
  await page.getByRole("button", { name: "Load preset", exact: true }).click();
  await expect(page.getByRole("spinbutton", { name: "Maximum width (px)", exact: true })).toHaveValue("32");
  await expect(page.getByRole("combobox", { name: "Output format", exact: true })).toHaveValue("png");
  await page.locator('input[type="file"]').setInputFiles([{ name: "broken.png", mimeType: "image/png", buffer: Buffer.from("invalid image") }, await fixture(page, "valid.png")]);
  await page.getByRole("button", { name: "Run workflow", exact: true }).click();
  const results = page.getByRole("region", { name: "Workflow results" });
  await expect(results.getByText("Failed — check format, dimensions or browser support.", { exact: true })).toBeVisible();
  await expect(results.getByText("Ready", { exact: true })).toBeVisible();
  const pending = page.waitForEvent("download");
  await page.getByRole("region", { name: "Workflow actions" }).getByRole("button", { name: "Download Image", exact: true }).click();
  const output = await pending;
  expect(output.suggestedFilename()).toBe("valid_workflow.png");
  const bytes = await readFile((await output.path())!);
  expect([...bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  expect(await dimensions(page, bytes, "image/png")).toEqual([32, 16]);
  await page.evaluate(() => localStorage.setItem("optimges.workflow.v1", JSON.stringify([{ kind: "resize", width: 99999 }])));
  await page.getByRole("button", { name: "Load preset", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "No valid saved preset." })).toBeVisible();
  await expect(page.getByRole("region", { name: "Workflow actions" }).getByRole("button", { name: "Download Image", exact: true })).toBeEnabled();
  await expect(page.getByRole("spinbutton", { name: "Maximum width (px)", exact: true })).toHaveValue("32");
});

for (const [locale, heading, operation, run] of [
  ["vi", "Quy trình xử lý ảnh", "Thao tác", "Chạy quy trình"],
  ["de", "Bild-Workflow", "Vorgang", "Workflow starten"],
]) {
  test("localized workflow controls: " + locale, async ({ page }) => {
    await page.goto("/" + locale + "/image-workflow");
    await expect(page.getByRole("heading", { level: 1, name: heading, exact: true })).toBeVisible();
    await expect(page.getByRole("combobox", { name: operation, exact: true })).toHaveCount(2);
    await expect(page.getByRole("button", { name: run, exact: true })).toBeDisabled();
  });
}
