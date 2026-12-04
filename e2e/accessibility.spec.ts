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
  const lastLink = panel.getByRole("link").last();
  // Traverse the menu with the keyboard rather than scrolling it by script.
  const links = await panel.getByRole("link").all();
  for (const link of links) {
    await page.keyboard.press("Tab");
    await expect(link).toBeFocused();
  }
  await expect(lastLink).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Escape");
  await expect(optimize).toBeFocused();
  await expect(panel).toBeHidden();
});

test("shared text tokens meet normal-text contrast on intended surfaces", async ({ page }) => {
  await page.goto("/");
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
  const link = page.getByRole("link", { name: "Start with Compress", exact: true });
  await expect(link).toBeVisible();
  const duration = await link.evaluate((element) => parseFloat(getComputedStyle(element).transitionDuration));
  expect(duration).toBeLessThanOrEqual(0.00001);
});
