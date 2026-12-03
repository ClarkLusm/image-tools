import { downloadBlob } from "@/lib/image-utils";

export type ZipItem = {
  filename: string;
  blob: Blob;
};

/** JSZip overwrites an existing entry with the same name. Allocate names without
 * colliding with other inputs (including names that already have a suffix). */
export function uniqueZipItems(items: ZipItem[]): ZipItem[] {
  const reserved = new Set(items.map((item) => item.filename.toLowerCase()));
  const used = new Set<string>();
  return items.map((item) => {
    const key = item.filename.toLowerCase();
    if (!used.has(key)) {
      used.add(key);
      return item;
    }
    const dot = item.filename.lastIndexOf(".");
    const base = dot > 0 ? item.filename.slice(0, dot) : item.filename;
    const ext = dot > 0 ? item.filename.slice(dot) : "";
    let index = 2;
    let filename = `${base} (${index})${ext}`;
    while (used.has(filename.toLowerCase()) || reserved.has(filename.toLowerCase())) {
      index += 1;
      filename = `${base} (${index})${ext}`;
    }
    used.add(filename.toLowerCase());
    return { ...item, filename };
  });
}

export const downloadZip = async (items: ZipItem[], zipName: string) => {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  uniqueZipItems(items).forEach((item) => {
    zip.file(item.filename, item.blob);
  });
  const blob = await zip.generateAsync({ type: "blob" });
  downloadBlob(blob, zipName);
};
