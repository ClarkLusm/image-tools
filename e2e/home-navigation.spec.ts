import { expect, test } from "@playwright/test";

test("homepage directory combines categories and search, restores empty state and opens a real tool", async ({ page }) => {
  await page.goto("/");
  const directory = page.getByRole("region", { name: "All image tools", exact: true });
  const search = directory.getByRole("searchbox", { name: "Search tools", exact: true });
  await expect(directory.getByRole("heading", { level: 3 })).toHaveCount(18);
  const filters = directory.getByRole("group", { name: "Filter by category", exact: true });
  await filters.getByRole("button", { name: "Convert", exact: true }).click();
  await expect(directory.getByRole("heading", { level: 3 })).toHaveCount(4);
  await search.fill("100kb");
  await expect(directory.getByRole("heading", { name: "No matching tools" })).toBeVisible();
  await directory.getByRole("button", { name: "Clear filters", exact: true }).click();
  await expect(directory.getByRole("heading", { level: 3 })).toHaveCount(18);
  await search.fill("100kb");
  await expect(directory.getByRole("heading", { level: 3 })).toHaveCount(1);
  await directory.getByRole("link", { name: /Compress to 100 KB/ }).click();
  await expect(page).toHaveURL(/\/compress-image-to\/100kb$/);
});

test("localized directory supports unaccented Vietnamese and German filters", async ({ page }) => {
  await page.goto("/vi");
  const vi = page.getByRole("region", { name: "Tất cả công cụ ảnh", exact: true });
  await vi.getByRole("searchbox", { name: "Tìm công cụ" }).fill("doi kich thuoc");
  await expect(vi.getByRole("heading", { name: "Đổi kích thước ảnh", exact: true })).toBeVisible();
  await page.goto("/de");
  const de = page.getByRole("region", { name: "Alle Bildtools", exact: true });
  await de.getByRole("group", { name: "Nach Kategorie filtern" }).getByRole("button", { name: "Konvertieren", exact: true }).click();
  await expect(de.getByRole("heading", { level: 3 })).toHaveCount(4);
});

test("desktop navigation disclosure supports keyboard, outside click and locale switch", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/compress-image");
  const nav = page.getByRole("navigation", { name: "Main navigation", exact: true });
  const optimize = nav.getByRole("button", { name: "Optimize", exact: true });
  await optimize.focus();
  await optimize.press("Enter");
  await expect(optimize).toHaveAttribute("aria-expanded", "true");
  await expect(nav.getByRole("link", { name: "Compress", exact: true })).toHaveAttribute("aria-current", "page");
  await optimize.press("Tab");
  await expect(nav.getByRole("link", { name: "Resize Image", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(optimize).toHaveAttribute("aria-expanded", "false");
  await expect(optimize).toBeFocused();
  const convert = nav.getByRole("button", { name: "Convert", exact: true });
  await convert.click();
  await expect(nav.getByRole("link", { name: "Convert to SVG", exact: true })).toBeVisible();
  // The dropdown intentionally overlays the heading. Click the page gutter
  // below the sticky header, and verify it is genuinely outside the menu.
  const outside = { x: 8, y: 100 };
  expect(await page.evaluate(({ x, y }) => {
    const target = document.elementFromPoint(x, y);
    return Boolean(target && !target.closest("header, a, button"));
  }, outside)).toBe(true);
  await page.mouse.click(outside.x, outside.y);
  await expect(convert).toHaveAttribute("aria-expanded", "false");
  await expect(nav.getByRole("link", { name: "Convert to SVG", exact: true })).toBeHidden();
  await expect(page).toHaveURL(/\/compress-image$/);
  await page.getByRole("button", { name: "Language", exact: true }).click();
  await page.getByRole("button", { name: "Deutsch", exact: true }).click();
  await expect(page).toHaveURL(/\/de\/compress-image$/);
  await expect(page.getByRole("navigation", { name: "Hauptnavigation" })).toBeVisible();
});

test("mobile navigation is scrollable, supports Escape and localized route navigation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "Toggle navigation menu", exact: true });
  await toggle.click();
  const nav = page.getByRole("navigation", { name: "Mobile navigation", exact: true });
  await expect(nav).toBeVisible();
  const social = nav.getByRole("button", { name: "Social", exact: true });
  await social.click();
  await expect(social).toHaveAttribute("aria-expanded", "true");
  const instagram = nav.getByRole("link", { name: "Instagram", exact: true });
  await instagram.focus();
  await page.keyboard.press("Escape");
  await expect(social).toBeFocused();
  await expect(social).toHaveAttribute("aria-expanded", "false");
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await nav.getByRole("button", { name: "Language", exact: true }).click();
  await nav.getByRole("button", { name: "Tiếng Việt", exact: true }).click();
  await expect(page).toHaveURL(/\/vi\/?$/);
  await expect(page.getByRole("navigation", { name: "Điều hướng di động" })).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("homepage tools are present in initial HTML without client search hydration", async ({ request }) => {
  const response = await request.get("/");
  expect(response.ok()).toBe(true);
  const html = await response.text();
  for (const path of ["/convert-to-svg", "/convert-to-jpg", "/resize-facebook", "/compress-image-to/100kb", "/remove-background"]) {
    expect(html).toContain(`href="${path}"`);
  }
});

test("language picker restores SVG flags, current selection and keyboard dismissal in both themes", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/de/resize-image");
  const header = page.locator("header");
  const trigger = header.getByRole("button", { name: "Sprache", exact: true });
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await expect(trigger.locator('img[src="/images/de.svg"]')).toBeVisible();
    await expect(trigger).toHaveCSS("border-top-width", "0px");
    await trigger.focus();
    await trigger.press("Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveCSS("outline-style", "solid");
    await trigger.press("Enter");
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    for (const [code, name] of [["en", "English"], ["vi", "Tiếng Việt"], ["de", "Deutsch"]]) {
      const option = header.getByRole("button", { name, exact: true });
      await expect(option.locator('img[src="/images/' + code + '.svg"]')).toBeVisible();
      await expect(option).toHaveAttribute("aria-pressed", String(code === "de"));
    }
    const english = header.getByRole("button", { name: "English", exact: true });
    await page.keyboard.press("Tab");
    // Firefox may focus a scrollable disclosure panel before its first button.
    if (await english.evaluate(el => el.parentElement === document.activeElement)) await page.keyboard.press("Tab");
    await expect(english).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await trigger.click();
    await page.mouse.click(8, 100);
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
  }
  await trigger.click();
  await header.getByRole("button", { name: "Tiếng Việt", exact: true }).click();
  await expect(page).toHaveURL(/\/vi\/resize-image$/);
  await expect(header.getByRole("button", { name: "Ngôn ngữ", exact: true }).locator('img[src="/images/vi.svg"]')).toBeVisible();
  await page.setViewportSize({ width: 320, height: 844 });
  await header.getByRole("button", { name: "Bật hoặc tắt menu điều hướng", exact: true }).click();
  const mobile = header.getByRole("navigation", { name: "Điều hướng di động" });
  const mobileTrigger = mobile.getByRole("button", { name: "Ngôn ngữ", exact: true });
  await mobileTrigger.click();
  await expect(mobile.getByRole("button", { name: "English", exact: true }).locator('img[src="/images/en.svg"]')).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await mobileTrigger.press("Escape");
  await expect(mobileTrigger).toBeFocused();
  await expect(mobile).toBeVisible();
});

test("brand links still open the localized homepage with its quick compressor", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/de/resize-image");
  const header = page.locator("header");
  await header.getByRole("link", { name: "Optimges", exact: true }).click();
  await expect(page).toHaveURL(/\/de\/?$/);
  await expect(page.getByRole("heading", { level: 1, name: "Kostenlose Online-Bildtools", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Bilder zum Komprimieren auswählen", exact: true })).toBeEnabled();
  await page.goto("/vi/resize-image");
  await page.locator("footer").getByRole("link", { name: "Optimges", exact: true }).click();
  await expect(page).toHaveURL(/\/vi\/?$/);
  await expect(page.getByRole("heading", { level: 1, name: "Bộ công cụ ảnh trực tuyến miễn phí", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Chọn ảnh để nén nhanh", exact: true })).toBeEnabled();
});
