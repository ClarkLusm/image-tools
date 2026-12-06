import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import JSZip from "jszip";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVR4nGP4z8DQgA8zjAwFAJKHX8FJV0QtAAAAAElFTkSuQmCC", "base64");
const image = (name: string) => ({ name, mimeType: "image/png", buffer: PNG });

async function download(page: Page, label: string) {
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: label, exact: true }).click();
  const result = await pending;
  return { name: result.suggestedFilename(), bytes: await readFile((await result.path())!) };
}

test("single export name is sanitized, preserves actual bytes and resets for a new result", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/resize-image");
  await page.locator('input[type="file"]').setInputFiles(image("photo.v2.png"));
  await expect(page.getByRole("spinbutton", { name: "Width", exact: true })).toHaveValue("8");
  await page.getByRole("button", { name: "Resize Image", exact: true }).click();
  const field = page.getByRole("textbox", { name: "File name (without extension)", exact: true });
  await expect(field).toHaveAttribute("placeholder", "photo.v2_8x8");
  const original = await download(page, "Download Image");
  expect(original.name).toBe("photo.v2_8x8.png");
  await field.fill("../web:photo.v3");
  await expect(page.getByText("Download as: -web-photo.v3.png", { exact: true })).toBeVisible();
  const renamed = await download(page, "Download Image");
  expect(renamed.name).toBe("-web-photo.v3.png");
  expect(renamed.bytes.equals(original.bytes)).toBe(true);
  expect([...renamed.bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  await test.info().attach("single-export-mobile", { body: await page.screenshot(), contentType: "image/png" });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole("button", { name: "Reset file name", exact: true }).click();
  await expect(field).toHaveValue("");
  await field.fill("old-draft");
  await page.getByRole("button", { name: "Edit again", exact: true }).click();
  await page.getByRole("button", { name: "Resize Image", exact: true }).click();
  await expect(field).toHaveValue("");
  await expect(field).toHaveAttribute("placeholder", "photo.v2_8x8");
});

test("batch prefix and ZIP name apply to actual local JPG outputs without collisions", async ({ page }) => {
  await page.goto("/convert-to-jpg");
  await page.locator('input[type="file"]').setInputFiles([image("first.png"), image("FIRST.png")]);
  const region = page.getByRole("region", { name: "Your images", exact: true });
  await expect(region.getByText("Ready", { exact: true })).toHaveCount(2);
  const prefix = page.getByRole("textbox", { name: "File name prefix", exact: true });
  await prefix.fill("site");
  await page.getByRole("textbox", { name: "ZIP file name (without extension)", exact: true }).fill("assets.v2");
  await expect(region.getByText("Export: site_first.jpg · image/jpeg", { exact: true })).toBeVisible();
  const one = await download(page, "Download first.png");
  expect(one.name).toBe("site_first.jpg");
  const archive = await download(page, "Download All (ZIP)");
  expect(archive.name).toBe("assets.v2.zip");
  const zip = await JSZip.loadAsync(archive.bytes);
  expect(Object.keys(zip.files).sort()).toEqual(["site_FIRST (2).jpg", "site_first.jpg"]);
  expect((await zip.file("site_first.jpg")!.async("nodebuffer")).equals(one.bytes)).toBe(true);
  expect([...(await zip.file("site_FIRST (2).jpg")!.async("uint8array")).slice(0, 3)]).toEqual([255, 216, 255]);
  await test.info().attach("batch-export-desktop", { body: await page.screenshot(), contentType: "image/png" });
  await page.getByRole("button", { name: "Clear list", exact: true }).click();
  await page.locator('input[type="file"]').setInputFiles(image("next.png"));
  await expect(region.getByText("Ready", { exact: true })).toBeVisible();
  await expect(prefix).toHaveValue("");
  expect((await download(page, "Download Image")).name).toBe("next.jpg");
});

for (const [locale, label, prefixLabel, zipLabel] of [
  ["vi", "Cài đặt xuất hàng loạt", "Tiền tố tên tệp", "Tên ZIP (không gồm đuôi)"],
  ["de", "Stapelexporteinstellungen", "Dateinamenspräfix", "ZIP-Dateiname (ohne Endung)"],
]) {
  test("localized batch export controls: " + locale, async ({ page }) => {
    await page.goto("/" + locale + "/convert-to-jpg");
    await page.locator('input[type="file"]').setInputFiles([image("a.png"), image("b.png")]);
    const panel = page.getByRole("region", { name: label, exact: true });
    await expect(panel).toBeVisible();
    await panel.getByRole("textbox", { name: prefixLabel, exact: true }).fill("local");
    await panel.getByRole("textbox", { name: zipLabel, exact: true }).fill("local-archive");
    await expect(panel.getByText("ZIP: local-archive.zip", { exact: true })).toBeVisible();
  });
}


test("editor converts the actual result locally and keeps prior bytes in history", async ({ page }) => {
  await page.goto("/resize-image");
  await page.locator('input[type="file"]').setInputFiles(image("format.png"));
  await expect(page.getByRole("spinbutton", { name: "Width", exact: true })).toHaveValue("8");
  await page.getByRole("button", { name: "Resize Image", exact: true }).click();
  const original = await download(page, "Download Image");
  await page.getByRole("combobox", { name: "Output format", exact: true }).selectOption("image/jpeg");
  await page.getByRole("button", { name: "Convert result", exact: true }).click();
  await expect(page.getByText("Download as: format_8x8.jpg", { exact: true })).toBeVisible();
  const jpg = await download(page, "Download Image");
  expect(jpg.name).toBe("format_8x8.jpg");
  expect([...jpg.bytes.subarray(0, 3)]).toEqual([255, 216, 255]);
  await page.getByRole("region", { name: "Edit history" }).getByRole("button", { name: "Undo", exact: true }).click();
  expect((await download(page, "Download Image")).bytes.equals(original.bytes)).toBe(true);
});
