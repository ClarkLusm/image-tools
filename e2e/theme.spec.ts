import { expect, test } from "@playwright/test";

const key = "optimges.theme.v1";

test("explicit theme persists across reload and client navigation without changing tool state", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/resize-image");
  const selector = page.getByRole("combobox", { name: "Appearance", exact: true });
  await expect(selector).toHaveValue("system");
  await selector.selectOption("dark");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(15, 23, 42)");
  await expect(page.locator("footer")).toHaveCSS("background-color", "rgb(24, 35, 56)");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("color", "rgb(241, 245, 249)");
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 80; canvas.height = 40;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#fff"; context.fillRect(0, 0, 80, 40);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.locator('input[type="file"]').setInputFiles({ name: "theme.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  const width = page.getByRole("spinbutton", { name: "Width", exact: true });
  await expect(width).toHaveValue("80");
  await width.fill("40");
  const toggle = page.getByRole("button", { name: "Dark mode", exact: true });
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await toggle.click();
  await expect(selector).toHaveValue("light");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
  await expect(width).toHaveValue("40");
  await toggle.press("Space");
  await expect(toggle).toBeFocused();
  await expect(selector).toHaveValue("dark");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await expect(width).toHaveValue("40");
  await page.getByRole("button", { name: "Resize Image", exact: true }).click();
  await expect(page.getByRole("img", { name: "Output preview", exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await test.info().attach("dark-editor-mobile", { body: await page.screenshot(), contentType: "image/png" });
  await page.locator('footer a[href="/about"]').click();
  await expect(page).toHaveURL(/\/about$/);
  await expect(selector).toHaveValue("dark");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await page.reload();
  await expect(selector).toHaveValue("dark");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  expect(await page.evaluate(k => localStorage.getItem(k), key)).toBe("dark");
});

test("system follows OS changes and explicit selection overrides it, including another tab", async ({ page, context }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const selector = page.getByRole("combobox", { name: "Appearance", exact: true });
  await expect(selector).toHaveValue("system");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
  await selector.selectOption("dark");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  const second = await context.newPage();
  await second.emulateMedia({ colorScheme: "dark" });
  await second.goto("/vi");
  const other = second.getByRole("combobox", { name: "Giao diện", exact: true });
  await expect(other).toHaveValue("dark");
  await other.selectOption("light");
  await expect(second.locator("html")).toHaveCSS("color-scheme", "light");
  await expect(selector).toHaveValue("light");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
  await selector.selectOption("system");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await expect(other).toHaveValue("system");
  await expect(second.locator("html")).toHaveCSS("color-scheme", "dark");
  await second.close();
});

test("saved explicit theme is applied by initial document before client scripts hydrate", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.addInitScript(k => localStorage.setItem(k, "dark"), key);
  await page.route("**/_next/static/**", route => route.request().resourceType() === "script" ? route.abort() : route.continue());
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(15, 23, 42)");
});

test("system dark styles work without JavaScript", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false, colorScheme: "dark" });
  try {
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(15, 23, 42)");
  } finally {
    await context.close();
  }
});

for (const [locale, label, dark] of [
  ["vi", "Giao diện", "Tối"],
  ["de", "Darstellung", "Dunkel"],
]) {
  test("localized appearance selector: " + locale, async ({ page }) => {
    await page.goto("/" + locale + "/convert-to-svg");
    const selector = page.getByRole("combobox", { name: label, exact: true });
    await selector.selectOption({ label: dark });
    await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
    await expect(page.locator("footer")).toHaveCSS("background-color", "rgb(24, 35, 56)");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
}


test("header theme toggle follows system and synchronizes footer, tabs and reload", async ({ page, context }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  // Use an explicitly prefixed locale: the Vietnamese tab updates the shared
  // NEXT_LOCALE cookie, which can redirect an unprefixed English URL on reload.
  await page.goto("/de");
  const toggle = page.getByRole("button", { name: "Dunkelmodus", exact: true });
  const footer = page.getByRole("combobox", { name: "Darstellung", exact: true });
  await expect(footer).toHaveValue("system");
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(toggle).toHaveAttribute("title", "Zum hellen Modus wechseln");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(toggle).toHaveAttribute("title", "Zum dunklen Modus wechseln");
  await toggle.press("Enter");
  await expect(toggle).toBeFocused();
  await expect(footer).toHaveValue("dark");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  const other = await context.newPage();
  try {
    await other.emulateMedia({ colorScheme: "dark" });
    await other.goto("/vi");
    const otherToggle = other.getByRole("button", { name: "Chế độ tối", exact: true });
    await expect(otherToggle).toHaveAttribute("aria-pressed", "true");
    await otherToggle.click();
    await expect(otherToggle).toHaveAttribute("aria-pressed", "false");
    await expect(footer).toHaveValue("light");
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await page.reload();
    await expect(page).toHaveURL(/\/de\/?$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "de");
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(footer).toHaveValue("light");
    await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
    expect(await page.evaluate(k => localStorage.getItem(k), key)).toBe("light");
    await footer.selectOption("system");
    await expect(otherToggle).toHaveAttribute("aria-pressed", "true");
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
  } finally { await other.close(); }
});

for (const [path, label] of [
  ["/", "Dark mode"],
  ["/vi", "Chế độ tối"],
  ["/de", "Dunkelmodus"],
]) {
  test("header theme toggle fits mobile and desktop in " + path, async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(path);
    const toggle = page.getByRole("button", { name: label, exact: true });
    await expect(toggle).toHaveCount(1);
    for (const width of [320, 360, 390, 768, 1280, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      await expect(toggle).toBeInViewport({ ratio: 1 });
      const bounds = await toggle.boundingBox();
      expect(bounds?.width ?? 0).toBeGreaterThanOrEqual(44);
      expect(bounds?.height ?? 0).toBeGreaterThanOrEqual(44);
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
      // Every visible header control remains within the viewport.
      const fits = await page.locator("header").evaluate(header => {
        return [...header.querySelectorAll("button, a, select")].filter(el => el.getClientRects().length)
          .every(el => { const r = el.getBoundingClientRect(); return r.left >= -1 && r.right <= document.documentElement.clientWidth + 1; });
      });
      expect(fits, "header controls at " + width + "px").toBe(true);
    }
    await page.setViewportSize({ width: 320, height: 844 });
    await toggle.click();
    await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await test.info().attach("header-dark-320", { body: await page.locator("header").screenshot(), contentType: "image/png" });
  });
}
