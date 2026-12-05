import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

// This is a touch-capable browser context, not a physical phone/tablet.
// Firefox does not support isMobile; it still exercises touch taps and reflow.
const portrait = { width: 390, height: 844 };
const landscape = { width: 844, height: 390 };
const signature = [137, 80, 78, 71, 13, 10, 26, 10];

async function withinViewport(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
}
async function syntheticPng(page: Page) {
  const data = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 320; canvas.height = 160;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#006386"; ctx.fillRect(0, 0, 320, 160);
    ctx.fillStyle = "#fff"; ctx.fillRect(80, 0, 160, 160);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.locator('input[type="file"]').setInputFiles({ name: "device-fixture.png", mimeType: "image/png", buffer: Buffer.from(data, "base64") });
}
async function attach(page: Page, name: string) {
  await test.info().attach(name, { body: await page.screenshot(), contentType: "image/png" });
}
async function mobileContext(browser: import("@playwright/test").Browser, browserName: string, baseURL: string | undefined, colorScheme: "light" | "dark") {
  const url = new URL(baseURL!);
  expect(["localhost", "127.0.0.1", "[::1]"]).toContain(url.hostname);
  const context = await browser.newContext({
    baseURL, viewport: portrait, screen: portrait, deviceScaleFactor: 2,
    hasTouch: true, isMobile: browserName !== "firefox", locale: "en-US",
    colorScheme, reducedMotion: "reduce", serviceWorkers: "block", acceptDownloads: true,
  });
  // These scenarios are intentionally local-only. Block network requests
  // outside the loopback build, and unexpected backend paths/methods.
  await context.route("**/*", route => {
    const request = route.request();
    const destination = new URL(request.url());
    return destination.origin === url.origin &&
      ["GET", "HEAD"].includes(request.method()) && !destination.pathname.startsWith("/api/") &&
      !destination.pathname.includes("/image-tools/")
      ? route.continue() : route.abort("blockedbyclient");
  });
  return context;
}

test("touch navigation preserves tool route and rendered locale across orientation changes", async ({ browser, browserName, baseURL }) => {
  const context = await mobileContext(browser, browserName, baseURL, "light");
  try {
    const page = await context.newPage();
    await page.goto("/resize-image");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    const toggle = page.getByRole("button", { name: "Toggle navigation menu", exact: true });
    await toggle.tap();
    const nav = page.getByRole("navigation", { name: "Mobile navigation", exact: true });
    await expect(nav).toBeVisible();
    await page.setViewportSize(landscape);
    await withinViewport(page);
    const panel = nav.locator("..");
    await expect.poll(() => panel.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return rect.top >= 0 && rect.bottom <= window.innerHeight + 1 && el.scrollWidth <= el.clientWidth + 1;
    })).toBe(true);
    await attach(page, "touch-menu-landscape");
    await nav.getByRole("button", { name: "Language", exact: true }).click();
    await nav.getByRole("button", { name: "Tiếng Việt", exact: true }).click();
    await expect(page).toHaveURL(/\/vi\/resize-image$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "vi");
    await expect(page.getByRole("navigation", { name: "Điều hướng di động", exact: true })).toBeHidden();
    await page.setViewportSize(portrait);
    await withinViewport(page);
    const mobileToggle = page.getByRole("button", { name: "Bật hoặc tắt menu điều hướng", exact: true });
    await mobileToggle.tap();
    const viNav = page.getByRole("navigation", { name: "Điều hướng di động", exact: true });
    await expect(viNav).toBeVisible();
    await viNav.getByRole("button", { name: "Ngôn ngữ", exact: true }).click();
    await viNav.getByRole("button", { name: "Deutsch", exact: true }).click();
    await expect(page).toHaveURL(/\/de\/resize-image$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "de");
    await expect(page.getByRole("navigation", { name: "Mobile Navigation", exact: true })).toBeHidden();
    await withinViewport(page);
    await attach(page, "localized-de-portrait");
  } finally { await context.close(); }
});

test("touch crop keeps source pixels across portrait and landscape and downloads actual PNG", async ({ browser, browserName, baseURL }) => {
  const context = await mobileContext(browser, browserName, baseURL, "dark");
  try {
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", () => errors.push("page-error"));
    await page.goto("/crop-image");
    await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
    await syntheticPng(page);
    const square = page.getByRole("button", { name: "1:1", exact: true });
    await expect(square).toBeEnabled();
    await square.tap();
    await expect(square).toHaveAttribute("aria-pressed", "true");
    const area = page.getByText("Crop area", { exact: true }).locator("..");
    await expect(area).toContainText("160 × 160 px");
    await withinViewport(page);
    await page.setViewportSize(landscape);
    await expect(area).toContainText("160 × 160 px");
    await withinViewport(page);
    await attach(page, "crop-landscape-dark");
    await page.getByRole("button", { name: "Crop Image", exact: true }).tap();
    const output = page.getByRole("button", { name: "Download Cropped Image", exact: true });
    await expect(output).toBeVisible();
    await page.setViewportSize(portrait);
    await withinViewport(page);
    const pending = page.waitForEvent("download");
    await output.tap();
    const download = await pending;
    const bytes = await readFile((await download.path())!);
    expect(download.suggestedFilename()).toBe("device-fixture_crop.png");
    expect([...bytes.subarray(0, 8)]).toEqual(signature);
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([160, 160]);
    await download.delete();
    await page.getByRole("button", { name: "Adjust Crop Again", exact: true }).tap();
    await expect(area).toContainText("160 × 160 px");
    expect(errors).toEqual([]);
  } finally { await context.close(); }
});

test("touch preview and queue dialogs fit short viewport and restore processing state", async ({ browser, browserName, baseURL }) => {
  const context = await mobileContext(browser, browserName, baseURL, "dark");
  try {
    const page = await context.newPage();
    await page.goto("/resize-image");
    await syntheticPng(page);
    const width = page.getByRole("spinbutton", { name: "Width", exact: true });
    await expect(width).toHaveValue("320");
    const expand = page.getByRole("button", { name: "Expand preview", exact: true });
    await expand.tap();
    const dialog = page.getByRole("dialog", { name: "Image preview", exact: true });
    await expect(dialog).toBeVisible();
    await page.setViewportSize(landscape);
    await expect.poll(() => dialog.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return rect.top >= -1 && rect.bottom <= window.innerHeight + 1 &&
        rect.left >= -1 && rect.right <= document.documentElement.clientWidth + 1;
    })).toBe(true);
    await dialog.getByRole("button", { name: "Zoom in", exact: true }).tap();
    await attach(page, "preview-landscape-touch");
    await dialog.getByRole("button", { name: "Close expanded preview", exact: true }).tap();
    await expect(dialog).toHaveCount(0);
    await expect(width).toHaveValue("320");
    await page.setViewportSize(portrait);
    await width.fill("160");
    await page.getByRole("button", { name: "Resize Image", exact: true }).tap();
    await expect(page.getByRole("img", { name: "Output preview", exact: true })).toBeVisible();
    const queueButton = page.getByRole("button", { name: "Processing queue", exact: true });
    await queueButton.tap();
    const queue = page.getByRole("dialog", { name: "Processing queue", exact: true });
    await expect(queue.getByText("Completed", { exact: true })).toBeVisible();
    await queue.getByRole("button", { name: "Close queue", exact: true }).tap();
    await expect(queue).toHaveCount(0);
    await expect(page.getByRole("img", { name: "Output preview", exact: true })).toBeVisible();
    await withinViewport(page);
    await attach(page, "resize-result-touch");
  } finally { await context.close(); }
});
