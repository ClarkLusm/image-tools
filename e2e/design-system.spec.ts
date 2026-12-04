import { expect, test } from "@playwright/test";

test("homepage adopts V2 CTA tokens and supports keyboard focus", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const primary = page.getByRole("link", { name: "Start with Compress", exact: true });
  await expect(primary).toBeVisible();
  await expect(primary).toHaveCSS("min-height", "48px");
  await expect(primary).toHaveCSS("background-color", "rgb(0, 99, 134)");
  await primary.focus();
  await expect(primary).toBeFocused();
  await expect(primary).toHaveCSS("outline-style", "solid");
  const secondary = page.getByRole("link", { name: "Browse tools", exact: true });
  await expect(secondary).toHaveCSS("min-height", "48px");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("color", "rgb(15, 23, 42)");
});
