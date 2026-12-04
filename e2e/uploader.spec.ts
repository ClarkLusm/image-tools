import { expect, test } from "@playwright/test";

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVR4nGP4z8DQgA8zjAwFAJKHX8FJV0QtAAAAAElFTkSuQmCC";
const image = (name: string) => ({ name, mimeType: "image/png", buffer: Buffer.from(PNG, "base64") });

test("native picker opens from the select button and keeps the previous preview after a rejected replacement", async ({ page }) => {
  await page.goto("/resize-image");
  const select = page.getByRole("button", { name: "Select image", exact: true });
  await expect(select).toHaveCount(1);
  await expect(select).toBeVisible();
  await expect(select).toBeEnabled();
  await expect(page.locator('input[type="file"]')).toHaveAttribute("aria-hidden", "true");
  // Keyboard interaction also exercises the actual native file picker.
  const chooserPromise = page.waitForEvent("filechooser");
  await select.press("Enter");
  const chooser = await chooserPromise;
  await chooser.setFiles(image("first.png"));
  await expect(page.getByRole("img", { name: "first.png", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Resize Image", exact: true })).toBeEnabled();

  const replace = page.getByRole("button", { name: "Select different image", exact: true });
  const replacementPromise = page.waitForEvent("filechooser");
  await replace.click();
  const replacement = await replacementPromise;
  await replacement.setFiles({ name: "invalid.txt", mimeType: "text/plain", buffer: Buffer.from("invalid") });
  await expect(page.getByRole("alert").filter({ hasText: "Unsupported format" })).toBeVisible();
  await expect(page.getByRole("img", { name: "first.png", exact: true })).toBeVisible();

  const nextPromise = page.waitForEvent("filechooser");
  await replace.click();
  await (await nextPromise).setFiles(image("second.png"));
  await expect(page.getByRole("img", { name: "second.png", exact: true })).toBeVisible();
  await expect(page.getByRole("img", { name: "first.png", exact: true })).toHaveCount(0);
  await expect(page.getByRole("alert").filter({ hasText: "Unsupported format" })).toHaveCount(0);
});

test("pastes an image into the focused uploader on mobile and downloads the resized result", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/resize-image");
  const select = page.getByRole("button", { name: "Select image", exact: true });
  await expect(select).toBeVisible();
  await select.focus();
  await select.evaluate((element, png) => {
    const data = new DataTransfer();
    data.items.add(new File([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], "clipboard.png", { type: "image/png" }));
    element.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data }));
  }, PNG);
  await expect(page.getByRole("img", { name: "clipboard.png", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Resize Image", exact: true })).toBeEnabled();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole("button", { name: "Resize Image", exact: true }).click();
  const download = page.getByRole("button", { name: "Download Image", exact: true });
  await expect(download).toBeVisible();
  const promise = page.waitForEvent("download");
  await download.click();
  expect((await promise).suggestedFilename()).toBe("clipboard_8x8.png");
});

test("upload CTA and processing disclosure are localized", async ({ page }) => {
  await page.goto("/vi/compress-image");
  await expect(page.getByRole("button", { name: "Chọn ảnh", exact: true })).toBeVisible();
  await expect(page.getByText("Ảnh được gửi đến máy chủ để xử lý.", { exact: true })).toBeVisible();
  await expect(page.getByText("Tổng tối đa 50 MB", { exact: true })).toBeVisible();
  await page.goto("/de/resize-image");
  await expect(page.getByRole("button", { name: "Bild auswählen", exact: true })).toBeVisible();
  await expect(page.getByText("Die Bildverarbeitung erfolgt auf deinem Gerät.", { exact: true })).toBeVisible();
});

// Synthetic DOM drag/drop tests the browser event and validation paths, not OS file dragging.
test("drag and drop rejects unsupported files and accepts a valid image", async ({ page }) => {
  await page.goto("/resize-image");
  const dropzone = page.getByRole("group", { name: "Select image", exact: true });
  await expect(dropzone).toBeVisible();

  async function drop(name: string, mimeType: string, base64: string) {
    await dropzone.evaluate((element, file) => {
      const data = new DataTransfer();
      const bytes = Uint8Array.from(atob(file.base64), (char) => char.charCodeAt(0));
      data.items.add(new File([bytes], file.name, { type: file.mimeType }));
      element.dispatchEvent(new DragEvent("drop", {
        bubbles: true,
        cancelable: true,
        dataTransfer: data,
      }));
    }, { name, mimeType, base64 });
  }

  await drop("invalid.txt", "text/plain", "aW52YWxpZA==");
  const error = page.getByRole("alert").filter({ hasText: "Unsupported format" });
  await expect(error).toBeVisible();
  await expect(page.getByRole("button", { name: "Select image", exact: true })).toBeVisible();
  await drop("dropped.png", "image/png", PNG);
  await expect(page.getByRole("img", { name: "dropped.png", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Resize Image", exact: true })).toBeEnabled();
  await expect(error).toHaveCount(0);
});
