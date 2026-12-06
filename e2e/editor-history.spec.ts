import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

async function upload(page: Page, name: string) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 320; canvas.height = 160;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 320, 160);
    ctx.fillStyle = "#006386"; ctx.fillRect(80, 40, 160, 80);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.locator('input[type="file"]').setInputFiles({ name, mimeType: "image/png", buffer: Buffer.from(base64, "base64") });
}

async function download(page: Page) {
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download Image", exact: true }).click();
  const result = await pending;
  return { name: result.suggestedFilename(), bytes: await readFile((await result.path())!) };
}

test("editor history restores exact outputs, supports redo and branches after undo", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/resize-image");
  await upload(page, "landscape.png");
  const width = page.getByRole("spinbutton", { name: "Width", exact: true });
  const resize = page.getByRole("button", { name: "Resize Image", exact: true });
  const history = page.getByRole("region", { name: "Edit history", exact: true });
  const undo = history.getByRole("button", { name: "Undo", exact: true });
  const redo = history.getByRole("button", { name: "Redo", exact: true });
  await expect(width).toHaveValue("320");
  await expect(undo).toBeDisabled();
  await width.fill("160");
  await resize.click();
  await expect(history.getByRole("button", { name: /^Version 1 ·/ })).toBeVisible();
  const first = await download(page);
  expect(first.name).toBe("landscape_160x80.png");
  await page.getByRole("button", { name: "Edit again", exact: true }).click();
  await width.fill("80");
  await resize.click();
  await expect(history.getByRole("button", { name: /^Version 3 ·/ })).toBeVisible();
  const second = await download(page);
  expect(second.name).toBe("landscape_80x40.png");
  await undo.click();
  await expect(width).toHaveValue("80"); // The draft setting is intentionally not rewound.
  await undo.click();
  expect((await download(page)).bytes.equals(first.bytes)).toBe(true);
  await redo.click();
  await expect(resize).toBeVisible();
  await redo.click();
  expect((await download(page)).bytes.equals(second.bytes)).toBe(true);
  await expect(redo).toBeDisabled();
  await history.getByRole("button", { name: /^Version 1 ·/ }).click();
  await history.getByRole("button", { name: "Restore original", exact: true }).click();
  await expect(history.getByRole("button", { name: /^Version 3 ·/ })).toHaveCount(0);
  await expect(redo).toBeDisabled();
  await width.fill("100");
  await resize.click();
  await expect(history.getByRole("button", { name: /^Version 5 ·/ })).toBeVisible();
  const latest = await download(page);
  expect([latest.bytes.readUInt32BE(16), latest.bytes.readUInt32BE(20)]).toEqual([100, 50]);
  await test.info().attach("editor-history-mobile", { body: await page.screenshot(), contentType: "image/png" });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await upload(page, "replacement.png");
  await expect(width).toHaveValue("320");
  await expect(history.getByRole("listitem")).toHaveCount(1);
  await expect(undo).toBeDisabled();
  await expect(redo).toBeDisabled();
});

for (const [locale, title, undo, redo, original] of [
  ["vi", "Lịch sử chỉnh sửa", "Hoàn tác", "Làm lại", "Khôi phục ảnh gốc"],
  ["de", "Bearbeitungsverlauf", "Rückgängig", "Wiederholen", "Original wiederherstellen"],
]) {
  test("localized editor history controls: " + locale, async ({ page }) => {
    await page.goto("/" + locale + "/resize-image");
    await upload(page, "local.png");
    const panel = page.getByRole("region", { name: title, exact: true });
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("button", { name: undo, exact: true })).toBeDisabled();
    await expect(panel.getByRole("button", { name: redo, exact: true })).toBeDisabled();
    await expect(panel.getByRole("button", { name: original, exact: true })).toBeDisabled();
  });
}


test("settings undo/redo restores resize dimensions and lock atomically without processing", async ({ page }) => {
  await page.goto("/resize-image");
  await upload(page, "draft.png");
  const width = page.getByRole("spinbutton", { name: "Width", exact: true });
  const height = page.getByRole("spinbutton", { name: "Height", exact: true });
  const controls = page.getByRole("group", { name: "Settings history" });
  await expect(width).toHaveValue("320");
  await width.fill("160");
  await height.focus();
  await expect(height).toHaveValue("80");
  await controls.getByRole("button", { name: "Undo settings" }).click();
  await expect(width).toHaveValue("320");
  await expect(height).toHaveValue("160");
  await controls.getByRole("button", { name: "Redo settings" }).click();
  await expect(width).toHaveValue("160");
  await page.getByRole("button", { name: "Lock aspect ratio" }).click();
  await controls.getByRole("button", { name: "Undo settings" }).click();
  await expect(page.getByRole("button", { name: "Lock aspect ratio" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("region", { name: "Edit history" }).getByRole("listitem")).toHaveCount(1);
  await upload(page, "new.png");
  await expect(controls.getByRole("button", { name: "Undo settings" })).toBeDisabled();
});

test("crop settings undo and redo restore aspect ratio and crop area", async ({ page }) => {
  await page.goto("/crop-image");
  await upload(page, "crop.png");
  const controls = page.getByRole("group", { name: "Settings history" });
  const square = page.getByRole("button", { name: "1:1", exact: true });
  await expect(controls).toBeVisible();
  await square.click();
  await expect(square).toHaveAttribute("aria-pressed", "true");
  await controls.getByRole("button", { name: "Undo settings" }).click();
  await expect(page.getByRole("button", { name: "Free", exact: true })).toHaveAttribute("aria-pressed", "true");
  await controls.getByRole("button", { name: "Redo settings" }).click();
  await expect(square).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("160 × 160 px", { exact: true })).toBeVisible();
});
