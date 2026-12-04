import { expect, test, type Page } from "@playwright/test";
const key = "optimges.workspace.v1";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVR4nGP4z8DQgA8zjAwFAJKHX8FJV0QtAAAAAElFTkSuQmCC", "base64");

async function convert(page: Page, name: string) {
  await page.goto("/convert-to-jpg");
  await page.locator('input[type="file"]').setInputFiles({ name, mimeType: "image/png", buffer: PNG });
  await expect(page.getByRole("region", { name: "Your images" }).getByText("Ready", { exact: true })).toBeVisible();
}
test("workspace records no activity by default and stores only opt-in metadata", async ({ page }) => {
  await convert(page, "private-source.png");
  expect(await page.evaluate(k => localStorage.getItem(k), key)).toBeNull();
  await page.getByRole("button", { name: "Add to favorites", exact: true }).click();
  await expect(page.getByRole("button", { name: "Remove from favorites", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Workspace", exact: true }).click();
  const favorites = page.getByRole("region", { name: "Favorite tools" });
  await expect(favorites.getByRole("link", { name: "Convert to JPG", exact: true })).toBeVisible();
  const remember = page.getByRole("checkbox", { name: "Remember recent tools and processing activity" });
  await expect(remember).not.toBeChecked();
  await expect(page.getByText("No activity saved.", { exact: true })).toBeVisible();
  await remember.check();
  await convert(page, "another-private.png");
  await page.goto("/workspace");
  await expect(page.getByRole("region", { name: "Recent tools" }).getByRole("link", { name: "Convert to JPG" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Processing activity" }).getByText("Convert to JPG · Completed", { exact: true })).toBeVisible();
  const saved = await page.evaluate(k => localStorage.getItem(k), key);
  expect(saved).not.toMatch(/private|\.png|blob:|token|downloadUrl|jobId/);
  await page.reload();
  await expect(remember).toBeChecked();
  await expect(page.getByRole("region", { name: "Processing activity" }).getByText("Convert to JPG · Completed")).toBeVisible();
  await remember.uncheck();
  await expect(page.getByText("No activity saved.", { exact: true })).toBeVisible();
  await expect(page.getByText("No recent tools saved.", { exact: true })).toBeVisible();
  await expect(favorites.getByRole("link", { name: "Convert to JPG" })).toBeVisible();
  await favorites.getByRole("button", { name: "Clear favorites", exact: true }).click();
  await expect(favorites.getByText("Add favorites from a tool page.")).toBeVisible();
});
test("workflow preset slots preserve legacy slot and can be deleted from workspace", async ({ page }) => {
  await page.goto("/image-workflow");
  const width = page.getByRole("spinbutton", { name: "Maximum width (px)", exact: true });
  const slot = page.getByRole("combobox", { name: "Preset slot", exact: true });
  await width.fill("320");
  await page.getByRole("button", { name: "Save preset", exact: true }).click();
  await slot.selectOption({ label: "Preset 2" });
  await width.fill("640");
  await page.getByRole("button", { name: "Save preset", exact: true }).click();
  await page.reload();
  await page.getByRole("button", { name: "Load preset", exact: true }).click();
  await expect(width).toHaveValue("320");
  await slot.selectOption({ label: "Preset 2" });
  await page.getByRole("button", { name: "Load preset", exact: true }).click();
  await expect(width).toHaveValue("640");
  await page.goto("/workspace");
  await page.getByRole("button", { name: "Delete preset 2", exact: true }).click();
  await expect(page.getByRole("button", { name: "Delete preset 2", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Delete preset 1", exact: true })).toBeEnabled();
  await page.getByRole("link", { name: "Open Image Workflow", exact: true }).click();
  await expect(page).toHaveURL(/\/image-workflow$/);
  await slot.selectOption({ label: "Preset 2" });
  await page.getByRole("button", { name: "Load preset", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "No valid saved preset." })).toBeVisible();
});
test("activity clearing and preference synchronize across tabs", async ({ page, context }) => {
  await page.goto("/workspace");
  const remember = page.getByRole("checkbox", { name: "Remember recent tools and processing activity" });
  await remember.check();
  const second = await context.newPage();
  await second.goto("/resize-image");
  await second.getByRole("button", { name: "Add to favorites", exact: true }).click();
  await expect(page.getByRole("region", { name: "Recent tools" }).getByRole("link", { name: "Resize Image", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Favorite tools" }).getByRole("link", { name: "Resize Image", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Clear activity", exact: true }).click();
  await expect(page.getByText("No recent tools saved.", { exact: true })).toBeVisible();
  await remember.uncheck();
  await second.goto("/crop-image");
  await expect(second.getByRole("button", { name: "Add to favorites", exact: true })).toBeVisible();
  await expect(page.getByText("No recent tools saved.", { exact: true })).toBeVisible();
  await second.close();
});
for (const [locale, heading, favorite, privacy] of [
  ["vi", "Không gian cá nhân", "Thêm vào yêu thích", "Ghi nhớ công cụ gần đây và hoạt động xử lý"],
  ["de", "Persönlicher Arbeitsbereich", "Zu Favoriten hinzufügen", "Letzte Werkzeuge und Verarbeitung speichern"],
]) {
  test("localized workspace at mobile width: " + locale, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/" + locale + "/resize-image");
    await page.getByRole("button", { name: favorite, exact: true }).click();
    await page.goto("/" + locale + "/workspace");
    await expect(page.getByRole("heading", { level: 1, name: heading, exact: true })).toBeVisible();
    await expect(page.getByRole("checkbox", { name: privacy, exact: true })).not.toBeChecked();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await test.info().attach("workspace-" + locale, { body: await page.screenshot(), contentType: "image/png" });
  });
}
