import { describe, expect, it } from "vitest";
import { archiveFilename, exportFilename, safeExportStem, splitExportName } from "./export-filename";
import { uniqueZipItems } from "./zip-utils";

describe("export filenames", () => {
  it("preserves default names, dotted names and jpeg aliases", () => {
    expect(exportFilename("photo.v2_400x200.png", "", "image/png")).toBe("photo.v2_400x200.png");
    expect(exportFilename("photo.jpeg", "", "image/jpeg")).toBe("photo.jpeg");
    expect(exportFilename("old.png", "new.v3", "image/png")).toBe("new.v3.png");
    expect(splitExportName("no-extension")).toEqual({ stem: "no-extension", extension: "" });
  });
  it("uses known actual MIME rather than the requested extension", () => {
    expect(exportFilename("photo.webp", "", "image/png")).toBe("photo.png");
    expect(exportFilename("photo.png", "new", "image/jpeg")).toBe("new.jpg");
    expect(exportFilename("vector.svg", "", "image/svg+xml")).toBe("vector.svg");
    expect(exportFilename("photo.png", "", "application/octet-stream")).toBe("photo.png");
  });
  it("neutralizes path separators, control characters and Windows reserved names", () => {
    expect(safeExportStem("../bad\\name:*?")).toBe("-bad-name---");
    expect(safeExportStem("A" + String.fromCharCode(0) + "B")).toBe("A-B");
    expect(safeExportStem("CON")).toBe("_CON");
    expect(safeExportStem("lpt1.photo")).toBe("_lpt1.photo");
    expect(safeExportStem("...")).toBe("image");
  });
  it("bounds Unicode byte length without splitting code points", () => {
    const name = safeExportStem("ảnh😀".repeat(100));
    expect(new TextEncoder().encode(name).length).toBeLessThanOrEqual(180);
    expect(name).not.toContain("\uFFFD");
  });
  it("applies a prefix and preserves unique ZIP entries after sanitization", () => {
    const blob = new Blob(["x"]);
    const names = ["a:b.png", "a?b.png", "a-b (2).png"].map(name => exportFilename(name, "", "image/png", "web"));
    expect(uniqueZipItems(names.map(filename => ({ filename, blob }))).map(item => item.filename))
      .toEqual(["web_a-b.png", "web_a-b (3).png", "web_a-b (2).png"]);
    expect(archiveFilename("converted-images.zip", "website.v2")).toBe("website.v2.zip");
    expect(archiveFilename("converted-images.zip", "")).toBe("converted-images.zip");
  });
});
