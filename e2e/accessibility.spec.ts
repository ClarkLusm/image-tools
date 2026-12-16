import { expect, test } from "@playwright/test";

const locales = [
  { prefix: "", label: "Skip to main content" },
  { prefix: "/vi", label: "Chuyển đến nội dung chính" },
  { prefix: "/de", label: "Zum Hauptinhalt springen" },
] as const;

for (const { prefix, label } of locales) {
  test(`keyboard bypasses navigation on home and tool pages: ${label}`, async ({ page }) => {
    for (const path of ["/", "/resize-image"]) {
      await page.goto(`${prefix}${path}`);
      const skip = page.getByRole("link", { name: label, exact: true });
      const content = page.locator("#page-content");
      await page.keyboard.press("Tab");
      await expect(skip).toBeFocused();
      await expect(skip).toBeInViewport();
      await page.keyboard.press("Enter");
      await expect(content).toBeFocused();
      await expect(content.getByRole("heading", { level: 1 })).toBeVisible();
      await page.keyboard.press("Tab");
      await expect.poll(() => content.evaluate((element) => element.contains(document.activeElement))).toBe(true);
    }
  });
}

test("desktop tool disclosure stays scrollable in a short viewport", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 320 });
  await page.goto("/");
  const optimize = page.getByRole("navigation", { name: "Main navigation" })
    .getByRole("button", { name: "Optimize", exact: true });
  await optimize.focus();
  await optimize.press("Enter");
  await expect(optimize).toHaveAttribute("aria-expanded", "true");
  const id = await optimize.getAttribute("aria-controls");
  const panel = page.locator(`[id="${id}"]`);
  await expect(panel).toBeVisible();
  await expect.poll(() => panel.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    return bounds.bottom <= window.innerHeight && element.scrollHeight > element.clientHeight;
  })).toBe(true);
  const links = await panel.getByRole("link").all();
  expect(links.length).toBeGreaterThan(0);
  await expect(optimize).toBeFocused();
  // Gecko can put the scroll container itself in the native Tab order.
  // Accept only that single extra stop, not arbitrary focus elsewhere.
  // https://bugzilla.mozilla.org/show_bug.cgi?id=1069739
  await page.keyboard.press("Tab");
  const firstStop = await panel.evaluate((element) => {
    const active = document.activeElement;
    return {
      panelFocused: active === element,
      insidePanel: element.contains(active),
      tag: active?.tagName ?? null,
      scrollable: element.scrollHeight > element.clientHeight,
    };
  });
  await test.info().attach("dropdown-first-tab", {
    body: JSON.stringify(firstStop, null, 2),
    contentType: "application/json",
  });
  expect(firstStop.insidePanel).toBe(true);
  if (firstStop.panelFocused) {
    expect(firstStop.scrollable).toBe(true);
    await page.keyboard.press("Tab");
  }
  await expect(links[0]).toBeFocused();
  // Every remaining link must be reached by one real Tab in DOM order.
  for (const link of links.slice(1)) {
    await page.keyboard.press("Tab");
    await expect(link).toBeFocused();
  }
  await expect(links[links.length - 1]).toBeInViewport({ ratio: 1 });
  // Verify backward traversal as well as Escape focus restoration.
  if (links.length > 1) {
    await page.keyboard.press("Shift+Tab");
    await expect(links[links.length - 2]).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(links[links.length - 1]).toBeFocused();
  }
  await page.keyboard.press("Escape");
  await expect(optimize).toBeFocused();
  await expect(panel).toBeHidden();
});

for (const scheme of ["light", "dark"] as const) test(`shared text tokens meet normal-text contrast on intended surfaces (${scheme})`, async ({ page }) => {
  await page.emulateMedia({ colorScheme: scheme });
  await page.goto("/");
  await expect(page.locator("html")).toHaveCSS("color-scheme", scheme);
  const ratios = await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement);
    const context = document.createElement("canvas").getContext("2d")!;
    function luminance(token: string) {
      const raw = style.getPropertyValue(token).trim();
      context.fillStyle = "#000000";
      context.fillStyle = raw.startsWith("#") ? raw : `hsl(${raw})`;
      const hex = context.fillStyle;
      if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`Unexpected color: ${hex}`);
      const rgb = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255);
      const linear = rgb.map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
      return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
    }
    const pairs = [
      ...["--foreground", "--body-text", "--muted-foreground", "--primary"].flatMap((fg) =>
        ["--surface", "--background", "--muted", "--primary-soft"].map((bg) => [fg, bg])),
      ...["--success", "--warning", "--error", "--info"].map((fg) => [fg, "--surface"]),
      ["--primary-foreground", "--primary"],
      ["--primary-foreground", "--primary-hover"],
      ["--destructive-foreground", "--destructive"],
    ];
    return pairs.map(([fg, bg]) => {
      const a = luminance(fg), b = luminance(bg);
      return { pair: `${fg} / ${bg}`, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
    });
  });
  for (const { pair, ratio } of ratios) expect(ratio, pair).toBeGreaterThanOrEqual(4.5);
});

test("reduced motion disables nonessential animations and transitions", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const picker = page.getByRole("button", { name: "Choose images to compress", exact: true });
  await expect(picker).toBeEnabled();
  const duration = await picker.evaluate((element) => parseFloat(getComputedStyle(element).transitionDuration));
  expect(duration).toBeLessThanOrEqual(0.00001);
});
