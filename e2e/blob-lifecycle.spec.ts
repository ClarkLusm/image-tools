import { expect, test, type Page } from "@playwright/test";

type Probe = {
  live: Map<string, { bytes: number; mime: string }>;
  workerUrls: Set<string>;
  workerCount: number;
  created: number;
  revoked: number;
  documentId: string;
  decodeStarted: boolean;
  decodeFinished: boolean;
  releaseDecode?: () => void;
};
// The probe exists only after Playwright installs the test instrumentation.
declare global {
  interface Window {
    __qaBlobProbe?: Probe;
  }
}
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVR4nGP4z8DQgA8zjAwFAJKHX8FJV0QtAAAAAElFTkSuQmCC", "base64");

async function install(page: Page, delayDecode = false) {
  await page.addInitScript(({ delayDecode }) => {
    const probe: Probe = { live: new Map(), workerUrls: new Set(), workerCount: 0, created: 0, revoked: 0, documentId: Math.random().toString(36), decodeStarted: false, decodeFinished: false };
    window.__qaBlobProbe = probe;
    const create = URL.createObjectURL.bind(URL);
    const revoke = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = value => {
      const url = create(value);
      probe.live.set(url, { bytes: value instanceof Blob ? value.size : 0, mime: value instanceof Blob ? value.type : "non-blob" });
      probe.created++;
      return url;
    };
    URL.revokeObjectURL = url => {
      if (probe.live.delete(url)) probe.revoked++;
      revoke(url);
    };
    // The compiled worker loader may create a document-owned blob URL for its
    // script. Classify only the exact URL passed to a real Worker constructor.
    // Preserve the native constructor, options, prototype and return value.
    window.Worker = new Proxy(window.Worker, {
      construct(target, args, newTarget) {
        const worker = Reflect.construct(target, args, newTarget);
        probe.workerCount++;
        const url = String(args[0]);
        if (url.startsWith("blob:") && probe.live.has(url)) probe.workerUrls.add(url);
        return worker;
      },
    });
    if (delayDecode) {
      const decode = window.createImageBitmap.bind(window);
      window.createImageBitmap = (async (source: ImageBitmapSource, ...args: unknown[]) => {
        if (source instanceof File && source.name === "delayed.png") {
          probe.decodeStarted = true;
          await new Promise<void>(resolve => { probe.releaseDecode = resolve; });
          try { return await decode(source); }
          finally { probe.decodeFinished = true; }
        }
        return Reflect.apply(decode, window, [source, ...args]);
      }) as typeof createImageBitmap;
    }
  }, { delayDecode });
}

async function snapshot(page: Page) {
  return page.evaluate(() => {
    const p = window.__qaBlobProbe;
    if (!p) throw new Error("Blob lifecycle probe not installed");
    const entries = [...p.live.entries()];
    const imageEntries = entries.filter(([url]) => !p.workerUrls.has(url));
    const workerEntries = entries.filter(([url]) => p.workerUrls.has(url));
    return {
      live: imageEntries.map(([url]) => url),
      allLive: entries.map(([url]) => url),
      bytes: imageEntries.reduce((sum, [, value]) => sum + value.bytes, 0),
      workerLiveCount: workerEntries.length,
      workerUrlCount: p.workerUrls.size,
      workerCount: p.workerCount,
      liveKinds: entries.map(([url, value]) => ({
        owner: p.workerUrls.has(url) ? "worker-bootstrap" : "unclassified-or-image",
        mime: value.mime, bytes: value.bytes,
      })),
      created: p.created, revoked: p.revoked, documentId: p.documentId,
      decodeStarted: p.decodeStarted, decodeFinished: p.decodeFinished,
    };
  });
}
async function count(page: Page, expected: number) {
  await expect.poll(async () => (await snapshot(page)).live.length, { message: "Image and unclassified live object URLs" }).toBe(expected);
  const stats = await snapshot(page);
  expect(stats.workerCount, "Expected at most one shared Worker per document").toBeLessThanOrEqual(1);
  expect(stats.workerUrlCount, "Expected at most one Worker bootstrap URL per document").toBeLessThanOrEqual(1);
  expect(stats.created - stats.revoked).toBe(stats.allLive.length);
}
async function gone(page: Page, urls: string[]) {
  await expect.poll(async () => (await snapshot(page)).allLive.filter(url => urls.includes(url))).toEqual([]);
}
async function upload(page: Page, names: string[], bytes = PNG) {
  await page.locator('input[type="file"]').setInputFiles(names.map(name => ({ name, mimeType: "image/png", buffer: bytes })));
}
async function leave(page: Page) {
  const before = (await snapshot(page)).documentId;
  // Next Link client navigation, not a page reload (which would destroy the probe).
  await page.locator('footer a[href="/about"]').click();
  await expect(page).toHaveURL(/\/about$/);
  await expect(page.locator("h1")).toBeVisible();
  expect((await snapshot(page)).documentId).toBe(before);
}
async function report(page: Page, label: string) {
  const stats = await snapshot(page);
  await test.info().attach(label, {
    body: JSON.stringify({
      created: stats.created, revoked: stats.revoked, bytes: stats.bytes,
      liveCount: stats.live.length, totalLiveCount: stats.allLive.length,
      workerLiveCount: stats.workerLiveCount, workerUrlCount: stats.workerUrlCount,
      workerCount: stats.workerCount, liveKinds: stats.liveKinds,
      decodeStarted: stats.decodeStarted, decodeFinished: stats.decodeFinished,
    }, null, 2),
    contentType: "application/json",
  });
}

// Keep evidence on failure too, without masking the original failure or
// recording actual blob URLs, filenames, image contents, or stack traces.
test.afterEach(async ({ page }, info) => {
  if (info.status !== info.expectedStatus && !page.isClosed()) {
    await report(page, "blob-lifecycle-failure").catch(() => {});
  }
});

test("editor releases replaced, edited and reset image URLs over repeated large-pixel cycles", async ({ page }) => {
  await install(page);
  await page.goto("/resize-image");
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 2048; canvas.height = 1024;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#006386"; ctx.fillRect(0, 0, 2048, 1024);
    ctx.fillStyle = "#fff"; ctx.fillRect(512, 256, 1024, 512);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const large = Buffer.from(base64, "base64");
  const width = page.getByRole("spinbutton", { name: "Width", exact: true });
  for (let cycle = 0; cycle < 2; cycle++) {
    const createdBeforeUpload = (await snapshot(page)).created;
    await upload(page, ["large-" + cycle + ".png"], large);
    await expect(width).toHaveValue("2048");
    await count(page, 2); // uploader preview + session source reused for dimensions
    expect((await snapshot(page)).created - createdBeforeUpload).toBe(2);
    const first = (await snapshot(page)).live;
    await upload(page, ["replacement-" + cycle + ".png"], large);
    await expect(page.getByRole("img", { name: "replacement-" + cycle + ".png", exact: true })).toBeVisible();
    await expect(width).toHaveValue("2048");
    await gone(page, first);
    await count(page, 2);
    await width.fill("1024");
    await page.getByRole("button", { name: "Resize Image", exact: true }).click();
    const preview = page.getByRole("img", { name: "Output preview", exact: true });
    await expect(preview).toBeVisible();
    await count(page, 3);
    const result = (await preview.getAttribute("src"))!;
    await page.getByRole("button", { name: "Edit again", exact: true }).click();
    await gone(page, [result]);
    await count(page, 2);
    const history = page.getByRole("region", { name: "Edit history", exact: true });
    await history.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(preview).toBeVisible();
    await count(page, 3);
    const restoredUrl = (await preview.getAttribute("src"))!;
    expect(restoredUrl).not.toBe(result);
    await history.getByRole("button", { name: "Redo", exact: true }).click();
    await gone(page, [restoredUrl]);
    await count(page, 2);
    await page.getByRole("button", { name: "Resize Image", exact: true }).click();
    await expect(preview).toBeVisible();
    await count(page, 3);
    await page.getByRole("button", { name: "Resize Another", exact: true }).click();
    await expect(page.getByRole("button", { name: "Select image", exact: true })).toBeVisible();
    await count(page, 0);
  }
  await upload(page, ["unmount.png"]);
  await expect(width).toHaveValue("8");
  await count(page, 2);
  await leave(page);
  await count(page, 0);
  await report(page, "editor-url-lifecycle");
});

test("comparison revokes prior result on successful reprocessing and releases source on reset", async ({ page }) => {
  await install(page);
  await page.goto("/remove-background");
  await upload(page, ["subject.png"]);
  const action = page.getByRole("button", { name: "Remove Background", exact: true });
  await expect(action).toBeEnabled();
  await count(page, 2);
  await action.click();
  const comparison = page.getByRole("slider", { name: "Before and after comparison", exact: true });
  await expect(comparison).toBeVisible();
  await count(page, 3);
  const old = (await page.getByRole("img", { name: "Result", exact: true }).getAttribute("src"))!;
  await page.getByRole("slider", { name: "Threshold", exact: true }).press("ArrowRight");
  await page.getByRole("button", { name: "Apply settings", exact: true }).click();
  await expect(page.getByText("Threshold: 45 · Edge Softness: 18", { exact: true })).toBeVisible();
  await gone(page, [old]);
  await count(page, 3);
  await page.getByRole("button", { name: "Process Another", exact: true }).click();
  await expect(page.getByRole("button", { name: "Select image", exact: true })).toBeVisible();
  await count(page, 0);
  await report(page, "comparison-url-lifecycle");
});

test("converter batch releases removed and cleared previews then cleans up on navigation", async ({ page }) => {
  await install(page);
  await page.goto("/convert-to-jpg");
  const region = page.getByRole("region", { name: "Your images", exact: true });
  await upload(page, ["first.png", "second.png"]);
  await expect(region.getByText("Ready", { exact: true })).toHaveCount(2);
  await count(page, 2);
  await page.getByRole("button", { name: "Remove first.png", exact: true }).click();
  await expect(region.getByText("first.png", { exact: true })).toHaveCount(0);
  await count(page, 1);
  await upload(page, ["third.png"]);
  await expect(region.getByText("Ready", { exact: true })).toHaveCount(2);
  await count(page, 2);
  await page.getByRole("button", { name: "Clear list", exact: true }).click();
  await count(page, 0);
  await upload(page, ["unmount.png"]);
  await expect(region.getByText("Ready", { exact: true })).toHaveCount(1);
  await count(page, 1);
  await leave(page);
  await count(page, 0);
  await report(page, "converter-url-lifecycle");
});

test("target batch releases old previews on replacement and removal without submitting jobs", async ({ page }) => {
  await install(page);
  const requests: string[] = [];
  await page.route("**/image-tools/**", route => {
    requests.push(route.request().method());
    return route.abort();
  });
  await page.goto("/compress-image-to/100kb");
  const region = page.getByRole("region", { name: "Your images", exact: true });
  await upload(page, ["first.png", "second.png"]);
  await expect(region.getByText("first.png", { exact: true })).toBeVisible();
  await count(page, 2);
  const old = (await snapshot(page)).live;
  await upload(page, ["third.png", "fourth.png"]);
  await expect(region.getByText("third.png", { exact: true })).toBeVisible();
  await gone(page, old);
  await count(page, 2);
  await page.getByRole("button", { name: "Remove third.png", exact: true }).click();
  await count(page, 1);
  await leave(page);
  await count(page, 0);
  expect(requests).toEqual([]);
  await report(page, "target-url-lifecycle");
});

test("compress unmount during validation releases pending URLs and prevents late API submission", async ({ page }) => {
  await install(page, true);
  const requests: string[] = [];
  await page.route("**/image-tools/**", route => {
    requests.push(route.request().method());
    return route.abort();
  });
  await page.goto("/compress-image");
  await upload(page, ["delayed.png"]);
  await expect.poll(async () => (await snapshot(page)).decodeStarted).toBe(true);
  await count(page, 1);
  const before = await snapshot(page);
  await leave(page);
  await count(page, 0);
  await page.evaluate(() => {
    const release = window.__qaBlobProbe?.releaseDecode;
    if (!release) throw new Error("Delayed decode gate not installed");
    release();
  });
  await expect.poll(async () => (await snapshot(page)).decodeFinished).toBe(true);
  // Flush the resolved decode/validation continuations before checking.
  await page.evaluate(() => new Promise<void>(resolve => setTimeout(resolve, 0)));
  expect((await snapshot(page)).created).toBe(before.created);
  await count(page, 0);
  expect(requests).toEqual([]);
  await report(page, "compression-unmount-validation");
});


test("stalled native worker decode times out, later batch image succeeds, late result is ignored", async ({ page }) => {
  test.setTimeout(90_000);
  await install(page, true);
  await page.goto("/convert-to-jpg");
  await upload(page, ["delayed.png", "healthy.png"]);
  await expect.poll(async () => (await snapshot(page)).decodeStarted).toBe(true);
  const results = page.getByRole("region", { name: "Your images", exact: true });
  await expect(results.getByText("Failed", { exact: true })).toBeVisible({ timeout: 45_000 });
  await expect(results.getByText("Ready", { exact: true })).toBeVisible({ timeout: 20_000 });
  await page.evaluate(() => {
    const release = window.__qaBlobProbe?.releaseDecode;
    if (!release) throw new Error("Decode gate missing");
    release();
  });
  await expect.poll(async () => (await snapshot(page)).decodeFinished).toBe(true);
  await expect(results.getByText("Failed", { exact: true })).toBeVisible();
  await expect(results.getByText("Ready", { exact: true })).toBeVisible();
  await count(page, 2);
  await page.getByRole("button", { name: "Processing queue", exact: true }).click();
  const queue = page.getByRole("dialog", { name: "Processing queue", exact: true });
  await expect(queue.getByText("Failed", { exact: true })).toHaveCount(1);
  await expect(queue.getByText("Completed", { exact: true })).toHaveCount(1);
  await page.keyboard.press("Escape");
  await leave(page);
  await count(page, 0);
  await report(page, "decode-timeout-recovery");
});

test("workflow processes ten images at and above 16 MP limit with bounded URL ownership", async ({ page }) => {
  test.setTimeout(90_000);
  await install(page);
  await page.goto("/image-workflow");
  async function png(width: number, height: number) {
    return Buffer.from(await page.evaluate(({ width, height }) => {
      const canvas = document.createElement("canvas");
      canvas.width = width; canvas.height = height;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#006386"; ctx.fillRect(0, 0, width, height);
      const data = canvas.toDataURL("image/png").split(",")[1];
      canvas.width = 1; canvas.height = 1;
      return data;
    }, { width, height }), "base64");
  }
  const boundary = await png(4000, 4000);
  const over = await png(4001, 4000);
  const medium = await png(1024, 512);
  const files = [
    { name: "boundary.png", mimeType: "image/png", buffer: boundary },
    { name: "over-limit.png", mimeType: "image/png", buffer: over },
    ...Array.from({ length: 8 }, (_, i) => ({ name: "medium-" + i + ".png", mimeType: "image/png", buffer: medium })),
  ];
  expect(files.reduce((sum, entry) => sum + entry.buffer.length, 0)).toBeLessThan(40 * 1024 * 1024);
  const width = page.getByRole("spinbutton", { name: "Maximum width (px)", exact: true });
  await expect(width).toBeEnabled();
  await width.fill("256");
  await page.getByRole("combobox", { name: "Output format", exact: true }).selectOption("png");
  await expect(width).toHaveValue("256");
  await page.locator('input[type="file"]').setInputFiles(files);
  await page.getByRole("button", { name: "Run workflow", exact: true }).click();
  const results = page.getByRole("region", { name: "Workflow results", exact: true });
  await expect(results.getByText("Ready", { exact: true })).toHaveCount(9, { timeout: 60_000 });
  await expect(results.getByText("Failed — check format, dimensions or browser support.", { exact: true })).toHaveCount(1);
  await expect(results.getByText(/256 × 256 px/)).toHaveCount(1);
  await expect(results.getByText(/256 × 128 px/)).toHaveCount(8);
  await count(page, 0); // Workflow stores output Blobs, not preview object URLs.
  await report(page, "workflow-ten-inputs-boundary");
  await page.getByRole("button", { name: "Processing queue", exact: true }).click();
  const queue = page.getByRole("dialog", { name: "Processing queue", exact: true });
  await expect(queue.getByText("Completed", { exact: true })).toHaveCount(18);
  await expect(queue.getByText("Running", { exact: true })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Clear images", exact: true }).click();
  await expect(results).toHaveCount(0);
  await leave(page);
  await count(page, 0);
  await report(page, "workflow-ten-inputs-cleared");
});
