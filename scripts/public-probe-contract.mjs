// Shared pure HTTP acceptance helpers. No network or production access.
export function validImageProxyQuery(params, assets) {
  const keys = [...params.keys()];
  if (keys.length !== 3 || !["url", "w", "q"].every(key => params.getAll(key).length === 1)) return false;
  const width = params.get("w"), quality = params.get("q");
  return assets.has(params.get("url")) &&
    /^[1-9]\d*$/.test(width ?? "") && Number.isSafeInteger(Number(width)) &&
    /^[1-9]\d*$/.test(quality ?? "") && Number(quality) <= 100;
}

function headerValue(headers, name) {
  return typeof headers?.get === "function" ? headers.get(name) ?? "" : headers?.[name] ?? "";
}

function tokens(value) {
  return value.toLowerCase().split(",").map(item => item.trim());
}

export function validReleaseHealth(status, headers, body, sha) {
  return status === 200 &&
    headerValue(headers, "content-type").split(";")[0].trim().toLowerCase() === "application/json" &&
    tokens(headerValue(headers, "cache-control")).includes("no-store") &&
    tokens(headerValue(headers, "x-robots-tag")).includes("noindex") &&
    body?.service === "optimges-web" && body.status === "ok" && body.releaseSha === sha &&
    Object.keys(body).sort().join(",") === "releaseSha,service,status";
}

export function publicImageContract(path, status, type, bytes) {
  if (status !== 200 || typeof type !== "string" || !Buffer.isBuffer(bytes)) return false;
  const mime = type.split(";")[0].trim().toLowerCase();
  if (path === "/opengraph-image") {
    return mime === "image/png" && bytes.length >= 24 &&
      bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
      bytes.readUInt32BE(8) === 13 && bytes.toString("ascii", 12, 16) === "IHDR" &&
      bytes.readUInt32BE(16) === 1200 && bytes.readUInt32BE(20) === 630;
  }
  if (path === "/favicon.ico") {
    return mime.startsWith("image/") && bytes.length >= 22 &&
      bytes.readUInt16LE(0) === 0 && bytes.readUInt16LE(2) === 1 && bytes.readUInt16LE(4) > 0 &&
      bytes.length >= 6 + 16 * bytes.readUInt16LE(4);
  }
  return false;
}
