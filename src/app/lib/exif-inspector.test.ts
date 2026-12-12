import { describe, expect, it } from "vitest";
import { inspectImageMetadata } from "./exif-inspector";

function buildSyntheticTiffExif(): Uint8Array {
  // Little-endian TIFF with IFD0 (Make, Model, ExifIFD, GPSIFD), ExifIFD (DateTimeOriginal, ISO), GPSIFD (10.75°N, 106.6667°E)
  const buf = new ArrayBuffer(256);
  const bytes = new Uint8Array(buf);
  const view = new DataView(buf);
  const writeAscii = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) bytes[offset + i] = value.charCodeAt(i);
    bytes[offset + value.length] = 0;
  };
  const writeEntry = (
    offset: number,
    tag: number,
    type: number,
    count: number,
    valOrPtr: number,
  ) => {
    view.setUint16(offset, tag, true);
    view.setUint16(offset + 2, type, true);
    view.setUint32(offset + 4, count, true);
    view.setUint32(offset + 8, valOrPtr, true);
  };
  const writeShortEntry = (offset: number, tag: number, value: number) => {
    view.setUint16(offset, tag, true);
    view.setUint16(offset + 2, 3, true);
    view.setUint32(offset + 4, 1, true);
    view.setUint16(offset + 8, value, true);
  };

  // TIFF Header
  writeAscii(0, "II");
  bytes[2] = 42;
  bytes[3] = 0;
  view.setUint32(4, 8, true); // IFD0 at 8

  // IFD0: 4 entries at offset 8 (2 + 4*12 + 4 = 54 -> ends at 62)
  view.setUint16(8, 4, true);
  writeEntry(10, 0x010f, 2, 6, 180); // Make -> "Apple"
  writeEntry(22, 0x0110, 2, 10, 186); // Model -> "iPhone 16"
  writeEntry(34, 0x8769, 4, 1, 64); // ExifIFD at 64
  writeEntry(46, 0x8825, 4, 1, 96); // GPSIFD at 96
  view.setUint32(58, 0, true);

  // ExifIFD at 64: 2 entries (2 + 2*12 + 4 = 30 -> ends at 94)
  view.setUint16(64, 2, true);
  writeEntry(66, 0x9003, 2, 20, 196); // DateTimeOriginal
  writeShortEntry(78, 0x8827, 100); // ISO 100
  view.setUint32(90, 0, true);

  // GPSIFD at 96: 4 entries (2 + 4*12 + 4 = 54 -> ends at 150)
  view.setUint16(96, 4, true);
  view.setUint16(98, 0x0001, true); // LatRef 'N'
  view.setUint16(100, 2, true);
  view.setUint32(102, 2, true);
  bytes[106] = 78; // 'N'
  bytes[107] = 0;
  writeEntry(110, 0x0002, 5, 3, 216); // Lat DMS
  view.setUint16(122, 0x0003, true); // LonRef 'E'
  view.setUint16(124, 2, true);
  view.setUint32(126, 2, true);
  bytes[130] = 69; // 'E'
  bytes[131] = 0;
  writeEntry(134, 0x0004, 5, 3, 240); // Lon DMS (note: only fits if buffer >= 264, let's adjust)
  return bytes;
}

function buildValidTiff(): Uint8Array {
  const base = buildSyntheticTiffExif();
  const buf = new ArrayBuffer(280);
  const bytes = new Uint8Array(buf);
  bytes.set(base);
  const view = new DataView(buf);
  const writeAscii = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) bytes[offset + i] = value.charCodeAt(i);
    bytes[offset + value.length] = 0;
  };
  const writeRat = (offset: number, num: number, den: number) => {
    view.setUint32(offset, num, true);
    view.setUint32(offset + 4, den, true);
  };

  writeAscii(180, "Apple");
  writeAscii(186, "iPhone 16");
  writeAscii(196, "2026:12:12 09:30:00");
  // Lat: 10° 45' 0" -> 10.75
  writeRat(216, 10, 1);
  writeRat(224, 45, 1);
  writeRat(232, 0, 1);
  // Lon: 106° 40' 0" -> 106.6667
  writeRat(240, 106, 1);
  writeRat(248, 40, 1);
  writeRat(256, 0, 1);
  return bytes;
}

function wrapInJpegApp1(tiff: Uint8Array): ArrayBuffer {
  const payloadLen = 6 + tiff.length;
  const segLen = payloadLen + 2;
  const out = new Uint8Array(2 + 2 + segLen + 2);
  out[0] = 0xff;
  out[1] = 0xd8;
  out[2] = 0xff;
  out[3] = 0xe1;
  out[4] = (segLen >> 8) & 0xff;
  out[5] = segLen & 0xff;
  out.set([0x45, 0x78, 0x69, 0x66, 0x00, 0x00], 6); // Exif\0\0
  out.set(tiff, 12);
  out[out.length - 2] = 0xff;
  out[out.length - 1] = 0xd9;
  return out.buffer;
}

function wrapInWebp(tiff: Uint8Array): ArrayBuffer {
  const xmp = new TextEncoder().encode("<x:xmpmeta/>");
  const exifPad = tiff.length % 2;
  const xmpPad = xmp.length % 2;
  const riffSize = 4 + (8 + tiff.length + exifPad) + (8 + xmp.length + xmpPad);
  const out = new Uint8Array(8 + riffSize);
  const view = new DataView(out.buffer);
  const putStr = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) out[offset + i] = value.charCodeAt(i);
  };
  putStr(0, "RIFF");
  view.setUint32(4, riffSize, true);
  putStr(8, "WEBP");
  let pos = 12;
  putStr(pos, "EXIF");
  view.setUint32(pos + 4, tiff.length, true);
  out.set(tiff, pos + 8);
  pos += 8 + tiff.length + exifPad;
  putStr(pos, "XMP ");
  view.setUint32(pos + 4, xmp.length, true);
  out.set(xmp, pos + 8);
  return out.buffer;
}

describe("inspectImageMetadata", () => {
  it("parses camera, timestamp, and GPS coordinates from JPEG EXIF", () => {
    const tiff = buildValidTiff();
    const result = inspectImageMetadata(wrapInJpegApp1(tiff));

    expect(result.format).toBe("jpeg");
    expect(result.hasMetadata).toBe(true);
    expect(result.sections).toEqual(["EXIF", "GPS"]);
    expect(result.camera.make).toBe("Apple");
    expect(result.camera.model).toBe("iPhone 16");
    expect(result.camera.exposure).toBe("ISO 100");
    expect(result.timestamps.takenAt).toBe("2026:12:12 09:30:00");
    expect(result.gps?.latitude).toBeCloseTo(10.75, 4);
    expect(result.gps?.longitude).toBeCloseTo(106.6667, 3);
    expect(result.gps?.formatted).toContain("N");
    expect(result.gps?.formatted).toContain("E");
    expect(result.estimatedMetadataBytes).toBeGreaterThan(250);
  });

  it("parses EXIF and XMP chunks from WebP RIFF containers", () => {
    const tiff = buildValidTiff();
    const result = inspectImageMetadata(wrapInWebp(tiff));

    expect(result.format).toBe("webp");
    expect(result.hasMetadata).toBe(true);
    expect(result.sections).toEqual(["EXIF", "GPS", "XMP"]);
    expect(result.camera.model).toBe("iPhone 16");
    expect(result.gps?.latitude).toBeCloseTo(10.75, 4);
  });

  it("detects PNG tEXt metadata chunks and clean PNG files", () => {
    const cleanPng = Uint8Array.from(
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVR4nGP4z8DQgA8zjAwFAJKHX8FJV0QtAAAAAElFTkSuQmCC",
        "base64",
      ),
    );
    const cleanResult = inspectImageMetadata(cleanPng.buffer);
    expect(cleanResult.format).toBe("png");
    expect(cleanResult.hasMetadata).toBe(false);
    expect(cleanResult.tagCount).toBe(0);

    const textData = Buffer.from("Comment\0private-camera-note", "ascii");
    const chunk = new Uint8Array(12 + textData.length);
    const view = new DataView(chunk.buffer);
    view.setUint32(0, textData.length, false);
    chunk.set(Buffer.from("tEXt"), 4);
    chunk.set(textData, 8);
    const withText = new Uint8Array(cleanPng.length + chunk.length);
    withText.set(cleanPng.subarray(0, cleanPng.length - 12), 0);
    withText.set(chunk, cleanPng.length - 12);
    withText.set(cleanPng.subarray(cleanPng.length - 12), cleanPng.length - 12 + chunk.length);

    const textResult = inspectImageMetadata(withText.buffer);
    expect(textResult.format).toBe("png");
    expect(textResult.hasMetadata).toBe(true);
    expect(textResult.sections).toEqual(["PNG Text"]);
    expect(textResult.textEntries).toEqual([
      { key: "Comment", value: "private-camera-note" },
    ]);
  });

  it("handles corrupt or empty buffers safely without throwing", () => {
    expect(inspectImageMetadata(new ArrayBuffer(0)).hasMetadata).toBe(false);
    expect(inspectImageMetadata(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff]).buffer).hasMetadata).toBe(false);
    const truncatedJpeg = inspectImageMetadata(
      new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 0, 0, 0, 0, 0, 0]).buffer,
    );
    expect(truncatedJpeg.format).toBe("jpeg");
    expect(truncatedJpeg.hasMetadata).toBe(false);
  });
});
