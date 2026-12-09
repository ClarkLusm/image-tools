import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import JSZip from "jszip";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVR4nGP4z8DQgA8zjAwFAJKHX8FJV0QtAAAAAElFTkSuQmCC", "base64");
const image = (name: string) => ({ name, mimeType: "image/png", buffer: PNG });

for (const locale of [
  { path: "/", title: "Free Online Image Tools", picker: "Select images", settings: "Compression Settings", links: "Quick image tools", subtitle: "Compress, convert, resize, crop and optimize images in one toolkit. Start with quick compression below or choose a dedicated tool.", advanced: "Advanced Compress", convert: "Convert", directory: "All image tools", disclosure: "Images are uploaded to the server for processing.", removed: "Choose or drop images to start compression automatically." },
  { path: "/vi", title: "Bộ công cụ ảnh trực tuyến miễn phí", picker: "Chọn ảnh", settings: "Cài đặt nén", links: "Công cụ ảnh nhanh", subtitle: "Nén, chuyển đổi, thay đổi kích thước, cắt và tối ưu ảnh trong một bộ công cụ. Nén nhanh bên dưới hoặc chọn công cụ chuyên dụng.", advanced: "Nén nâng cao", convert: "Chuyển đổi", directory: "Tất cả công cụ ảnh", disclosure: "Ảnh được gửi đến máy chủ để xử lý.", removed: "Chọn hoặc kéo thả ảnh để tự động nén." },
  { path: "/de", title: "Kostenlose Online-Bildtools", picker: "Bilder auswählen", settings: "Komprimierungseinstellungen", links: "Schnelle Bildtools", subtitle: "Bilder mit einem Toolkit komprimieren, konvertieren, skalieren, zuschneiden und optimieren. Starte unten mit der Schnellkomprimierung oder wähle ein Spezialtool.", advanced: "Erweitert komprimieren", convert: "Konvertieren", directory: "Alle Bildtools", disclosure: "Bilder werden zur Verarbeitung auf den Server hochgeladen.", removed: "Wähle Bilder aus oder ziehe sie hierher, um die Komprimierung automatisch zu starten." },
]) {
  test("homepage has immediately usable compact compressor in " + locale.path, async ({ page }) => {
    let apiCalls = 0;
    await page.route("**/image-tools/**", route => { apiCalls++; return route.abort(); });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(locale.path);
    const region = page.getByRole("region", { name: locale.title, exact: true });
    await expect(page.getByRole("heading", { level: 1, name: locale.title, exact: true })).toBeVisible();
    await expect(region.getByText(locale.subtitle, { exact: true })).toBeVisible();
    await expect(region.getByRole("button", { name: locale.picker, exact: true })).toBeEnabled();
    await expect(region.getByRole("heading", { name: locale.settings, exact: true })).toHaveCount(0);
    await expect(region.getByRole("slider")).toHaveCount(0);
    await expect(region.getByText(locale.removed, { exact: false })).toHaveCount(0);
    await expect(region.getByText(locale.disclosure, { exact: true })).toHaveCount(1);
    await expect(region.getByText(locale.disclosure, { exact: true })).toBeVisible();
    const quickLinks = region.getByRole("navigation", { name: locale.links });
    await expect(quickLinks.getByRole("link")).toHaveCount(5);
    await expect(quickLinks.getByRole("link", { name: locale.advanced, exact: true })).toBeVisible();
    const convert = quickLinks.getByRole("link", { name: locale.convert, exact: true });
    await expect(convert).toHaveAttribute("href", "#convert-tools");
    const directory = page.getByRole("region", { name: locale.directory, exact: true });
    await expect(directory).toBeVisible();
    expect(await directory.evaluate(el => Boolean(el.compareDocumentPosition(document.querySelector('section[aria-labelledby="home-toolkit-heading"]')!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
    const prefix = locale.path === "/" ? "" : locale.path;
    for (const path of ["/compress-image", "/resize-image", "/crop-image", "/upscale-image"]) {
      await expect(quickLinks.locator('a[href="' + prefix + path + '"]')).toBeVisible();
    }
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
      expect(await quickLinks.evaluate(el => [...el.querySelectorAll("a")].every(link => { const r = link.getBoundingClientRect(); return r.left >= 0 && r.right <= document.documentElement.clientWidth + 1; }))).toBe(true);
    }
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
    await test.info().attach("quick-compress-dark", { body: await region.screenshot(), contentType: "image/png" });
    expect(apiCalls).toBe(0);
    await convert.click();
    await expect(page).toHaveURL(/#convert-tools$/);
    const formats = page.locator("#convert-tools");
    await expect(formats).toBeInViewport();
    for (const path of ["/convert-to-jpg", "/convert-to-png", "/convert-to-webp", "/convert-to-svg"]) {
      await expect(formats.locator('a[href="' + prefix + path + '"]')).toBeVisible();
    }
    await quickLinks.getByRole("link", { name: locale.advanced, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(prefix + "/compress-image$"));
    await expect(page.getByRole("heading", { name: locale.settings, exact: true })).toBeVisible();
    await expect(page.getByRole("slider")).toHaveCount(1);
    expect(apiCalls).toBe(0);
  });
}

test("homepage automatically compresses a batch at the default quality, retries and downloads without settings", async ({ page }) => {
  const submissions: string[] = [];
  const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "x-locale,x-job-token,content-type", "access-control-allow-methods": "GET,POST,OPTIONS" };
  await page.addInitScript(() => Object.defineProperty(window, "EventSource", { value: undefined, configurable: true }));
  await page.route("**/image-tools/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (path.endsWith("/infrastructure/deep-compression") && request.method() === "POST") {
      submissions.push(request.postData() ?? "");
      return route.fulfill({ json: { id: String(submissions.length) }, headers });
    }
    if (path.includes("/artifacts/")) return route.fulfill({ contentType: "image/png", body: PNG, headers });
    if (/\/jobs\/\d+$/.test(path)) {
      const id = Number(path.split("/").pop());
      const items = Array.from({ length: id === 1 ? 2 : 1 }, (_, index) => id === 1 && index === 1
        ? { index, status: "failed", error: "Mock compression failure" }
        : { index, status: "completed", compressedUrl: "/image-tools/artifacts/" + id + "-" + index + ".png" });
      return route.fulfill({ json: { id: String(id), status: "completed", progress: 100, output: { items } }, headers });
    }
    return route.fulfill({ status: 404, headers });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const region = page.getByRole("region", { name: "Free Online Image Tools", exact: true });
  const picker = region.locator('input[type="file"]');
  await expect(region.getByRole("button", { name: "Select images", exact: true })).toBeEnabled();
  expect(submissions).toHaveLength(0);
  await picker.setInputFiles({ name: "invalid.txt", mimeType: "text/plain", buffer: Buffer.from("invalid") });
  await expect(region.getByRole("alert")).toContainText("Unsupported format");
  expect(submissions).toHaveLength(0);
  await picker.setInputFiles([image("first.png"), image("second.png")]);
  const results = region.getByRole("region", { name: "Your images", exact: true });
  await expect(results.getByText("Mock compression failure")).toBeVisible();
  await expect(region.getByRole("progressbar", { name: "Batch Progress" })).toHaveAttribute("aria-valuenow", "100");
  const downloadOne = region.getByRole("button", { name: "Download Image", exact: true });
  await expect(downloadOne).toBeEnabled();
  expect(submissions).toHaveLength(1);
  expect(submissions[0]).toMatch(/name="quality"\r?\n\r?\n82/);
  await expect(page).toHaveURL(/\/$/);
  await expect(region.getByRole("slider")).toHaveCount(0);
  await expect(region.getByRole("heading", { name: "Batch export settings", exact: true })).toHaveCount(0);
  await expect(region.getByRole("textbox", { name: "File name prefix", exact: true })).toHaveCount(0);
  await expect(region.getByRole("button", { name: "Apply quality to selected" })).toHaveCount(0);
  const pending = page.waitForEvent("download");
  await downloadOne.click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe("first_compressed.png");
  expect(await readFile((await download.path())!)).toEqual(PNG);
  await download.delete();
  await results.getByRole("button", { name: "Retry", exact: true }).click();
  const zipButton = region.getByRole("button", { name: "Download All (ZIP)", exact: true });
  await expect(zipButton).toBeEnabled();
  expect(submissions).toHaveLength(2);
  expect(submissions[1]).toMatch(/name="quality"\r?\n\r?\n82/);
  await expect(results.getByText("second.png", { exact: true })).toHaveCount(1);
  const zipPending = page.waitForEvent("download");
  await zipButton.click();
  const zipDownload = await zipPending;
  expect(zipDownload.suggestedFilename()).toBe("compressed-images.zip");
  const zip = await JSZip.loadAsync(await readFile((await zipDownload.path())!));
  expect(Object.keys(zip.files).sort()).toEqual(["first_compressed.png", "second_compressed.png"]);
  for (const filename of Object.keys(zip.files)) expect(await zip.file(filename)!.async("nodebuffer")).toEqual(PNG);
  await zipDownload.delete();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  await test.info().attach("quick-compress-batch-mobile", { body: await region.screenshot(), contentType: "image/png" });
  await results.getByRole("button", { name: "Remove first.png", exact: true }).click();
  await expect(results.getByText("first.png", { exact: true })).toHaveCount(0);
  await results.getByRole("button", { name: "Remove second.png", exact: true }).click();
  await expect(results).toHaveCount(0);
  await expect(region.getByRole("button", { name: "Select images", exact: true })).toBeEnabled();
  expect(submissions).toHaveLength(2);
});
