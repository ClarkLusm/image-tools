import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVR4nGP4z8DQgA8zjAwFAJKHX8FJV0QtAAAAAElFTkSuQmCC", "base64");

// A valid PNG tEXt chunk with a synthetic metadata marker. The source
// contains the marker; the actual worker-produced download must not.
function pngWithMetadata() {
  const data = Buffer.from("Comment\0optimges-test-private-metadata", "ascii");
  const typeAndData = Buffer.concat([Buffer.from("tEXt"), data]);
  let crc = 0xffffffff;
  for (const byte of typeAndData) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  return Buffer.concat([PNG.subarray(0, -12), length, typeAndData, checksum, PNG.subarray(-12)]);
}

test("metadata editor exports a re-encoded PNG without the source text metadata", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const apiCalls: string[] = [];
  page.on("request", (request) => { if (request.url().includes("/image-tools/")) apiCalls.push(request.url()); });
  await page.goto("/remove-metadata");
  const source = pngWithMetadata();
  expect(source.includes("optimges-test-private-metadata")).toBe(true);
  await page.locator('input[type="file"]').setInputFiles({ name: "private.png", mimeType: "image/png", buffer: source });
  const action = page.getByRole("button", { name: "Remove All Metadata", exact: true });
  await expect(action).toBeEnabled();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await action.click();
  await expect(page.getByRole("img", { name: "Output preview", exact: true })).toBeVisible();
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download cleaned image", exact: true }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe("private_clean.png");
  const bytes = await readFile((await download.path()) as string);
  expect(bytes.subarray(0, 8).equals(PNG.subarray(0, 8))).toBe(true);
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([8, 8]);
  expect(bytes.includes("optimges-test-private-metadata")).toBe(false);
  expect(apiCalls).toEqual([]);
  await page.getByRole("button", { name: "Clean Another", exact: true }).click();
  await expect(page.getByRole("button", { name: "Select image", exact: true })).toBeVisible();
});

test("metadata editor rejects corrupt images and recovers with a valid replacement", async ({ page }) => {
  await page.goto("/remove-metadata");
  // Limit alerts to the tool, excluding framework-level route announcements.
  const tool = page.locator("[data-tool-active-image]");
  const picker = page.locator('input[type="file"]');
  await picker.setInputFiles({ name: "corrupt.png", mimeType: "image/png", buffer: Buffer.from("not a PNG") });
  const action = tool.getByRole("button", { name: "Remove All Metadata", exact: true });
  await expect(tool.getByRole("alert").filter({ hasText: "This image could not be opened." })).toBeVisible();
  await expect(action).toBeDisabled();
  await picker.setInputFiles({ name: "valid.png", mimeType: "image/png", buffer: PNG });
  await expect(action).toBeEnabled();
  await expect(tool.getByRole("alert")).toHaveCount(0);
  const preview = tool.getByRole("img", { name: "valid.png", exact: true });
  await expect(preview).toBeVisible();
  await expect.poll(() => preview.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(8);
  await action.click();
  await expect(tool.getByRole("img", { name: "Output preview", exact: true })).toBeVisible();
  await expect(tool.getByRole("alert")).toHaveCount(0);
});

for (const locale of [
  { prefix: "", code: "en", action: "Remove All Metadata" },
  { prefix: "/vi", code: "vi", action: "Xóa toàn bộ metadata" },
  { prefix: "/de", code: "de", action: "Alle Metadaten entfernen" },
] as const) {
  test(`homepage responsive and SEO audit in ${locale.code}`, async ({ page }) => {
    await page.goto(locale.prefix || "/");
    await expect(page.locator("html")).toHaveAttribute("lang", locale.code);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    expect(new URL(canonical!).pathname.replace(/\/$/, "")).toBe(locale.prefix);
    for (const code of ["en", "vi", "de", "x-default"]) {
      await expect(page.locator(`link[rel="alternate"][hreflang="${code}"]`)).toHaveCount(1);
    }
    for (const width of [320, 390, 768, 1024, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), { message: `${locale.code} overflow at ${width}px` }).toBe(true);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const header = page.locator("header").first();
      const controls = header.getByRole("button");
      const visible = await controls.filter({ visible: true }).all();
      for (const button of visible) {
        const bounds = await button.boundingBox();
        expect(bounds?.height ?? 0).toBeGreaterThanOrEqual(44);
      }
    }
    await page.goto(`${locale.prefix}/remove-metadata`);
    await page.locator('input[type="file"]').setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: PNG });
    await expect(page.getByRole("button", { name: locale.action, exact: true })).toBeEnabled();
  });
}

test("FAQ controls have valid accessible relationships and keyboard toggle", async ({ page }) => {
  await page.goto("/");
  const faq = page.locator("main h3 > button[aria-expanded][aria-controls]").first();
  await expect(faq).toHaveAttribute("aria-expanded", "true");
  const panelId = await faq.getAttribute("aria-controls");
  // Resolve the exact ID without CSS escaping React's generated ID.
  const answer = page.locator(`[id="${panelId}"]`);
  await expect(answer).toBeVisible();
  await expect(answer).toHaveAttribute("aria-labelledby", (await faq.getAttribute("id"))!);
  await faq.focus();
  await faq.press("Enter");
  await expect(faq).toHaveAttribute("aria-expanded", "false");
  await expect(answer).toBeHidden();
  await faq.press("Space");
  await expect(answer).toBeVisible();
  await expect(faq).toBeFocused();
});
