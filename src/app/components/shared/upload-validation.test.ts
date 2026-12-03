import { describe, expect, it } from "vitest";
import { acceptsUpload, exceedsTotalSize, validatePastedFiles } from "./upload-validation";

const accept = { "image/png": [".png"], "image/jpeg": [".jpg", ".jpeg"] };
const options = { accept, maxSizeMB: 1, maxFiles: 2 };
const file = (name: string, type: string, size = 2) =>
  new File([new Uint8Array(size)], name, { type });

describe("clipboard and upload validation", () => {
  it("matches MIME, extensions without MIME, and case-insensitive names", () => {
    expect(acceptsUpload(file("clipboard", "image/png"), accept)).toBe(true);
    expect(acceptsUpload(file("photo.JPG", ""), accept)).toBe(true);
    expect(acceptsUpload(file("note.txt", "text/plain"), accept)).toBe(false);
    expect(acceptsUpload(file("photo", "image/webp"), { "image/*": [] })).toBe(true);
  });
  it("accepts valid files and reports invalid and oversized files", () => {
    const valid = file("ok.png", "image/png");
    const result = validatePastedFiles([valid, file("bad.txt", "text/plain"), file("big.png", "image/png", 1048577)], options);
    expect(result.accepted).toEqual([valid]);
    expect(result.rejected.map((r) => r.errors[0].code)).toEqual(["file-invalid-type", "file-too-large"]);
  });
  it("rejects the whole valid subset if the file count exceeds the limit", () => {
    const result = validatePastedFiles([file("a.png", "image/png"), file("b.png", "image/png")], { ...options, maxFiles: 1 });
    expect(result.accepted).toEqual([]);
    expect(result.rejected.every((r) => r.errors[0].code === "too-many-files")).toBe(true);
    expect(validatePastedFiles([file("a.png", "image/png"), file("b.png", "image/png")], { ...options, maxFiles: 0 }).accepted).toHaveLength(2);
  });
  it("checks total upload size without enforcing a limit when zero", () => {
    expect(exceedsTotalSize([{ size: 1048576 }], 1)).toBe(false);
    expect(exceedsTotalSize([{ size: 1048576 }, { size: 1 }], 1)).toBe(true);
    expect(exceedsTotalSize([{ size: 1048577 }], 0)).toBe(false);
  });
});
