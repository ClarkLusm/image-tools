import { expect, test } from "@playwright/test";

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVR4nGP4z8DQgA8zjAwFAJKHX8FJV0QtAAAAAElFTkSuQmCC";
const image = (name: string) => ({ name, mimeType: "image/png", buffer: Buffer.from(PNG, "base64") });

test("compression workspace preserves applied quality, handles partial success and retries without duplicate rows", async ({ page }) => {
  const submitted: string[] = [];
  const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "x-locale,x-job-token,content-type", "access-control-allow-methods": "GET,POST,OPTIONS" };
  // Force the existing polling fallback for deterministic mocked API responses.
  await page.addInitScript(() => Object.defineProperty(window, "EventSource", { value: undefined, configurable: true }));
  await page.route("**/image-tools/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers });
    } else if (path.endsWith("/infrastructure/deep-compression") && request.method() === "POST") {
      submitted.push(request.postData() ?? "");
      await route.fulfill({ json: { id: String(submitted.length) }, headers });
    } else if (path.includes("/artifacts/")) {
      await route.fulfill({ contentType: "image/png", body: Buffer.from(PNG, "base64"), headers });
    } else if (/\/jobs\/\d+$/.test(path)) {
      const id = Number(path.split("/").pop());
      const count = id === 2 ? 1 : 2;
      const items = Array.from({ length: count }, (_, index) =>
        id === 1 && index === 1
          ? { index, status: "failed", error: "Mock compression failure" }
          : { index, status: "completed", compressedUrl: `/image-tools/artifacts/${id}-${index}.png` });
      await route.fulfill({ json: { id: String(id), status: "completed", progress: 100, output: { items } }, headers });
    } else {
      await route.fulfill({ status: 404, headers });
    }
  });

  await page.goto("/compress-image");
  await expect(page.getByRole("button", { name: /Balanced/ })).toHaveAttribute("aria-pressed", "true");
  await page.locator('input[type="file"]').setInputFiles([image("first.png"), image("second.png"), { name: "invalid.txt", mimeType: "text/plain", buffer: Buffer.from("invalid") }]);
  const results = page.getByRole("region", { name: "Your images", exact: true });
  await expect(results.getByText("first.png", { exact: true })).toBeVisible();
  await expect(results.getByText("Mock compression failure")).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "Some files were skipped" })).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Batch Progress" })).toHaveAttribute("aria-valuenow", "100");
  await expect(page.getByRole("button", { name: "Download Image", exact: true })).toBeEnabled();
  expect(submitted[0]).toMatch(/name="quality"\r?\n\r?\n82/);

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download Image", exact: true }).click();
  expect((await download).suggestedFilename()).toBe("first_compressed.png");
  await page.getByRole("textbox", { name: "File name prefix", exact: true }).fill("site");
  const renamed = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download Image", exact: true }).click();
  expect((await renamed).suggestedFilename()).toBe("site_first_compressed.png");
  expect(submitted).toHaveLength(1);

  await page.getByRole("button", { name: "Retry (1)", exact: true }).click();
  await expect(page.getByRole("button", { name: "Download All (ZIP)", exact: true })).toBeEnabled();
  await expect(results.getByText("second.png", { exact: true })).toHaveCount(1);
  expect(submitted[1]).toMatch(/name="quality"\r?\n\r?\n82/);

  await page.getByRole("button", { name: /Smaller File/ }).click();
  await expect(results.getByText(/Quality 82%/)).toHaveCount(2);
  await page.getByRole("button", { name: "Recompress (2)", exact: true }).click();
  await expect(results.getByText(/Quality 68%/)).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Download All (ZIP)", exact: true })).toBeEnabled();
  expect(submitted[2]).toMatch(/name="quality"\r?\n\r?\n68/);
  await expect(page.getByRole("textbox", { name: "File name prefix", exact: true })).toHaveValue("site");
  await expect(results.getByText("first.png", { exact: true })).toHaveCount(1);
  await expect(results.getByText("second.png", { exact: true })).toHaveCount(1);
});
