// Export naming is display/download-only. Never re-encode or change a Blob.
const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp",
  "image/gif": "gif", "image/avif": "avif", "image/svg+xml": "svg",
  "image/bmp": "bmp", "image/tiff": "tiff",
};

export function splitExportName(filename: string) {
  const match = filename.match(/\.([a-zA-Z0-9]{1,12})$/);
  return match ? { stem: filename.slice(0, -match[0].length), extension: match[1] } : { stem: filename, extension: "" };
}

export function safeExportStem(value: string) {
  const cleaned = Array.from(value.normalize("NFC")).map(char =>
    char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127 || '\\/:*?"<>|'.includes(char) ? "-" : char
  ).join("").trim().replace(/^[. ]+|[. ]+$/g, "");
  let stem = "";
  const encoder = new TextEncoder();
  let bytes = 0;
  for (const char of cleaned) {
    const length = encoder.encode(char).length;
    if (bytes + length > 180) break;
    stem += char;
    bytes += length;
  }
  stem = stem.replace(/[. ]+$/g, "") || "image";
  // Windows reserves these device names even when an extension is present.
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(stem)) stem = "_" + stem;
  return stem;
}

export function exportFilename(defaultName: string, customStem = "", mime = "", prefix = "") {
  const { stem, extension } = splitExportName(defaultName);
  const key = mime.toLowerCase().split(";")[0].trim();
  const known = Object.prototype.hasOwnProperty.call(EXTENSIONS, key) ? EXTENSIONS[key] : undefined;
  const ext = known === "jpg" && /^(jpg|jpeg)$/i.test(extension) ? extension : known || extension;
  const selected = customStem.trim() ? customStem : stem;
  const name = safeExportStem(prefix.trim() ? safeExportStem(prefix) + "_" + selected : selected);
  return name + (ext ? "." + ext : "");
}

export function archiveFilename(defaultName: string, customStem = "") {
  return safeExportStem(customStem.trim() || splitExportName(defaultName).stem) + ".zip";
}
