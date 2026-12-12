/**
 * Pure browser/Node binary inspector for embedded image metadata (JPEG, PNG, WebP).
 * Parses TIFF/EXIF IFDs (IFD0, ExifIFD, GPSIFD) and container metadata chunks
 * without modifying pixels or uploading files.
 */

export type MetadataSectionKind =
  | "EXIF"
  | "GPS"
  | "XMP"
  | "IPTC"
  | "ICC"
  | "PNG Text"
  | "Comment";

export type GpsLocationInfo = {
  latitude: number;
  longitude: number;
  altitudeMeters?: number;
  formatted: string;
};

export type ExifInspectionResult = {
  format: "jpeg" | "png" | "webp" | "unknown";
  hasMetadata: boolean;
  hasColorProfile: boolean;
  sections: MetadataSectionKind[];
  gps: GpsLocationInfo | null;
  camera: {
    make?: string;
    model?: string;
    lens?: string;
    software?: string;
    exposure?: string;
  };
  timestamps: {
    takenAt?: string;
    modifiedAt?: string;
  };
  authoring: {
    artist?: string;
    copyright?: string;
  };
  textEntries: { key: string; value: string }[];
  tagCount: number;
  estimatedMetadataBytes: number;
};

const MAX_IFD_ENTRIES = 128;
const MAX_TEXT_ENTRIES = 12;
const TYPE_SIZES: Record<number, number> = {
  1: 1, // BYTE
  2: 1, // ASCII
  3: 2, // SHORT
  4: 4, // LONG
  5: 8, // RATIONAL
  7: 1, // UNDEFINED
  9: 4, // SLONG
  10: 8, // SRATIONAL
};

const asciiDecoder = new TextDecoder("ascii");
const utf8Decoder = new TextDecoder("utf-8");

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  if (start < 0 || length <= 0 || start + length > bytes.length) return "";
  return asciiDecoder
    .decode(bytes.subarray(start, start + length))
    .replace(/\0+$/g, "")
    .trim();
}

function cleanText(value: string, maxLen = 160): string {
  const normalized = value.replace(/[\0\r\n]+/g, " ").replace(/\s+/g, " ").trim();
  return normalized.length > maxLen
    ? `${normalized.slice(0, maxLen - 1)}…`
    : normalized;
}

function createEmptyResult(
  format: ExifInspectionResult["format"] = "unknown",
): ExifInspectionResult {
  return {
    format,
    hasMetadata: false,
    hasColorProfile: false,
    sections: [],
    gps: null,
    camera: {},
    timestamps: {},
    authoring: {},
    textEntries: [],
    tagCount: 0,
    estimatedMetadataBytes: 0,
  };
}

function addSection(result: ExifInspectionResult, kind: MetadataSectionKind) {
  if (!result.sections.includes(kind)) {
    result.sections.push(kind);
  }
  if (kind === "ICC") {
    result.hasColorProfile = true;
  } else {
    result.hasMetadata = true;
  }
}

function readTagString(
  view: DataView,
  bytes: Uint8Array,
  tiffStart: number,
  entryOffset: number,
  count: number,
  littleEndian: boolean,
): string {
  if (count <= 0 || count > 4096) return "";
  const byteOffset =
    count <= 4
      ? entryOffset + 8
      : tiffStart + view.getUint32(entryOffset + 8, littleEndian);
  if (byteOffset < tiffStart || byteOffset + count > bytes.length) return "";
  return cleanText(
    utf8Decoder.decode(bytes.subarray(byteOffset, byteOffset + count)).replace(/\0+$/g, ""),
  );
}

function readTagShorts(
  view: DataView,
  tiffStart: number,
  entryOffset: number,
  count: number,
  littleEndian: boolean,
): number[] {
  if (count <= 0 || count > 16) return [];
  const base =
    count <= 2
      ? entryOffset + 8
      : tiffStart + view.getUint32(entryOffset + 8, littleEndian);
  if (base < tiffStart || base + count * 2 > view.byteLength) return [];
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    out.push(view.getUint16(base + i * 2, littleEndian));
  }
  return out;
}

function readTagLong(
  view: DataView,
  entryOffset: number,
  littleEndian: boolean,
): number {
  return view.getUint32(entryOffset + 8, littleEndian);
}

function readTagRationals(
  view: DataView,
  tiffStart: number,
  entryOffset: number,
  count: number,
  littleEndian: boolean,
): number[] {
  if (count <= 0 || count > 8) return [];
  const offset = tiffStart + view.getUint32(entryOffset + 8, littleEndian);
  if (offset < tiffStart || offset + count * 8 > view.byteLength) return [];
  const values: number[] = [];
  for (let i = 0; i < count; i++) {
    const num = view.getUint32(offset + i * 8, littleEndian);
    const den = view.getUint32(offset + i * 8 + 4, littleEndian);
    values.push(den === 0 ? Number.NaN : num / den);
  }
  return values;
}

function readTagByte(
  bytes: Uint8Array,
  tiffStart: number,
  entryOffset: number,
  count: number,
  view: DataView,
  littleEndian: boolean,
): number | undefined {
  if (count <= 0) return undefined;
  const offset =
    count <= 4
      ? entryOffset + 8
      : tiffStart + view.getUint32(entryOffset + 8, littleEndian);
  if (offset < tiffStart || offset >= bytes.length) return undefined;
  return bytes[offset];
}

function formatGpsCoordinate(lat: number, lon: number): string {
  const latDir = lat >= 0 ? "N" : "S";
  const lonDir = lon >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(4)}° ${latDir}, ${Math.abs(lon).toFixed(4)}° ${lonDir}`;
}

function dmsToDecimal(dms: number[]): number | null {
  if (dms.length < 3 || dms.some((value) => !Number.isFinite(value))) {
    return null;
  }
  const [deg, min, sec] = dms;
  return deg + min / 60 + sec / 3600;
}

function formatExposure(
  exposureTime?: number,
  fNumber?: number,
  iso?: number,
  focalLength?: number,
): string | undefined {
  const parts: string[] = [];
  if (focalLength && focalLength > 0) {
    parts.push(`${Math.round(focalLength * 10) / 10}mm`);
  }
  if (fNumber && fNumber > 0) {
    parts.push(`f/${Math.round(fNumber * 10) / 10}`);
  }
  if (exposureTime && exposureTime > 0) {
    parts.push(
      exposureTime >= 1
        ? `${Math.round(exposureTime * 10) / 10}s`
        : `1/${Math.max(1, Math.round(1 / exposureTime))}s`,
    );
  }
  if (iso && iso > 0) {
    parts.push(`ISO ${iso}`);
  }
  return parts.length ? parts.join(" · ") : undefined;
}

function readIfdEntries(
  view: DataView,
  tiffStart: number,
  ifdRelativeOffset: number,
  littleEndian: boolean,
  visited: Set<number>,
) {
  if (ifdRelativeOffset <= 0 || visited.has(ifdRelativeOffset)) return [];
  visited.add(ifdRelativeOffset);
  const absOffset = tiffStart + ifdRelativeOffset;
  if (absOffset < tiffStart || absOffset + 2 > view.byteLength) return [];
  const count = Math.min(view.getUint16(absOffset, littleEndian), MAX_IFD_ENTRIES);
  const entries: { tag: number; type: number; count: number; offset: number }[] = [];
  for (let i = 0; i < count; i++) {
    const entryOffset = absOffset + 2 + i * 12;
    if (entryOffset + 12 > view.byteLength) break;
    const tag = view.getUint16(entryOffset, littleEndian);
    const type = view.getUint16(entryOffset + 2, littleEndian);
    const valueCount = view.getUint32(entryOffset + 4, littleEndian);
    if (!TYPE_SIZES[type] && valueCount === 0) continue;
    entries.push({ tag, type, count: valueCount, offset: entryOffset });
  }
  return entries;
}

function parseTiffExif(
  bytes: Uint8Array,
  tiffStart: number,
  result: ExifInspectionResult,
) {
  if (tiffStart + 8 > bytes.length) return;
  const endianMarker = readAscii(bytes, tiffStart, 2);
  if (endianMarker !== "II" && endianMarker !== "MM") return;
  const littleEndian = endianMarker === "II";
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint16(tiffStart + 2, littleEndian) !== 42) return;

  addSection(result, "EXIF");
  const firstIfdOffset = view.getUint32(tiffStart + 4, littleEndian);
  const visited = new Set<number>();

  let exifIfdOffset = 0;
  let gpsIfdOffset = 0;

  for (const entry of readIfdEntries(view, tiffStart, firstIfdOffset, littleEndian, visited)) {
    result.tagCount += 1;
    switch (entry.tag) {
      case 0x010f:
        result.camera.make ||= readTagString(view, bytes, tiffStart, entry.offset, entry.count, littleEndian);
        break;
      case 0x0110:
        result.camera.model ||= readTagString(view, bytes, tiffStart, entry.offset, entry.count, littleEndian);
        break;
      case 0x0131:
        result.camera.software ||= readTagString(view, bytes, tiffStart, entry.offset, entry.count, littleEndian);
        break;
      case 0x0132:
        result.timestamps.modifiedAt ||= readTagString(view, bytes, tiffStart, entry.offset, entry.count, littleEndian);
        break;
      case 0x013b:
        result.authoring.artist ||= readTagString(view, bytes, tiffStart, entry.offset, entry.count, littleEndian);
        break;
      case 0x8298:
        result.authoring.copyright ||= readTagString(view, bytes, tiffStart, entry.offset, entry.count, littleEndian);
        break;
      case 0x8769:
        exifIfdOffset = readTagLong(view, entry.offset, littleEndian);
        break;
      case 0x8825:
        gpsIfdOffset = readTagLong(view, entry.offset, littleEndian);
        break;
    }
  }

  let exposureTime: number | undefined;
  let fNumber: number | undefined;
  let iso: number | undefined;
  let focalLength: number | undefined;
  let lensMake = "";
  let lensModel = "";

  for (const entry of readIfdEntries(view, tiffStart, exifIfdOffset, littleEndian, visited)) {
    result.tagCount += 1;
    switch (entry.tag) {
      case 0x9003:
        result.timestamps.takenAt ||= readTagString(view, bytes, tiffStart, entry.offset, entry.count, littleEndian);
        break;
      case 0x9004:
        result.timestamps.takenAt ||= readTagString(view, bytes, tiffStart, entry.offset, entry.count, littleEndian);
        break;
      case 0x829a:
        exposureTime = readTagRationals(view, tiffStart, entry.offset, 1, littleEndian)[0];
        break;
      case 0x829d:
        fNumber = readTagRationals(view, tiffStart, entry.offset, 1, littleEndian)[0];
        break;
      case 0x8827:
        iso = readTagShorts(view, tiffStart, entry.offset, 1, littleEndian)[0];
        break;
      case 0x920a:
        focalLength = readTagRationals(view, tiffStart, entry.offset, 1, littleEndian)[0];
        break;
      case 0xa433:
        lensMake = readTagString(view, bytes, tiffStart, entry.offset, entry.count, littleEndian);
        break;
      case 0xa434:
        lensModel = readTagString(view, bytes, tiffStart, entry.offset, entry.count, littleEndian);
        break;
    }
  }

  if (lensModel || lensMake) {
    result.camera.lens ||= [lensMake, lensModel].filter(Boolean).join(" ").trim();
  }
  const exposure = formatExposure(exposureTime, fNumber, iso, focalLength);
  if (exposure) {
    result.camera.exposure ||= exposure;
  }

  const gpsEntries = readIfdEntries(view, tiffStart, gpsIfdOffset, littleEndian, visited);
  if (gpsEntries.length > 0) {
    let latRef = "";
    let lonRef = "";
    let latDms: number[] = [];
    let lonDms: number[] = [];
    let altRef = 0;
    let altitude: number | undefined;

    for (const entry of gpsEntries) {
      result.tagCount += 1;
      switch (entry.tag) {
        case 0x0001:
          latRef = readTagString(view, bytes, tiffStart, entry.offset, entry.count, littleEndian).toUpperCase();
          break;
        case 0x0002:
          latDms = readTagRationals(view, tiffStart, entry.offset, entry.count, littleEndian);
          break;
        case 0x0003:
          lonRef = readTagString(view, bytes, tiffStart, entry.offset, entry.count, littleEndian).toUpperCase();
          break;
        case 0x0004:
          lonDms = readTagRationals(view, tiffStart, entry.offset, entry.count, littleEndian);
          break;
        case 0x0005:
          altRef = readTagByte(bytes, tiffStart, entry.offset, entry.count, view, littleEndian) ?? 0;
          break;
        case 0x0006:
          altitude = readTagRationals(view, tiffStart, entry.offset, 1, littleEndian)[0];
          break;
      }
    }

    const latAbs = dmsToDecimal(latDms);
    const lonAbs = dmsToDecimal(lonDms);
    const validLatRef = !latRef || latRef === "N" || latRef === "S";
    const validLonRef = !lonRef || lonRef === "E" || lonRef === "W";
    if (
      latAbs !== null &&
      lonAbs !== null &&
      validLatRef &&
      validLonRef &&
      latAbs >= 0 &&
      latAbs <= 90 &&
      lonAbs >= 0 &&
      lonAbs <= 180 &&
      !(latAbs === 0 && lonAbs === 0)
    ) {
      addSection(result, "GPS");
      const latitude = latRef === "S" ? -latAbs : latAbs;
      const longitude = lonRef === "W" ? -lonAbs : lonAbs;
      const altitudeMeters =
        altitude !== undefined && Number.isFinite(altitude)
          ? Math.round((altRef === 1 ? -altitude : altitude) * 10) / 10
          : undefined;
      result.gps = {
        latitude,
        longitude,
        altitudeMeters,
        formatted: formatGpsCoordinate(latitude, longitude),
      };
    }
  }
}

function extractXmpField(xmpText: string, tagName: string): string | null {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const elementMatch = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)</${escaped}>`, "i").exec(xmpText);
  if (elementMatch?.[1]) {
    const value = elementMatch[1].trim();
    if (value) return value;
  }
  const attrMatch = new RegExp(`(?:^|[\\s<])${escaped}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "im").exec(xmpText);
  const attrValue = (attrMatch?.[1] ?? attrMatch?.[2] ?? "").trim();
  return attrValue || null;
}

function parseXmpGpsCoordinate(
  raw: string | null,
  axis: "lat" | "lon",
  explicitRef?: string | null,
): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const dirMatch = /[NSEW]/i.exec(trimmed);
  const dir = (dirMatch?.[0] ?? explicitRef?.trim().charAt(0) ?? "").toUpperCase();
  const numbers = trimmed.match(/[+-]?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  if (numbers.length === 0 || numbers.some((n) => !Number.isFinite(n))) return null;

  let value: number;
  if (numbers.length === 1) {
    value = numbers[0];
  } else if (numbers.length === 2) {
    const sign = numbers[0] < 0 ? -1 : 1;
    value = sign * (Math.abs(numbers[0]) + Math.abs(numbers[1]) / 60);
  } else {
    const sign = numbers[0] < 0 ? -1 : 1;
    value = sign * (Math.abs(numbers[0]) + Math.abs(numbers[1]) / 60 + Math.abs(numbers[2]) / 3600);
  }

  if (dir === "S" || dir === "W") {
    value = -Math.abs(value);
  } else if (dir === "N" || dir === "E") {
    value = Math.abs(value);
  }

  const limit = axis === "lat" ? 90 : 180;
  if (!Number.isFinite(value) || Math.abs(value) > limit) return null;
  return value;
}

function parseXmpMetadata(xmpText: string, result: ExifInspectionResult) {
  const latRaw = extractXmpField(xmpText, "exif:GPSLatitude");
  const lonRaw = extractXmpField(xmpText, "exif:GPSLongitude");
  if (!latRaw || !lonRaw) return;

  const latRef = extractXmpField(xmpText, "exif:GPSLatitudeRef");
  const lonRef = extractXmpField(xmpText, "exif:GPSLongitudeRef");
  const latitude = parseXmpGpsCoordinate(latRaw, "lat", latRef);
  const longitude = parseXmpGpsCoordinate(lonRaw, "lon", lonRef);
  if (latitude === null || longitude === null) return;
  if (latitude === 0 && longitude === 0) return;

  addSection(result, "GPS");
  result.tagCount += 2;
  if (!result.gps) {
    result.gps = {
      latitude,
      longitude,
      formatted: formatGpsCoordinate(latitude, longitude),
    };
  }
}

function inspectJpeg(bytes: Uint8Array, result: ExifInspectionResult) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 2;

  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) break;
    while (offset < bytes.length && bytes[offset] === 0xff) offset += 1;
    if (offset >= bytes.length) break;

    const marker = bytes[offset];
    offset += 1;
    if (marker === 0xd9 || marker === 0xda) break; // EOI or SOS
    if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > bytes.length) break;

    const segmentLength = view.getUint16(offset, false);
    if (segmentLength < 2 || offset + segmentLength > bytes.length) break;
    const payloadStart = offset + 2;
    const payloadLength = segmentLength - 2;

    if (marker === 0xe1) {
      if (readAscii(bytes, payloadStart, 6) === "Exif") {
        result.estimatedMetadataBytes += segmentLength + 2;
        parseTiffExif(bytes, payloadStart + 6, result);
      } else if (
        readAscii(bytes, payloadStart, 29).startsWith("http://ns.adobe.com/xap/1.0/")
      ) {
        result.estimatedMetadataBytes += segmentLength + 2;
        addSection(result, "XMP");
        parseXmpMetadata(
          utf8Decoder.decode(bytes.subarray(payloadStart, payloadStart + payloadLength)),
          result,
        );
      }
    } else if (marker === 0xe2 && readAscii(bytes, payloadStart, 11) === "ICC_PROFILE") {
      addSection(result, "ICC");
    } else if (marker === 0xed) {
      result.estimatedMetadataBytes += segmentLength + 2;
      addSection(result, "IPTC");
    } else if (marker === 0xfe) {
      result.estimatedMetadataBytes += segmentLength + 2;
      addSection(result, "Comment");
      const text = cleanText(utf8Decoder.decode(bytes.subarray(payloadStart, payloadStart + payloadLength)));
      if (text && result.textEntries.length < MAX_TEXT_ENTRIES) {
        result.textEntries.push({ key: "Comment", value: text });
      }
    }

    offset += segmentLength;
  }
}

function inspectWebp(bytes: Uint8Array, result: ExifInspectionResult) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 12;

  while (offset + 8 <= bytes.length) {
    const fourCc = asciiDecoder.decode(bytes.subarray(offset, offset + 4));
    const chunkSize = view.getUint32(offset + 4, true);
    const payloadStart = offset + 8;
    const payloadEnd = Math.min(bytes.length, payloadStart + chunkSize);

    if (fourCc === "EXIF") {
      result.estimatedMetadataBytes += chunkSize + 8;
      const tiffStart =
        readAscii(bytes, payloadStart, 6) === "Exif" ? payloadStart + 6 : payloadStart;
      parseTiffExif(bytes, tiffStart, result);
    } else if (fourCc === "XMP ") {
      result.estimatedMetadataBytes += chunkSize + 8;
      addSection(result, "XMP");
      parseXmpMetadata(utf8Decoder.decode(bytes.subarray(payloadStart, payloadEnd)), result);
    } else if (fourCc === "ICCP") {
      addSection(result, "ICC");
    }

    if (payloadEnd <= payloadStart && chunkSize > 0) break;
    offset = payloadStart + chunkSize + (chunkSize % 2);
  }
}

function inspectPng(bytes: Uint8Array, result: ExifInspectionResult) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 8;

  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset, false);
    const type = asciiDecoder.decode(bytes.subarray(offset + 4, offset + 8));
    const payloadStart = offset + 8;
    const payloadEnd = payloadStart + length;
    if (payloadEnd + 4 > bytes.length) break;

    if (type === "eXIf") {
      result.estimatedMetadataBytes += length + 12;
      parseTiffExif(bytes, payloadStart, result);
    } else if (type === "iCCP") {
      addSection(result, "ICC");
    } else if (type === "tIME" && length === 7) {
      result.estimatedMetadataBytes += length + 12;
      addSection(result, "PNG Text");
      const year = view.getUint16(payloadStart, false);
      const month = String(bytes[payloadStart + 2]).padStart(2, "0");
      const day = String(bytes[payloadStart + 3]).padStart(2, "0");
      result.timestamps.modifiedAt ||= `${year}-${month}-${day}`;
    } else if (type === "tEXt" || type === "iTXt" || type === "zTXt") {
      result.estimatedMetadataBytes += length + 12;
      const payload = bytes.subarray(payloadStart, payloadEnd);
      const nulIndex = payload.indexOf(0);
      if (nulIndex > 0) {
        const key = cleanText(asciiDecoder.decode(payload.subarray(0, nulIndex)), 48);
        if (key === "XML:com.adobe.xmp") {
          addSection(result, "XMP");
          if (type === "tEXt") {
            parseXmpMetadata(utf8Decoder.decode(payload.subarray(nulIndex + 1)), result);
          } else if (type === "iTXt" && payload[nulIndex + 1] !== 1) {
            let pos = nulIndex + 3;
            const langEnd = payload.indexOf(0, pos);
            if (langEnd !== -1) {
              const transEnd = payload.indexOf(0, langEnd + 1);
              if (transEnd !== -1) pos = transEnd + 1;
            }
            if (pos < payload.length) {
              parseXmpMetadata(utf8Decoder.decode(payload.subarray(pos)), result);
            }
          }
        } else {
          addSection(result, "PNG Text");
          result.tagCount += 1;
          if (type === "tEXt" && result.textEntries.length < MAX_TEXT_ENTRIES) {
            const value = cleanText(utf8Decoder.decode(payload.subarray(nulIndex + 1)));
            if (value) result.textEntries.push({ key, value });
          } else if (type === "iTXt" && result.textEntries.length < MAX_TEXT_ENTRIES) {
            // Skip compression flag (1), compression method (1), language tag\0, translated keyword\0
            let pos = nulIndex + 3;
            const langEnd = payload.indexOf(0, pos);
            if (langEnd !== -1) {
              const transEnd = payload.indexOf(0, langEnd + 1);
              if (transEnd !== -1) pos = transEnd + 1;
            }
            const compressed = payload[nulIndex + 1] === 1;
            if (!compressed && pos < payload.length) {
              const value = cleanText(utf8Decoder.decode(payload.subarray(pos)));
              if (value) result.textEntries.push({ key, value });
            }
          }
        }
      }
    } else if (type === "IEND") {
      break;
    }

    offset = payloadEnd + 4;
  }
}

export function inspectImageMetadata(buffer: ArrayBuffer): ExifInspectionResult {
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 12) return createEmptyResult();

  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    const result = createEmptyResult("jpeg");
    inspectJpeg(bytes, result);
    return result;
  }

  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    const result = createEmptyResult("png");
    inspectPng(bytes, result);
    return result;
  }

  if (
    readAscii(bytes, 0, 4) === "RIFF" &&
    readAscii(bytes, 8, 4) === "WEBP"
  ) {
    const result = createEmptyResult("webp");
    inspectWebp(bytes, result);
    return result;
  }

  return createEmptyResult();
}
