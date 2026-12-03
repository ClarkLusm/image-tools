import { describe, expect, it } from "vitest";
import { uniqueZipItems } from "./zip-utils";

describe("unique ZIP filenames", () => {
  it("keeps all outputs including case-insensitive collisions and preexisting suffixes", () => {
    const names = ["photo.jpg", "PHOTO.JPG", "photo (2).jpg", "photo.jpg", "README", "README"];
    const items = names.map((filename, i) => ({ filename, blob: new Blob([String(i)]) }));
    const result = uniqueZipItems(items);
    expect(result.map((item) => item.filename)).toEqual(["photo.jpg", "PHOTO (3).JPG", "photo (2).jpg", "photo (4).jpg", "README", "README (2)"]);
    expect(result.map((item) => item.blob)).toEqual(items.map((item) => item.blob));
    expect(items.map((item) => item.filename)).toEqual(names);
  });
});
