import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVR4nGP4z8DQgA8zjAwFAJKHX8FJV0QtAAAAAElFTkSuQmCC";
const image = (name: string) => ({ name, mimeType: "image/png", buffer: Buffer.from(PNG, "base64") });

test("native picker opens from the select button and keeps the previous preview after a rejected replacement", async ({ page }) => {
  // Keep interception enabled for the entire picker sequence. A one-shot
  // waitForEvent listener alone toggles browser interception between opens.
  let chooserEvents = 0;
  page.on("filechooser", () => { chooserEvents++; });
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
  await expect(page.locator('input[type="file"]')).toHaveValue("");

  const nextPromise = page.waitForEvent("filechooser");
  await replace.click();
  await (await nextPromise).setFiles(image("second.png"));
  await expect(page.getByRole("img", { name: "second.png", exact: true })).toBeVisible();
  await expect(page.getByRole("img", { name: "first.png", exact: true })).toHaveCount(0);
  await expect(page.getByRole("alert").filter({ hasText: "Unsupported format" })).toHaveCount(0);
  expect(chooserEvents).toBe(3);
});

test("pastes a synthetic image into the focused uploader at a mobile viewport and downloads the resized result", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/resize-image");
  const select = page.getByRole("button", { name: "Select image", exact: true });
  await expect(select).toBeVisible();
  await expect(select).toBeEnabled();
  await select.focus();
  await expect(select).toBeFocused();
  const paste = await select.evaluate((element, png) => {
    const data = new DataTransfer();
    const file = new File([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], "clipboard.png", { type: "image/png" });
    data.items.add(file);
    const event = new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data });
    const constructorFiles = Array.from(event.clipboardData?.files ?? [], (entry) => ({
      name: entry.name, type: entry.type, size: entry.size,
    }));
    // Gecko can discard constructor-supplied clipboard data in synthetic events
    // (Mozilla bug 2027025). Supply the fixture explicitly only when necessary.
    // This is a test-only shim, not a substitute for native OS clipboard testing.
    const supplied = constructorFiles[0];
    const needsShim = constructorFiles.length !== 1 || supplied.name !== file.name
      || supplied.type !== file.type || supplied.size !== file.size;
    if (needsShim) {
      Object.defineProperty(event, "clipboardData", { value: data });
    }
    const dispatchedFiles = Array.from(event.clipboardData?.files ?? [], (entry) => ({
      name: entry.name, type: entry.type, size: entry.size,
    }));
    element.dispatchEvent(event);
    return { constructorFiles, needsShim, dispatchedFiles, handled: event.defaultPrevented };
  }, PNG);
  await test.info().attach("synthetic-clipboard-diagnostics", {
    body: JSON.stringify(paste, null, 2),
    contentType: "application/json",
  });
  expect(paste.dispatchedFiles).toEqual([{ name: "clipboard.png", type: "image/png", size: Buffer.from(PNG, "base64").length }]);
  expect(paste.handled).toBe(true);
  await expect(page.getByRole("img", { name: "clipboard.png", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Resize Image", exact: true })).toBeEnabled();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole("button", { name: "Resize Image", exact: true }).click();
  const download = page.getByRole("button", { name: "Download Image", exact: true });
  await expect(download).toBeVisible();
  const promise = page.waitForEvent("download");
  await download.click();
  const result = await promise;
  expect(result.suggestedFilename()).toBe("clipboard_8x8.png");
  const bytes = await readFile((await result.path())!);
  expect(bytes.subarray(0, 8).equals(Buffer.from(PNG, "base64").subarray(0, 8))).toBe(true);
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([8, 8]);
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
  await expect(page.getByRole("button", { name: "Select image", exact: true })).toBeEnabled();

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


test.describe("native picker repeated selection", () => {
  // A stress failure must remain visible, not be hidden by the suite retry.
  test.describe.configure({ retries: 0 });

  test("reopens native picker repeatedly after rejection and accepts same-file reselection", async ({ page }) => {
    test.setTimeout(90_000);
    // Keep the native chooser interception subscribed across all 12 opens.
    // Still require each actual filechooser event, with zero test retries.
    let chooserEvents = 0;
    page.on("filechooser", () => { chooserEvents++; });
    await page.addInitScript(() => {
      const records: Array<Record<string, unknown>> = [];
      Object.defineProperty(window, "__pickerAudit", { value: records });
      for (const type of ["click", "change", "cancel"]) {
        document.addEventListener(type, event => {
          const target = event.target;
          if (!(target instanceof Element)) return;
          const input = target instanceof HTMLInputElement && target.type === "file" ? target : null;
          const button = target.closest("button");
          if (!input && !button) return;
          records.push({
            type: event.type,
            target: input ? "file-input" : "button",
            trusted: event.isTrusted,
            disabled: input?.disabled ?? (button instanceof HTMLButtonElement ? button.disabled : false),
            fileCount: input?.files?.length ?? null,
            detail: event instanceof MouseEvent ? event.detail : null,
            userActivation: navigator.userActivation?.isActive ?? null,
            at: Math.round(performance.now()),
          });
          if (records.length > 100) records.shift();
        }, true);
      }
    });
    try {
      await page.goto("/resize-image");
      const input = page.locator('input[type="file"]');
      const select = page.getByRole("button", { name: "Select image", exact: true });
      const replace = page.getByRole("button", { name: "Select different image", exact: true });
      const error = page.getByRole("alert").filter({ hasText: "Unsupported format" });
      const preview = page.getByRole("img", { name: "repeat.png", exact: true });
      await expect(select).toBeEnabled();
      const initial = await Promise.all([page.waitForEvent("filechooser", { timeout: 8000 }), select.press("Space")]);
      await initial[0].setFiles(image("repeat.png"));
      await expect(preview).toBeVisible();
      await expect(page.getByRole("button", { name: "Resize Image", exact: true })).toBeEnabled();
      await expect(input).toHaveValue("");
      for (let i = 0; i < 5; i++) {
        const invalid = await Promise.all([page.waitForEvent("filechooser", { timeout: 8000 }), replace.click()]);
        await invalid[0].setFiles({ name: "rejected.txt", mimeType: "text/plain", buffer: Buffer.from("invalid") });
        await expect(error).toBeVisible();
        await expect(preview).toBeVisible();
        await expect(input).toHaveValue("");
        // Actual native picker event every time, including the same filename.
        const valid = await Promise.all([page.waitForEvent("filechooser", { timeout: 8000 }), i % 2 === 0 ? replace.press("Enter") : replace.click()]);
        await valid[0].setFiles(image("repeat.png"));
        await expect(error).toHaveCount(0);
        await expect(preview).toBeVisible();
        await expect(input).toHaveValue("");
        await expect(page.getByRole("button", { name: "Resize Image", exact: true })).toBeEnabled();
      }
      // Simulated empty selection, not a manual OS dialog cancellation.
      const empty = await Promise.all([page.waitForEvent("filechooser", { timeout: 8000 }), replace.click()]);
      await empty[0].setFiles([]);
      await expect(preview).toBeVisible();
      await expect(input).toHaveValue("");
      await expect(error).toHaveCount(0);
      expect(chooserEvents).toBe(12);
    } finally {
      const events = await page.evaluate(() => Reflect.get(window, "__pickerAudit") ?? []);
      await test.info().attach("native-picker-event-diagnostics", { body: JSON.stringify({ chooserEvents, events }, null, 2), contentType: "application/json" });
    }
  });
});
