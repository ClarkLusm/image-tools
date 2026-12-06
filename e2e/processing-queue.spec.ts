import { expect, test } from "@playwright/test";

declare global {
  interface Window { __queueDecode?: { started: boolean; release?: () => void } }
}
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVR4nGP4z8DQgA8zjAwFAJKHX8FJV0QtAAAAAElFTkSuQmCC", "base64");

test("global queue cancels a running local task, retains slot and supports retry in original tool", async ({ page }) => {
  await page.addInitScript(() => {
    const probe = { started: false } as NonNullable<Window["__queueDecode"]>;
    window.__queueDecode = probe;
    const decode = window.createImageBitmap.bind(window);
    window.createImageBitmap = (async (source: ImageBitmapSource, ...args: unknown[]) => {
      if (source instanceof File && source.name === "queued.png" && !probe.started) {
        probe.started = true;
        await new Promise<void>(resolve => { probe.release = resolve; });
      }
      return Reflect.apply(decode, window, [source, ...args]);
    }) as typeof createImageBitmap;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/convert-to-jpg");
  await page.locator('input[type="file"]').setInputFiles({ name: "queued.png", mimeType: "image/png", buffer: PNG });
  await expect.poll(() => page.evaluate(() => window.__queueDecode?.started)).toBe(true);
  const trigger = page.getByRole("button", { name: "Processing queue", exact: true });
  await trigger.click();
  const queue = page.getByRole("dialog", { name: "Processing queue", exact: true });
  await expect(queue.getByText("Running", { exact: true })).toBeVisible();
  await queue.getByRole("button", { name: /Cancel local task/ }).click();
  await expect(queue.getByText("Stopping after current operation", { exact: true })).toBeVisible();
  await expect(queue.getByRole("button", { name: /Cancel local task/ })).toHaveCount(0);
  await page.evaluate(() => { const release = window.__queueDecode?.release; if (!release) throw new Error("Decode gate missing"); release(); });
  await expect(queue.getByText("Cancelled", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(queue).toHaveCount(0);
  await expect(trigger).toBeFocused();
  const results = page.getByRole("region", { name: "Your images", exact: true });
  await expect(results.getByText("Failed", { exact: true })).toBeVisible();
  await results.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(results.getByText("Ready", { exact: true })).toBeVisible();
  await trigger.click();
  await expect(queue.getByText("Completed", { exact: true })).toBeVisible();
  await expect(queue.getByText("Cancelled", { exact: true })).toBeVisible();
  await test.info().attach("processing-queue-mobile", { body: await queue.screenshot(), contentType: "image/png" });
  await queue.getByRole("button", { name: "Clear finished", exact: true }).click();
  await expect(queue.getByText("No tasks yet.", { exact: true })).toBeVisible();
  await queue.getByRole("button", { name: "Close queue", exact: true }).click();
  await expect(trigger).toBeFocused();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("queue records survive same-document navigation but not full reload", async ({ page }) => {
  await page.goto("/convert-to-jpg");
  await page.locator('input[type="file"]').setInputFiles({ name: "local.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByRole("region", { name: "Your images" }).getByText("Ready", { exact: true })).toBeVisible();
  await page.locator('footer a[href="/about"]').click();
  await expect(page).toHaveURL(/\/about$/);
  await page.getByRole("button", { name: "Processing queue", exact: true }).click();
  await expect(page.getByRole("dialog").getByText("Completed", { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Processing queue", exact: true }).click();
  await expect(page.getByRole("dialog").getByText("No tasks yet.", { exact: true })).toBeVisible();
});

for (const [locale, title, close] of [
  ["vi", "Hàng đợi xử lý", "Đóng hàng đợi"],
  ["de", "Verarbeitungswarteschlange", "Warteschlange schließen"],
]) {
  test("localized queue dialog: " + locale, async ({ page }) => {
    await page.goto("/" + locale + "/resize-image");
    const button = page.getByRole("button", { name: title, exact: true });
    await button.click();
    const dialog = page.getByRole("dialog", { name: title, exact: true });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: close, exact: true }).click();
    await expect(button).toBeFocused();
  });
}

test("queue opens from a fresh route, restores focus and reopens with loaded details", async ({ page }) => {
  await page.goto("/resize-image");
  const trigger = page.getByRole("button", { name: "Processing queue", exact: true });
  const queue = page.getByRole("dialog", { name: "Processing queue", exact: true });
  await expect(queue).toHaveCount(0);
  await trigger.click();
  await expect(queue).toBeVisible();
  const close = queue.getByRole("button", { name: "Close queue", exact: true });
  await expect(close).toBeFocused();
  await close.click();
  await expect(queue).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await trigger.press("Enter");
  await expect(queue.getByText("No tasks yet.", { exact: true })).toBeVisible();
  await expect(queue.getByRole("button", { name: "Clear finished", exact: true })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(queue).toHaveCount(0);
  await expect(trigger).toBeFocused();
});
