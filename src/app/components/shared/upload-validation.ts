import type { FileRejection } from "react-dropzone";

export type UploadAccept = Record<string, string[]>;

/** Match the MIME/extension OR behavior used by the file picker/dropzone. */
export function acceptsUpload(file: Pick<File, "name" | "type">, accept: UploadAccept): boolean {
  const name = file.name.toLowerCase();
  const mime = file.type.toLowerCase();
  const entries = Object.entries(accept);
  return entries.length === 0 || entries.some(([type, extensions]) => {
    const rule = type.toLowerCase();
    return (rule.endsWith("/*") ? mime.startsWith(rule.slice(0, -1)) : mime === rule)
      || extensions.some((extension) => name.endsWith(extension.toLowerCase()));
  });
}

export function validatePastedFiles(
  files: File[],
  { accept, maxSizeMB, maxFiles }: { accept: UploadAccept; maxSizeMB: number; maxFiles: number },
): { accepted: File[]; rejected: FileRejection[] } {
  const accepted: File[] = [];
  const rejected: FileRejection[] = [];
  for (const file of files) {
    if (!acceptsUpload(file, accept)) {
      rejected.push({ file, errors: [{ code: "file-invalid-type", message: "Unsupported file format" }] });
    } else if (file.size > maxSizeMB * 1024 * 1024) {
      rejected.push({ file, errors: [{ code: "file-too-large", message: "File is too large" }] });
    } else {
      accepted.push(file);
    }
  }
  if (maxFiles > 0 && accepted.length > maxFiles) {
    rejected.push(...accepted.map((file) => ({
      file, errors: [{ code: "too-many-files", message: "Too many files" }],
    })));
    accepted.length = 0;
  }
  return { accepted, rejected };
}

export function exceedsTotalSize(files: Pick<File, "size">[], maxTotalMB: number): boolean {
  return maxTotalMB > 0 && files.reduce((sum, file) => sum + file.size, 0) > maxTotalMB * 1024 * 1024;
}
