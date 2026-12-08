import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

async function upload(page: Page, name: string, width: number, height: number) {
  const base64 = await page.evaluate(({ width, height }) => {
    const canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#006386"; ctx.fillRect(width / 4, height / 4, width / 2, height / 2);
    return canvas.toDataURL("image/png").split(",")[1];
  }, { width, height });
  await page.locator('input[type="file"]').setInputFiles({ name, mimeType: "image/png", buffer: Buffer.from(base64, "base64") });
}

test("preview zoom, pan and expanded dialog never change resize export geometry", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/resize-image");
  await upload(page, "wide.png", 800, 400);
  const width = page.getByRole("spinbutton", { name: "Width", exact: true });
  await expect(width).toHaveValue("800");
  const controls = page.getByRole("group", { name: "Preview zoom controls" });
  const fit = controls.getByRole("button", { name: "Fit", exact: true });
  const actual = controls.getByRole("button", { name: "Actual size", exact: true });
  const viewport = page.getByRole("region", { name: "Scrollable image preview" });
  const frame = viewport.locator("[data-preview-frame]");
  await expect(fit).toHaveAttribute("aria-pressed", "true");
  await actual.click();
  await expect(actual).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => Math.round((await frame.boundingBox())!.width)).toBe(800);
  await expect.poll(() => viewport.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
  await viewport.focus();
  await viewport.press("ArrowRight");
  await expect.poll(() => viewport.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
  // Mouse panning uses real pointer events; set a deterministic starting scroll.
  await viewport.evaluate(el => { el.scrollLeft = 0; });
  await viewport.scrollIntoViewIfNeeded();
  const box = (await viewport.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.7, box.y + Math.min(80, box.height / 2));
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.3, box.y + Math.min(80, box.height / 2), { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => viewport.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
  await controls.getByRole("button", { name: "Zoom in", exact: true }).click();
  await expect.poll(async () => Math.round((await frame.boundingBox())!.width)).toBe(1000);
  await controls.getByRole("button", { name: "Undo zoom", exact: true }).click();
  await expect.poll(async () => Math.round((await frame.boundingBox())!.width)).toBe(800);
  await controls.getByRole("button", { name: "Redo zoom", exact: true }).click();
  await expect.poll(async () => Math.round((await frame.boundingBox())!.width)).toBe(1000);
  const expand = page.getByRole("button", { name: "Expand preview", exact: true });
  await expand.click();
  const dialog = page.getByRole("dialog", { name: "Image preview", exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("status")).toHaveText("125%");
  await test.info().attach("expanded-preview-mobile", { body: await dialog.screenshot(), contentType: "image/png" });
  await dialog.getByRole("button", { name: "Fit", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(expand).toBeFocused();
  await expect(fit).toHaveAttribute("aria-pressed", "true");
  await test.info().attach("preview-fit-mobile", { body: await page.screenshot(), contentType: "image/png" });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(width).toHaveValue("800");
  await width.fill("400");
  await page.getByRole("button", { name: "Resize Image", exact: true }).click();
  await expect(page.getByRole("img", { name: "Output preview", exact: true })).toBeVisible();
  await expect(fit).toHaveAttribute("aria-pressed", "true");
  await actual.click();
  await expect.poll(async () => Math.round((await frame.boundingBox())!.width)).toBe(400);
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download Image", exact: true }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe("wide_400x200.png");
  const bytes = await readFile((await download.path())!);
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([400, 200]);
  await page.getByRole("button", { name: "Edit again", exact: true }).click();
  await expect(fit).toHaveAttribute("aria-pressed", "true");
  await upload(page, "replacement.png", 120, 60);
  await expect(width).toHaveValue("120");
  await expect(fit).toHaveAttribute("aria-pressed", "true");
});

test("comparison zoom preserves split position and source/result alignment", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/remove-background");
  await upload(page, "subject.png", 320, 160);
  await expect(page.getByRole("button", { name: "Download PNG", exact: true })).toBeEnabled();
  const slider = page.getByRole("slider", { name: "Before and after comparison" });
  await expect(slider).toHaveValue("50");
  await slider.press("End");
  await page.getByRole("button", { name: "Actual size", exact: true }).click();
  await page.getByRole("button", { name: "Zoom in", exact: true }).click();
  const before = page.getByRole("img", { name: "Original", exact: true });
  const after = page.getByRole("img", { name: "Result", exact: true });
  await expect.poll(async () => Math.round((await before.boundingBox())!.width)).toBe(400);
  await expect.poll(async () => Math.round((await after.boundingBox())!.width)).toBe(400);
  await expect(slider).toHaveValue("100");
  await page.getByRole("button", { name: "Original", exact: true }).click();
  await expect(after).toHaveCount(0);
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(slider).toHaveValue("100");
  await expect(page.getByRole("button", { name: "Fit", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Process Another", exact: true }).click();
  await expect(page.getByRole("group", { name: "Preview zoom controls" })).toHaveCount(0);
});

for (const [locale, group, actual, expand, close] of [
  ["vi", "Điều khiển thu phóng", "Kích thước thực", "Mở rộng xem trước", "Đóng xem trước mở rộng"],
  ["de", "Vorschau-Zoomsteuerung", "Originalgröße", "Vorschau vergrößern", "Vergrößerte Vorschau schließen"],
]) {
  test("localized preview controls and dialog close: " + locale, async ({ page }) => {
    await page.goto("/" + locale + "/resize-image");
    await upload(page, "local.png", 80, 40);
    await expect(page.getByRole("group", { name: group, exact: true })).toBeVisible();
    await page.getByRole("button", { name: actual, exact: true }).click();
    await page.getByRole("button", { name: expand, exact: true }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: close, exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("button", { name: expand, exact: true })).toBeFocused();
  });
}
