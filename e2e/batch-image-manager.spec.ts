import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import JSZip from "jszip";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVR4nGP4z8DQgA8zjAwFAJKHX8FJV0QtAAAAAElFTkSuQmCC", "base64");
const image = (name: string) => ({ name, mimeType: "image/png", buffer: PNG });
const row = (page: Page, name: string) => page.locator("[data-batch-file-row]").filter({ has: page.getByText(name, { exact: true }) });
const group = (page: Page) => page.getByRole("region", { name: "Manage images", exact: true });

async function groupDownload(page: Page, count: number) {
  const pending = page.waitForEvent("download");
  await group(page).getByRole("button", { name: "Download selected (" + count + ")", exact: true }).click();
  const download = await pending;
  return { name: download.suggestedFilename(), bytes: await readFile((await download.path())!) };
}

test("batch manager sorts, inspects, downloads selected files and removes only selected IDs", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/convert-to-jpg");
  await page.locator('input[type="file"]').setInputFiles([image("photo10.png"), image("photo2.png"), image("photo1.png")]);
  const region = page.getByRole("region", { name: "Your images", exact: true });
  await expect(region.getByText("Ready", { exact: true })).toHaveCount(3);
  const manager = group(page);
  await manager.getByRole("combobox", { name: "Sort images" }).selectOption("name");
  await expect(region.locator("[data-batch-file-row] p[title]")).toHaveText(["photo1.png", "photo2.png", "photo10.png"]);
  await row(page, "photo2.png").getByRole("button", { name: "Inspect photo2.png" }).click();
  const inspector = page.getByRole("region", { name: "Image details" });
  await expect(inspector.getByRole("img", { name: "Original preview: photo2.png" })).toBeVisible();
  await expect(inspector.getByText("Original dimensions: 8 × 8 px")).toBeVisible();
  const outputPreview = inspector.getByRole("img", { name: "Result preview: photo2.png" });
  await expect(outputPreview).toBeVisible();
  await expect(inspector.getByText("Result dimensions: 8 × 8 px")).toBeVisible();
  const outputUrl = await outputPreview.getAttribute("src");
  expect(outputUrl).toMatch(/^blob:/);
  await inspector.getByRole("button", { name: "Close details" }).click();
  await expect(inspector).toHaveCount(0);
  expect(await page.evaluate(async url => {
    try { await fetch(url!); return false; } catch { return true; }
  }, outputUrl)).toBe(true);
  await row(page, "photo2.png").getByRole("button", { name: "Inspect photo2.png" }).click();
  await expect(inspector.getByRole("img", { name: "Result preview: photo2.png" })).toBeVisible();
  await expect(inspector.getByText(/image\/jpeg/)).toBeVisible();
  await row(page, "photo2.png").getByRole("checkbox").check();
  await row(page, "photo10.png").getByRole("checkbox").check();
  await expect(manager.getByRole("status")).toHaveText("2 selected · 3 of 3 shown");
  await manager.getByRole("combobox", { name: "Filter status" }).selectOption("failed");
  await expect(region.locator("[data-batch-file-row]")).toHaveCount(0);
  await expect(manager.getByRole("status")).toContainText("2 selected outside filter");
  await expect(manager.getByText("No images match the filter.")).toBeVisible();
  await manager.getByRole("combobox", { name: "Filter status" }).selectOption("done");
  await expect(row(page, "photo2.png").getByRole("checkbox")).toBeChecked();
  await page.getByRole("textbox", { name: "File name prefix", exact: true }).fill("site");
  await page.getByRole("textbox", { name: "ZIP file name (without extension)", exact: true }).fill("selected.assets");
  const archive = await groupDownload(page, 2);
  const zip = await JSZip.loadAsync(archive.bytes);
  expect(archive.name).toBe("selected.assets.zip");
  expect(Object.keys(zip.files).sort()).toEqual(["site_photo10.jpg", "site_photo2.jpg"]);
  expect([...(await zip.file("site_photo2.jpg")!.async("uint8array")).slice(0, 3)]).toEqual([255, 216, 255]);
  await test.info().attach("batch-manager-mobile", { body: await page.screenshot(), contentType: "image/png" });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await manager.getByRole("button", { name: "Remove selected (2)", exact: true }).click();
  await expect(region.locator("[data-batch-file-row]")).toHaveCount(1);
  await expect(row(page, "photo1.png")).toBeVisible();
  await expect(inspector).toHaveCount(0);
  await expect(manager.getByRole("status")).toHaveText("0 selected · 1 of 1 shown");
  await manager.getByRole("button", { name: "Select visible images" }).click();
  await expect(row(page, "photo1.png").getByRole("checkbox")).toBeChecked();
  await manager.getByRole("button", { name: "Clear selection" }).click();
  await expect(row(page, "photo1.png").getByRole("checkbox")).not.toBeChecked();
});

test("applying quality to one selected converter output leaves other applied settings unchanged", async ({ page }) => {
  await page.goto("/convert-to-jpg");
  await page.getByRole("button", { name: "Toggle quality settings", exact: true }).click();
  await page.locator('input[type="file"]').setInputFiles([image("first.png"), image("second.png")]);
  const results = page.getByRole("region", { name: "Your images", exact: true });
  await expect(results.getByText("Ready", { exact: true })).toHaveCount(2);
  await expect(row(page, "first.png").getByText(/Quality 92%/)).toBeVisible();
  await expect(row(page, "second.png").getByText(/Quality 92%/)).toBeVisible();
  await row(page, "first.png").getByRole("checkbox").check();
  await page.getByRole("slider").press("Home");
  await group(page).getByRole("button", { name: "Apply quality to selected (1)", exact: true }).click();
  await expect(row(page, "first.png").getByText("Ready", { exact: true })).toBeVisible();
  await expect(row(page, "first.png").getByText(/Quality 10%/)).toBeVisible();
  await expect(row(page, "second.png").getByText(/Quality 92%/)).toBeVisible();
  await page.getByRole("textbox", { name: "File name prefix", exact: true }).fill("web");
  const output = await groupDownload(page, 1);
  expect(output.name).toBe("web_first.jpg");
  expect([...output.bytes.subarray(0, 3)]).toEqual([255, 216, 255]);
});

test("target compression processes selected pending originals, retries selected failures and resets on replacement", async ({ page }) => {
  const submissions: string[] = [];
  const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "x-locale,x-job-token,content-type", "access-control-allow-methods": "GET,POST,OPTIONS" };
  await page.addInitScript(() => Object.defineProperty(window, "EventSource", { value: undefined, configurable: true }));
  await page.route("**/image-tools/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() === "OPTIONS") await route.fulfill({ status: 204, headers });
    else if (path.endsWith("/infrastructure/deep-compression") && request.method() === "POST") {
      submissions.push(request.postData() ?? "");
      await route.fulfill({ json: { id: String(submissions.length) }, headers });
    } else if (path.endsWith("/artifacts/selected.png")) await route.fulfill({ contentType: "image/png", body: PNG, headers });
    else if (/\/jobs\/\d+$/.test(path)) {
      const id = path.split("/").pop();
      const items = id === "1" ? [{ index: 0, status: "failed", error: "Synthetic failure" }] : [{ index: 0, status: "completed", compressedUrl: "/image-tools/artifacts/selected.png" }];
      await route.fulfill({ json: { id, status: "completed", progress: 100, output: { items } }, headers });
    } else await route.fulfill({ status: 404, headers });
  });
  await page.goto("/compress-image-to/100kb");
  await page.locator('input[type="file"]').setInputFiles([image("first.png"), image("second.png")]);
  await row(page, "second.png").getByRole("checkbox").check();
  await group(page).getByRole("button", { name: "Process selected (1)", exact: true }).click();
  await expect(row(page, "second.png").getByText("Synthetic failure")).toBeVisible();
  await expect(row(page, "first.png").getByText("Waiting", { exact: true })).toBeVisible();
  expect(submissions[0]).toContain('filename="second.png"');
  expect(submissions[0]).not.toContain('filename="first.png"');
  await group(page).getByRole("combobox", { name: "Filter status" }).selectOption("failed");
  await expect(row(page, "first.png")).toHaveCount(0);
  await group(page).getByRole("button", { name: "Retry selected (1)", exact: true }).click();
  // The selected row leaves the failed filter after successful retry.
  await expect(group(page).getByRole("button", { name: "Download selected (1)", exact: true })).toBeEnabled();
  await expect(group(page).getByRole("status")).toContainText("1 selected outside filter");
  expect(submissions[1]).toContain('filename="second.png"');
  expect(submissions[1]).not.toContain('filename="first.png"');
  expect(submissions).toHaveLength(2);
  await page.getByRole("textbox", { name: "File name prefix", exact: true }).fill("target");
  const output = await groupDownload(page, 1);
  expect(output.name).toBe("target_second_100kb.png");
  expect(output.bytes.equals(PNG)).toBe(true);
  await page.locator('input[type="file"]').setInputFiles(image("replacement.png"));
  await expect(group(page).getByRole("combobox", { name: "Filter status" })).toHaveValue("all");
  await expect(group(page).getByRole("status")).toHaveText("0 selected · 1 of 1 shown");
  await expect(row(page, "replacement.png").getByRole("checkbox")).not.toBeChecked();
});

test("regular compression selection limits group download and recompression", async ({ page }) => {
  const submissions: string[] = [];
  const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "x-locale,x-job-token,content-type", "access-control-allow-methods": "GET,POST,OPTIONS" };
  await page.addInitScript(() => Object.defineProperty(window, "EventSource", { value: undefined, configurable: true }));
  await page.route("**/image-tools/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() === "OPTIONS") await route.fulfill({ status: 204, headers });
    else if (path.endsWith("/infrastructure/deep-compression") && request.method() === "POST") {
      submissions.push(request.postData() ?? "");
      await route.fulfill({ json: { id: String(submissions.length) }, headers });
    } else if (path.endsWith("/artifacts/selected.png")) await route.fulfill({ contentType: "image/png", body: PNG, headers });
    else if (/\/jobs\/\d+$/.test(path)) {
      const id = path.split("/").pop();
      const items = Array.from({ length: id === "1" ? 2 : 1 }, (_, index) => ({ index, status: "completed", compressedUrl: "/image-tools/artifacts/selected.png" }));
      await route.fulfill({ json: { id, status: "completed", progress: 100, output: { items } }, headers });
    } else await route.fulfill({ status: 404, headers });
  });
  await page.goto("/compress-image");
  await page.locator('input[type="file"]').setInputFiles([image("first.png"), image("second.png")]);
  await expect(row(page, "first.png").getByText("Done", { exact: true })).toBeVisible();
  await expect(row(page, "second.png").getByText("Done", { exact: true })).toBeVisible();
  await row(page, "second.png").getByRole("checkbox").check();
  await page.getByRole("textbox", { name: "File name prefix", exact: true }).fill("compressed");
  const output = await groupDownload(page, 1);
  expect(output.name).toBe("compressed_second_compressed.png");
  expect(output.bytes.equals(PNG)).toBe(true);
  await page.getByRole("button", { name: /Smaller File/ }).click();
  await group(page).getByRole("button", { name: "Apply quality to selected (1)", exact: true }).click();
  await expect(row(page, "second.png").getByText("Done", { exact: true })).toBeVisible();
  await expect(row(page, "second.png").getByText(/Quality 68%/)).toBeVisible();
  await expect(row(page, "first.png").getByText(/Quality 82%/)).toBeVisible();
  expect(submissions[1]).toContain('filename="second.png"');
  expect(submissions[1]).not.toContain('filename="first.png"');
  expect(submissions).toHaveLength(2);
});

for (const [locale, title, filter, sort] of [
  ["vi", "Quản lý ảnh", "Lọc trạng thái", "Sắp xếp ảnh"],
  ["de", "Bilder verwalten", "Status filtern", "Bilder sortieren"],
]) {
  test("localized manager controls: " + locale, async ({ page }) => {
    await page.goto("/" + locale + "/convert-to-jpg");
    await page.locator('input[type="file"]').setInputFiles(image("local.png"));
    const panel = page.getByRole("region", { name: title, exact: true });
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("combobox", { name: filter })).toBeVisible();
    await panel.getByRole("combobox", { name: sort }).selectOption("name");
    await expect(panel.getByRole("combobox", { name: sort })).toHaveValue("name");
  });
}


test("large appended batch windows rows, retains selection and offers a full accessible list", async ({ page }) => {
  await page.goto("/convert-to-jpg");
  const input = page.locator('input[type="file"]');
  const files = Array.from({ length: 20 }, (_, i) => image("window-" + String(i).padStart(2, "0") + ".png"));
  await input.setInputFiles(files.slice(0, 10));
  await expect(row(page, "window-09.png").getByText("Ready", { exact: true })).toBeVisible();
  await row(page, "window-00.png").getByRole("checkbox").check();
  await expect(input).toBeEnabled();
  await input.setInputFiles(files.slice(10));
  const viewport = page.locator("[data-batch-virtual-viewport]");
  await expect(viewport).toBeVisible();
  await expect(group(page).getByRole("status")).toContainText("1 selected");
  await expect.poll(() => viewport.locator("[data-batch-file-row]").count()).toBeLessThan(20);
  await expect(input).toBeEnabled();
  const firstCheck = row(page, "window-00.png").getByRole("checkbox");
  await firstCheck.focus();
  await expect(firstCheck).toBeFocused();
  await expect.poll(async () => {
    await viewport.evaluate(element => { element.scrollTop = element.scrollHeight; });
    return row(page, "window-19.png").getByText("Ready", { exact: true }).count();
  }).toBe(1);
  await expect(firstCheck).toBeFocused();
  await expect(firstCheck).toBeChecked();
  await page.getByRole("button", { name: "Show all images", exact: true }).click();
  await expect(page.getByRole("region", { name: "Your images" }).locator("[data-batch-file-row]")).toHaveCount(20);
  await expect(row(page, "window-00.png").getByRole("checkbox")).toBeChecked();
});
