import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { JPEG, WEBP } from "./fixtures/metadata-images";

const markers = ["optimges-qa-description", "optimges-qa-artist", "optimges-qa-xmp"];
const exifPrefix = Buffer.from("Exif\0\0", "ascii");

function jpegExif(bytes: Buffer) {
  expect([...bytes.subarray(0, 2)]).toEqual([255, 216]);
  const exif: Buffer[] = [];
  let offset = 2;
  while (offset < bytes.length) {
    if (bytes[offset++] !== 255) throw new Error("Invalid JPEG segment marker");
    while (bytes[offset] === 255) offset++;
    const marker = bytes[offset++];
    if (marker === 0xda || marker === 0xd9) break; // scan data is not metadata
    if (marker === 1 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    const length = bytes.readUInt16BE(offset);
    if (length < 2 || offset + length > bytes.length) throw new Error("Invalid JPEG segment length");
    const payload = bytes.subarray(offset + 2, offset + length);
    if (marker === 0xe1 && payload.subarray(0, 6).equals(exifPrefix)) exif.push(payload);
    offset += length;
  }
  return exif;
}

function webpChunks(bytes: Buffer) {
  expect(bytes.toString("ascii", 0, 4)).toBe("RIFF");
  expect(bytes.toString("ascii", 8, 12)).toBe("WEBP");
  expect(bytes.readUInt32LE(4) + 8).toBe(bytes.length);
  const chunks: { type: string; data: Buffer }[] = [];
  let offset = 12;
  while (offset < bytes.length) {
    if (offset + 8 > bytes.length) throw new Error("Truncated WebP chunk header");
    const length = bytes.readUInt32LE(offset + 4);
    const end = offset + 8 + length;
    if (end + (length % 2) > bytes.length) throw new Error("Truncated WebP chunk");
    chunks.push({ type: bytes.toString("ascii", offset, offset + 4), data: bytes.subarray(offset + 8, end) });
    offset = end + (length % 2);
  }
  return chunks;
}

// Read IFD0 and the GPS IFD in either TIFF byte order. This is a targeted
// fixture assertion, not a general-purpose EXIF or forensic metadata parser.
function inspectExif(payload: Buffer) {
  const tiff = payload.subarray(0, 6).equals(exifPrefix) ? payload.subarray(6) : payload;
  const order = tiff.toString("ascii", 0, 2);
  if (order !== "MM" && order !== "II") throw new Error("Invalid TIFF byte order");
  const u16 = (offset: number) => order === "MM" ? tiff.readUInt16BE(offset) : tiff.readUInt16LE(offset);
  const u32 = (offset: number) => order === "MM" ? tiff.readUInt32BE(offset) : tiff.readUInt32LE(offset);
  expect(u16(2)).toBe(42);
  function ifd(offset: number) {
    const count = u16(offset);
    if (offset + 2 + count * 12 + 4 > tiff.length) throw new Error("Invalid TIFF directory");
    return Array.from({ length: count }, (_, i) => {
      const pos = offset + 2 + i * 12;
      return { tag: u16(pos), type: u16(pos + 2), count: u32(pos + 4), value: u32(pos + 8), pos };
    });
  }
  const main = ifd(u32(4));
  const gps = main.find(entry => entry.tag === 0x8825);
  if (!gps) return { gps: false, gpsTags: [] as number[], coordinates: [] as number[] };
  expect(gps.type).toBe(4);
  expect(gps.count).toBe(1);
  const entries = ifd(gps.value);
  const coordinates = [2, 4].flatMap(tag => {
    const entry = entries.find(value => value.tag === tag);
    if (!entry || entry.type !== 5 || entry.count !== 3) throw new Error("Missing GPS rationals");
    return Array.from({ length: 3 }, (_, i) => {
      const denominator = u32(entry.value + 8 * i + 4);
      if (!denominator) throw new Error("Invalid GPS rational");
      return u32(entry.value + 8 * i) / denominator;
    });
  });
  return { gps: true, gpsTags: entries.map(entry => entry.tag), coordinates };
}

async function decodedPixel(page: Page, bytes: Buffer, mime: string) {
  return page.evaluate(async ({ data, mime }) => {
    const blob = new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))], { type: mime });
    const bitmap = await createImageBitmap(blob);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width; canvas.height = bitmap.height;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(bitmap, 0, 0);
      return { dimensions: [bitmap.width, bitmap.height], pixel: Array.from(ctx.getImageData(8, 4, 1, 1).data) };
    } finally { bitmap.close(); }
  }, { data: bytes.toString("base64"), mime });
}

for (const source of [
  { ext: "jpg", mime: "image/jpeg", bytes: JPEG },
  { ext: "webp", mime: "image/webp", bytes: WEBP },
]) {
  test("metadata removal strips synthetic EXIF/GPS and preserves decoded image: " + source.ext, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const apiCalls: string[] = [];
    await page.route("**/image-tools/**", route => {
      apiCalls.push(route.request().method());
      return route.abort();
    });
    await page.goto("/remove-metadata");
    const exif = source.ext === "jpg" ? jpegExif(source.bytes) : webpChunks(source.bytes).filter(chunk => chunk.type === "EXIF").map(chunk => chunk.data);
    expect(exif).toHaveLength(1);
    expect(inspectExif(exif[0])).toEqual({ gps: true, gpsTags: [1, 2, 3, 4], coordinates: [0, 0, 0, 0, 0, 0] });
    for (const marker of markers.slice(0, 2)) expect(exif[0].includes(marker)).toBe(true);
    if (source.ext === "webp") {
      const chunks = webpChunks(source.bytes);
      expect(chunks.find(chunk => chunk.type === "XMP ")?.data.includes(markers[2])).toBe(true);
      expect(chunks.find(chunk => chunk.type === "VP8X")!.data[0] & 0x0c).toBe(0x0c);
    }
    const before = await decodedPixel(page, source.bytes, source.mime);
    expect(before.dimensions).toEqual([16, 8]);
    const name = "synthetic." + source.ext;
    await page.locator('input[type="file"]').setInputFiles({ name, mimeType: source.mime, buffer: source.bytes });
    const action = page.getByRole("button", { name: "Remove All Metadata", exact: true });
    await expect(action).toBeEnabled();
    await action.click();
    const preview = page.getByRole("img", { name: "Output preview", exact: true });
    await expect(preview).toBeVisible();
    const previewData = await preview.evaluate(async (image: HTMLImageElement) => {
      const response = await fetch(image.currentSrc || image.src);
      const blob = await response.blob();
      return { mime: blob.type, bytes: Array.from(new Uint8Array(await blob.arrayBuffer())) };
    });
    expect(previewData.bytes.length).toBeGreaterThan(0);
    // Observe the application's native anchor click without altering it.
    await page.evaluate(() => {
      document.addEventListener("click", event => {
        if (event.target instanceof HTMLAnchorElement && event.target.download) {
          document.documentElement.dataset.qaDownloadAnchor = JSON.stringify({
            blobUrl: event.target.href.startsWith("blob:"),
            filename: event.target.download,
            trusted: event.isTrusted,
          });
        }
      }, true);
    });
    const button = page.getByRole("button", { name: "Download cleaned image", exact: true });
    await expect(button).toBeEnabled();
    const diagnostics = async () => ({
      source: source.mime,
      previewMime: previewData.mime,
      previewBytes: previewData.bytes.length,
      anchor: await page.evaluate(() => document.documentElement.dataset.qaDownloadAnchor ?? null),
    });
    const download = await (async () => {
      try {
        const [result] = await Promise.all([
          page.waitForEvent("download", { timeout: 12_000 }),
          button.click(),
        ]);
        return result;
      } finally {
        await test.info().attach("metadata-download-diagnostics", {
          body: JSON.stringify(await diagnostics(), null, 2),
          contentType: "application/json",
        });
      }
    })();
    const output = await readFile((await download.path())!);
    expect(output.equals(Buffer.from(previewData.bytes))).toBe(true);
    // Some engines can decode WebP but cannot encode it via OffscreenCanvas.
    // The existing product contract names the actual output MIME, allowing PNG.
    const isPng = output.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const ext = source.ext === "webp" && isPng ? "png" : source.ext;
    const mime = ext === "png" ? "image/png" : source.mime;
    expect(download.suggestedFilename()).toBe("synthetic_clean." + ext);
    if (ext === "jpg") {
      for (const block of jpegExif(output)) expect(inspectExif(block).gps).toBe(false);
    } else if (ext === "webp") {
      const chunks = webpChunks(output);
      for (const chunk of chunks.filter(item => item.type === "EXIF")) expect(inspectExif(chunk.data).gps).toBe(false);
      expect(chunks.some(chunk => chunk.type === "XMP " && chunk.data.includes(markers[2]))).toBe(false);
    } else {
      expect([output.readUInt32BE(16), output.readUInt32BE(20)]).toEqual([16, 8]);
      // For PNG fallback inspect any eXIf chunks for a retained GPS directory.
      let offset = 8;
      while (offset + 12 <= output.length) {
        const length = output.readUInt32BE(offset);
        const end = offset + length + 12;
        expect(end).toBeLessThanOrEqual(output.length);
        if (output.toString("ascii", offset + 4, offset + 8) === "eXIf") {
          expect(inspectExif(output.subarray(offset + 8, end - 4)).gps).toBe(false);
        }
        offset = end;
      }
      expect(offset).toBe(output.length);
    }
    for (const marker of markers) expect(output.includes(marker), marker + " retained").toBe(false);
    const after = await decodedPixel(page, output, mime);
    expect(after.dimensions).toEqual(before.dimensions);
    for (let i = 0; i < 3; i++) expect(Math.abs(after.pixel[i] - before.pixel[i])).toBeLessThanOrEqual(12);
    expect(after.pixel[3]).toBe(255);
    expect(apiCalls).toEqual([]);
    await test.info().attach("metadata-format-evidence", {
      body: JSON.stringify({ source: source.mime, output: mime, sourceBytes: source.bytes.length, outputBytes: output.length, dimensions: after.dimensions, webpPngFallback: source.ext === "webp" && ext === "png" }, null, 2),
      contentType: "application/json",
    });
    if (source.ext === "webp" && ext === "png") {
      test.info().annotations.push({ type: "format-fallback", description: "WebP input was exported as PNG; metadata removal checked, WebP encoding not verified." });
    }
    await page.getByRole("button", { name: "Clean Another", exact: true }).click();
    await expect(page.getByRole("button", { name: "Select image", exact: true })).toBeVisible();
  });
}
