import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";
import JSZip from "jszip";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVR4nGP4z8DQgA8zjAwFAJKHX8FJV0QtAAAAAElFTkSuQmCC", "base64");
const INVALID = Buffer.from("broken image fixture");
const fixture = (index: number, valid = true) => ({ name: "image-" + index + ".png", mimeType: "image/png", buffer: valid ? PNG : INVALID });
const allFiles = Array.from({ length: 8 }, (_, index) => fixture(index));
const workflowActions = (page: Page) => page.getByRole("region", { name: "Thao tác quy trình", exact: true });

async function inFirstViewport(page: Page, action: Locator) {
  await expect(action).toHaveCount(1);
  await expect(action).toBeEnabled();
  await expect(action).toBeInViewport({ ratio: 1 });
  await expect.poll(() => action.evaluate(el => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return hit !== null && el.contains(hit);
  })).toBe(true);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
}

async function download(page: Page, action: Locator) {
  await inFirstViewport(page, action);
  const waiting = page.waitForEvent("download");
  await action.click();
  const file = await waiting;
  const output = { name: file.suggestedFilename(), bytes: await readFile((await file.path())!) };
  await file.delete();
  return output;
}

async function snapshot(page: Page, label: string) {
  const path = test.info().outputPath(label + ".png");
  await page.screenshot({ path });
  await test.info().attach(label, { path, contentType: "image/png" });
}

async function keepLocal(page: Page) {
  const requests: string[] = [];
  await page.route("**/image-tools/**", route => {
    requests.push(route.request().url());
    return route.abort();
  });
  return requests;
}

for (const { width, height } of [{ width: 390, height: 844 }, { width: 1280, height: 720 }]) {
  for (const failures of [0, 2]) {
    test("VI workflow upfront Run and ZIP: " + width + ", " + (8 - failures) + "/8 ready", async ({ page }) => {
      const requests = await keepLocal(page);
      await page.setViewportSize({ width, height });
      await page.goto("/vi/image-workflow");
      await expect(page.getByRole("button", { name: "Chọn ảnh", exact: true })).toBeEnabled();
      await page.getByRole("spinbutton", { name: "Chiều rộng tối đa (px)", exact: true }).fill("4");
      await page.getByRole("combobox", { name: "Định dạng đầu ra", exact: true }).selectOption("jpg");
      await page.evaluate(() => window.scrollTo(0, 0)); // begin from top after deliberately configuring
      await page.locator('input[type="file"]').setInputFiles(Array.from({ length: 8 }, (_, index) => fixture(index, index < 8 - failures)));

      const actions = workflowActions(page);
      const replace = page.getByRole("button", { name: "Thay lô ảnh", exact: true });
      await expect(replace).toHaveClass(/bg-surface/);
      await expect(page.getByRole("button", { name: "Chọn ảnh", exact: true })).toHaveCount(0);
      await expect(actions.getByRole("status")).toHaveText("Đã chọn 8 ảnh");
      await expect(actions.getByText("Các bước: Đổi kích thước ≤ 4 px → JPG 85%", { exact: true })).toBeVisible();
      const run = actions.getByRole("button", { name: "Chạy quy trình", exact: true });
      await inFirstViewport(page, run);
      await expect(page.getByRole("button", { name: "Chạy quy trình", exact: true })).toHaveCount(1);
      if (width === 390 && failures === 0) await snapshot(page, "workflow-ready-to-run");
      await run.focus();
      await page.keyboard.press("Enter");

      await expect(actions.getByRole("status")).toHaveText((8 - failures) + "/8 hoàn tất" + (failures ? " · 2 lỗi" : ""));
      const rerun = actions.getByRole("button", { name: "Chạy lại cả lô", exact: true });
      await expect(rerun).toBeFocused();
      await expect(rerun).toHaveAccessibleDescription("Chạy lại cả lô sẽ thay thế kết quả hiện tại.");
      await page.keyboard.press("Shift+Tab");
      const save = actions.getByRole("button", { name: "Tải tất cả (ZIP)", exact: true });
      await expect(save).toBeFocused();
      await inFirstViewport(page, save);
      await expect(page.getByRole("button", { name: "Tải tất cả (ZIP)", exact: true })).toHaveCount(1);
      await snapshot(page, failures ? "workflow-partial-result" : "workflow-all-results");
      const archive = await download(page, save);
      expect(archive.name).toBe("workflow-images.zip");
      const zip = await JSZip.loadAsync(archive.bytes);
      const expected = Array.from({ length: 8 - failures }, (_, index) => "image-" + index + "_workflow.jpg");
      expect(Object.keys(zip.files).sort()).toEqual(expected);
      for (const filename of expected) {
        const entry = await zip.file(filename)!.async("nodebuffer");
        expect([...entry.subarray(0, 3)]).toEqual([255, 216, 255]);
        const dimensions = await page.evaluate(async encoded => {
          const image = await createImageBitmap(new Blob([Uint8Array.from(atob(encoded), c => c.charCodeAt(0))], { type: "image/jpeg" }));
          try { return [image.width, image.height]; } finally { image.close(); }
        }, entry.toString("base64"));
        expect(dimensions).toEqual([4, 4]);
      }
      if (width === 390 && failures === 0) {
        const chooser = page.waitForEvent("filechooser");
        await replace.click();
        await (await chooser).setFiles(fixture(8));
        await expect(actions.getByRole("status")).toHaveText("Đã chọn 1 ảnh");
        await expect(save).toHaveCount(0);
        await expect(page.getByText("image-0.png", { exact: true })).toHaveCount(0);
        await expect(page.getByText("image-8.png", { exact: true })).toBeVisible();
      }
      expect(requests).toEqual([]);
    });
  }
}

test("workflow exposes validation, all-failed recovery, and accessible settings navigation", async ({ page }) => {
  await keepLocal(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/vi/image-workflow");
  await page.locator('input[type="file"]').setInputFiles(fixture(0, false));
  const actions = workflowActions(page);
  const settings = actions.getByRole("link", { name: "Thiết lập quy trình", exact: true });
  await settings.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#workflow-settings$/);
  await expect(page.locator("#workflow-settings")).toBeFocused();
  const width = page.getByRole("spinbutton", { name: "Chiều rộng tối đa (px)", exact: true });
  await width.fill("9999");
  await expect(page.locator("#workflow-settings").getByText("Dùng chiều rộng 1–4096 và chất lượng 10–100.", { exact: true })).toBeVisible();
  const back = page.getByRole("link", { name: "Về nút thao tác", exact: true });
  await back.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#workflow-actions$/);
  await expect(actions).toBeFocused();
  const run = actions.getByRole("button", { name: "Chạy quy trình", exact: true });
  await expect(run).toBeDisabled();
  await expect(actions.getByRole("alert")).toContainText("Dùng chiều rộng 1–4096 và chất lượng 10–100.");
  await expect(actions.getByRole("alert")).toBeInViewport({ ratio: 1 });
  await width.fill("4");
  await page.evaluate(() => window.scrollTo(0, 0));
  await inFirstViewport(page, run);
  await run.click();
  await expect(actions.getByRole("status")).toHaveText("0/1 hoàn tất · 1 lỗi");
  await expect(actions.getByText(/Không có ảnh nào xử lý xong/)).toBeInViewport({ ratio: 1 });
  await expect(actions.getByRole("button", { name: /Tải ảnh xuống|Tải tất cả/ })).toHaveCount(0);
  await inFirstViewport(page, actions.getByRole("button", { name: "Chạy lại cả lô", exact: true }));
});

test("workflow Stop stays upfront while a real worker step is held", async ({ page }) => {
  await keepLocal(page);
  await page.addInitScript(() => {
    const nativePost = Worker.prototype.postMessage;
    let held = false;
    Object.defineProperty(Worker.prototype, "postMessage", { configurable: true, writable: true,
      value: function(this: Worker, message: { type?: string }, options?: Transferable[] | StructuredSerializeOptions) {
        if (!held && message?.type === "resize") {
          held = true;
          window.addEventListener("workflow-release-step", () => Reflect.apply(nativePost, this, [message, options]), { once: true });
          document.documentElement.dataset.workflowStepHeld = "yes";
          return;
        }
        return Reflect.apply(nativePost, this, [message, options]);
      },
    });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/vi/image-workflow");
  await page.locator('input[type="file"]').setInputFiles(allFiles.slice(0, 2));
  const actions = workflowActions(page);
  const run = actions.getByRole("button", { name: "Chạy quy trình", exact: true });
  await inFirstViewport(page, run);
  await run.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-workflow-step-held", "yes");
  const stop = actions.getByRole("button", { name: "Dừng sau bước hiện tại", exact: true });
  await expect(actions.getByRole("status")).toHaveText("Đang xử lý ảnh… 0/2");
  await expect(page.getByRole("button", { name: "Thay lô ảnh", exact: true })).toBeDisabled();
  await inFirstViewport(page, stop);
  await expect(stop).toBeFocused();
  await expect(actions.getByRole("button", { name: /Tải ảnh xuống|Tải tất cả/ })).toHaveCount(0);
  await snapshot(page, "workflow-running-stop");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  const settings = actions.getByRole("link", { name: "Thiết lập quy trình", exact: true });
  await expect(settings).toBeFocused();
  await page.evaluate(() => window.dispatchEvent(new Event("workflow-release-step")));
  await expect(actions.getByRole("status")).toHaveText("0/2 hoàn tất · 2 đã dừng");
  await expect(settings).toBeFocused();
  await inFirstViewport(page, actions.getByRole("button", { name: "Chạy lại cả lô", exact: true }));
});

for (const { width, height, failures } of [{ width: 390, height: 844, failures: 8 }, { width: 1280, height: 720, failures: 2 }]) {
  test("Target 100 KB upfront Retry sends only actual failed files: " + failures, async ({ page }) => {
    const posts: string[][] = [];
    let releaseRetry!: () => void;
    const retryGate = new Promise<void>(resolve => { releaseRetry = resolve; });
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "x-locale,x-job-token,content-type", "access-control-allow-methods": "GET,POST,OPTIONS" };
    await page.addInitScript(() => Object.defineProperty(window, "EventSource", { value: undefined, configurable: true }));
    await page.route("**/image-tools/**", async route => {
      const req = route.request();
      const path = new URL(req.url()).pathname;
      if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
      if (path.endsWith("/infrastructure/deep-compression") && req.method() === "POST") {
        posts.push([...(req.postData() ?? "").matchAll(/filename="([^"]+)"/g)].map(match => match[1]));
        return route.fulfill({ json: { id: String(posts.length) }, headers });
      }
      if (path.endsWith("/artifacts/output.png")) return route.fulfill({ body: PNG, contentType: "image/png", headers });
      const job = path.match(/\/jobs\/(\d+)$/);
      if (job) {
        const initial = job[1] === "1";
        if (!initial) await retryGate;
        const items = Array.from({ length: initial ? 8 : failures }, (_, index) => initial && index >= 8 - failures
          ? { index, status: "failed", error: "Fixture compression failure" }
          : { index, status: "completed", compressedUrl: "/image-tools/artifacts/output.png" });
        return route.fulfill({ json: { id: job[1], status: "completed", progress: 100, output: { items } }, headers });
      }
      return route.fulfill({ status: 404, headers });
    });
    await page.setViewportSize({ width, height });
    await page.goto("/vi/compress-image-to/100kb");
    await expect(page.getByRole("button", { name: "Chọn ảnh", exact: true })).toBeEnabled();
    await page.locator('input[type="file"]').setInputFiles(allFiles);
    const replace = page.getByRole("button", { name: "Thay lô ảnh", exact: true });
    await expect(replace).toHaveClass(/bg-surface/);
    await expect(page.getByRole("button", { name: "Chọn ảnh", exact: true })).toHaveCount(0);
    const compress = page.getByRole("button", { name: /^Nén về 100\s*KB$/ });
    await inFirstViewport(page, compress);
    await compress.click();
    const retry = page.getByRole("button", { name: "Thử lại (" + failures + ")", exact: true });
    await inFirstViewport(page, retry);
    await expect(page.getByText(failures + "/8 ảnh nén thất bại. Thử lại chỉ xử lý các ảnh lỗi.", { exact: true })).toBeInViewport({ ratio: 1 });
    const downloadAll = page.getByRole("button", { name: "Tải tất cả (ZIP)", exact: true });
    if (failures === 8) {
      await expect(downloadAll).toHaveCount(0);
    } else {
      await inFirstViewport(page, downloadAll);
      const earlier = await download(page, downloadAll);
      const zip = await JSZip.loadAsync(earlier.bytes);
      expect(Object.keys(zip.files).sort()).toEqual(allFiles.slice(0, 6).map(x => x.name.replace(".png", "_100kb.png")));
    }
    await snapshot(page, failures === 8 ? "target-all-failed-retry" : "target-partial-ready-retry");
    await retry.click();
    try {
      await expect(page.getByText("Đang thử lại ảnh lỗi…", { exact: true })).toBeInViewport({ ratio: 1 });
    } finally { releaseRetry(); }
    await expect(retry).toHaveCount(0);
    const completed = await download(page, downloadAll);
    expect(completed.name).toBe("compressed-100kb.zip");
    expect(posts).toEqual([allFiles.map(x => x.name), allFiles.slice(8 - failures).map(x => x.name)]);
    const zip = await JSZip.loadAsync(completed.bytes);
    const expected = allFiles.map(x => x.name.replace(".png", "_100kb.png"));
    expect(Object.keys(zip.files).sort()).toEqual(expected);
    for (const name of expected) expect(await zip.file(name)!.async("nodebuffer")).toEqual(PNG);
    await snapshot(page, "target-recovered-download");
    if (failures === 8) {
      const chooser = page.waitForEvent("filechooser");
      await replace.click();
      await (await chooser).setFiles(fixture(8));
      await expect(downloadAll).toHaveCount(0);
      const rows = page.getByRole("region", { name: "Ảnh của bạn", exact: true });
      await expect(rows.getByText("image-0.png", { exact: true })).toHaveCount(0);
      await expect(rows.getByText("image-8.png", { exact: true })).toBeVisible();
      expect(posts).toHaveLength(2);
    }
  });
}

