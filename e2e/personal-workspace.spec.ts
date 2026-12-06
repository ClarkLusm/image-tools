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
  await expect(page.getByRole("button", { name: "Add to favorites", exact: true })).toHaveCount(0);
  // Existing saved favorites remain available and removable in Workspace.
  await page.evaluate(k => localStorage.setItem(k, JSON.stringify({ tracking: false, favorites: ["/convert-to-jpg"], recent: [], history: [] })), key);
  await page.reload();
  await expect(page.locator('input[type="file"]')).toBeAttached();
  await expect(page.getByRole("button", { name: "Remove from favorites", exact: true })).toHaveCount(0);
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
  await expect(favorites.getByText("No favorite tools saved.")).toBeVisible();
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
  await expect(second.locator('input[type="file"]')).toBeAttached();
  await expect(second.getByRole("button", { name: "Add to favorites", exact: true })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Recent tools" }).getByRole("link", { name: "Resize Image", exact: true })).toBeVisible();
  // Simulate a saved legacy favorite changing in another tab.
  await second.evaluate(k => {
    const saved = JSON.parse(localStorage.getItem(k)!);
    localStorage.setItem(k, JSON.stringify({ ...saved, favorites: ["/resize-image"] }));
  }, key);
  await expect(page.getByRole("region", { name: "Favorite tools" }).getByRole("link", { name: "Resize Image", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Clear activity", exact: true }).click();
  await expect(page.getByText("No recent tools saved.", { exact: true })).toBeVisible();
  await remember.uncheck();
  await second.goto("/crop-image");
  await expect(second.locator('input[type="file"]')).toBeAttached();
  await expect(second.getByRole("button", { name: "Add to favorites", exact: true })).toHaveCount(0);
  await expect(page.getByText("No recent tools saved.", { exact: true })).toBeVisible();
  await second.close();
});
for (const [locale, heading, favorite, removeFavorite, privacy] of [
  ["vi", "Không gian cá nhân", "Thêm vào yêu thích", "Bỏ yêu thích", "Ghi nhớ công cụ gần đây và hoạt động xử lý"],
  ["de", "Persönlicher Arbeitsbereich", "Zu Favoriten hinzufügen", "Aus Favoriten entfernen", "Letzte Werkzeuge und Verarbeitung speichern"],
]) {
  test("localized workspace at mobile width: " + locale, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/" + locale + "/resize-image");
    await expect(page.locator('input[type="file"]')).toBeAttached();
    await expect(page.getByRole("button", { name: favorite, exact: true })).toHaveCount(0);
    await page.evaluate(k => localStorage.setItem(k, JSON.stringify({ tracking: false, favorites: ["/resize-image"], recent: [], history: [] })), key);
    await page.reload();
    await expect(page.locator('input[type="file"]')).toBeAttached();
    await expect(page.getByRole("button", { name: removeFavorite, exact: true })).toHaveCount(0);
    await page.goto("/" + locale + "/workspace");
    await expect(page.getByRole("heading", { level: 1, name: heading, exact: true })).toBeVisible();
    await expect(page.getByRole("checkbox", { name: privacy, exact: true })).not.toBeChecked();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await test.info().attach("workspace-" + locale, { body: await page.screenshot(), contentType: "image/png" });
  });
}

test("workspace warns on blocked privacy deletion and recovers after retry", async ({ page }) => {
  await page.addInitScript(k => {
    const original = Storage.prototype.setItem;
    const remove = Storage.prototype.removeItem;
    original.call(localStorage, k, JSON.stringify({ tracking: true, favorites: ["/resize-image"], recent: ["/crop-image"], history: [{ kind: "local", operation: "crop", status: "completed", at: Date.now() }] }));
    let blocked = true;
    window.addEventListener("audit-allow-storage", () => { blocked = false; });
    Storage.prototype.setItem = function(key, value) { if (blocked && key === k) throw new DOMException("Write denied", "QuotaExceededError"); return original.call(this, key, value); };
    Storage.prototype.removeItem = function(key) { if (blocked && key === k) throw new DOMException("Remove denied", "SecurityError"); return remove.call(this, key); };
  }, key);
  await page.goto("/workspace");
  const remember = page.getByRole("checkbox", { name: "Remember recent tools and processing activity" });
  await expect(remember).toBeChecked();
  await remember.uncheck();
  await expect(remember).not.toBeChecked();
  await expect(remember).toBeDisabled();
  await expect(page.getByRole("alert").filter({ hasText: "Saved activity could not be deleted." })).toBeVisible();
  await expect(page.getByText("No activity saved.", { exact: true })).toBeVisible();
  expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)!).tracking, key)).toBe(true);
  await page.evaluate(() => window.dispatchEvent(new Event("audit-allow-storage")));
  await page.getByRole("button", { name: "Retry clearing saved activity", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Saved activity could not be deleted." })).toHaveCount(0);
  await expect(remember).toBeEnabled();
  expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)!), key)).toEqual({ tracking: false, favorites: ["/resize-image"], recent: [], history: [] });
  await expect(page.getByRole("region", { name: "Favorite tools" }).getByRole("link", { name: "Resize Image", exact: true })).toBeVisible();
});

test("workspace removes saved activity via fallback without touching theme or preset", async ({ page }) => {
  // Seed once, then block only workspace writes so a reload cannot reseed it.
  await page.goto("/workspace");
  await page.evaluate(k => {
    localStorage.setItem(k, JSON.stringify({ tracking: true, favorites: ["/resize-image"], recent: ["/crop-image"], history: [] }));
    localStorage.setItem("optimges.workflow.v1", '[{"kind":"metadata"}]');
    localStorage.setItem("optimges.theme.v1", "dark");
  }, key);
  await page.addInitScript(k => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) { if (key === k) throw new DOMException("Write denied", "QuotaExceededError"); return original.call(this, key, value); };
  }, key);
  await page.reload();
  const remember = page.getByRole("checkbox", { name: "Remember recent tools and processing activity" });
  await expect(remember).toBeChecked();
  await remember.uncheck();
  await expect(page.getByText("Saved activity was removed using a storage fallback.", { exact: false })).toBeVisible();
  expect(await page.evaluate(k => localStorage.getItem(k), key)).toBeNull();
  await expect(page.getByRole("region", { name: "Favorite tools" }).getByRole("link", { name: "Resize Image", exact: true })).toBeVisible();
  await page.reload();
  await expect(remember).not.toBeChecked();
  await expect(page.getByText("No recent tools saved.", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => [localStorage.getItem("optimges.theme.v1"), localStorage.getItem("optimges.workflow.v1")])).toEqual(["dark", '[{"kind":"metadata"}]']);
});
