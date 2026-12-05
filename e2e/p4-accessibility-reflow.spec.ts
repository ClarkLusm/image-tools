import { expect, test, type Locator, type Page } from "@playwright/test";

const fixture = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVR4nGP4z8DQgA8zjAwFAJKHX8FJV0QtAAAAAElFTkSuQmCC", "base64");

async function noPageOverflow(page: Page, context: string) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), { message: context }).toBeLessThanOrEqual(1);
}
async function dialogWithinViewport(dialog: Locator) {
  await expect.poll(() => dialog.evaluate(el => {
    const r = el.getBoundingClientRect();
    return r.left >= -1 && r.right <= document.documentElement.clientWidth + 1 &&
      r.top >= -1 && r.bottom <= window.innerHeight + 1 &&
      el.scrollWidth <= el.clientWidth + 1;
  })).toBe(true);
}

for (const [prefix, label, queueName, close] of [
  ["", "Appearance", "Processing queue", "Close queue"],
  ["/vi", "Giao diện", "Hàng đợi xử lý", "Đóng hàng đợi"],
  ["/de", "Darstellung", "Verarbeitungswarteschlange", "Warteschlange schließen"],
]) {
  test("P4 workspace and queue reflow across viewport and theme: " + (prefix || "en"), async ({ page }) => {
    test.setTimeout(60_000);
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(prefix + "/workspace");
    const selector = page.getByRole("combobox", { name: label, exact: true });
    for (const scheme of ["light", "dark"] as const) {
      await selector.selectOption(scheme);
      await expect(page.locator("html")).toHaveCSS("color-scheme", scheme);
      for (const width of [320, 390, 768, 1280]) {
        await page.setViewportSize({ width, height: 720 });
        await noPageOverflow(page, prefix + " workspace " + scheme + " " + width);
        const trigger = page.getByRole("button", { name: queueName, exact: true });
        await expect(trigger).toBeVisible();
        await trigger.press("Enter");
        const dialog = page.getByRole("dialog", { name: queueName, exact: true });
        await expect(dialog).toBeVisible();
        await dialogWithinViewport(dialog);
        await expect(dialog).toHaveCSS("background-color", scheme === "dark" ? "rgb(24, 35, 56)" : "rgb(255, 255, 255)");
        const closeButton = dialog.getByRole("button", { name: close, exact: true });
        await closeButton.focus();
        await expect(closeButton).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
        await expect(trigger).toBeFocused();
      }
      await page.setViewportSize({ width: 320, height: 640 });
      await test.info().attach("workspace-" + (prefix.slice(1) || "en") + "-" + scheme + "-320", { body: await page.screenshot(), contentType: "image/png" });
    }
    await page.goto(prefix + "/image-workflow");
    await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
    await noPageOverflow(page, prefix + " workflow dark 320");
  });
}

test("dark expanded preview scrolls inside its dialog and returns keyboard focus", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/resize-image");
  const encoded = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 800; canvas.height = 400;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 800, 400);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.locator('input[type="file"]').setInputFiles({ name: "wide.png", mimeType: "image/png", buffer: Buffer.from(encoded, "base64") });
  await expect(page.getByRole("spinbutton", { name: "Width", exact: true })).toHaveValue("800");
  await page.getByRole("button", { name: "Actual size", exact: true }).click();
  const expand = page.getByRole("button", { name: "Expand preview", exact: true });
  await expect(expand).toHaveAttribute("aria-haspopup", "dialog");
  await expand.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Image preview", exact: true });
  await expect(dialog).toBeVisible();
  await dialogWithinViewport(dialog);
  await expect(dialog).toHaveCSS("background-color", "rgb(24, 35, 56)");
  const viewport = dialog.getByRole("region", { name: "Scrollable image preview", exact: true });
  await expect.poll(() => viewport.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
  await viewport.focus();
  await viewport.press("ArrowRight");
  await expect.poll(() => viewport.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
  await expect(viewport.locator("[data-preview-frame]")).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await test.info().attach("dark-expanded-preview-320", { body: await dialog.screenshot(), contentType: "image/png" });
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(expand).toBeFocused();
  await noPageOverflow(page, "expanded preview closed");
});

test("dark batch inspector restores row or filter focus and queue clear retains dialog focus", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/convert-to-jpg");
  const filename = "a".repeat(100) + ".png";
  await page.locator('input[type="file"]').setInputFiles({ name: filename, mimeType: "image/png", buffer: fixture });
  await expect(page.getByRole("region", { name: "Your images" }).getByText("Ready", { exact: true })).toBeVisible();
  const trigger = page.getByRole("button", { name: "Inspect " + filename, exact: true });
  const inspector = page.getByRole("region", { name: "Image details", exact: true });
  const filter = page.getByRole("combobox", { name: "Filter status", exact: true });
  await trigger.press("Enter");
  await expect(inspector).toBeVisible();
  await noPageOverflow(page, "long filename inspector");
  await inspector.getByRole("button", { name: "Close details", exact: true }).click();
  await expect(trigger).toBeFocused();
  await trigger.press("Enter");
  await filter.selectOption("failed");
  await expect(trigger).toHaveCount(0);
  await inspector.getByRole("button", { name: "Close details", exact: true }).click();
  await expect(filter).toBeFocused();
  await expect(inspector).toHaveCount(0);
  await filter.selectOption("all");
  await noPageOverflow(page, "batch results");
  const queueTrigger = page.getByRole("button", { name: "Processing queue", exact: true });
  await queueTrigger.press("Enter");
  const queue = page.getByRole("dialog", { name: "Processing queue", exact: true });
  await expect(queue.getByText("Completed", { exact: true })).toBeVisible();
  await queue.getByRole("button", { name: "Clear finished", exact: true }).click();
  await expect(queue.getByText("No tasks yet.", { exact: true })).toBeVisible();
  await expect(queue.getByRole("button", { name: "Close queue", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(queueTrigger).toBeFocused();
});
