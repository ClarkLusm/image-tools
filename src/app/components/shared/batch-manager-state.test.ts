import { describe, expect, it } from "vitest";
import { batchView, selectedEntries, toggleVisibleSelection, type BatchEntry } from "./batch-manager-state";

const entries: BatchEntry[] = [
  { id: 1, file: { name: "photo10.png", size: 100 }, status: "done" },
  { id: 2, file: { name: "photo2.png", size: 400 }, status: "failed" },
  { id: 3, file: { name: "photo2.png", size: 200 }, status: "done" },
];

describe("batch manager view and selection", () => {
  it("filters and sorts a copy without changing processing order", () => {
    expect(batchView(entries, "done", "size", "en").map(item => item.id)).toEqual([3, 1]);
    expect(batchView(entries, "all", "name", "en").map(item => item.id)).toEqual([2, 3, 1]);
    expect(entries.map(item => item.id)).toEqual([1, 2, 3]);
  });
  it("preserves numeric, accented and duplicate-name order in all supported locales", () => {
    const names = ["photo10.png", "photo2.png", "Ảnh2.png", "anh10.png", "Äpfel.png", "apfel.png", "photo2.png"];
    const rows: BatchEntry[] = names.map((name, id) => ({ id, file: { name, size: 1 }, status: "done" }));
    for (const locale of ["en", "vi", "de"]) {
      const expected = [...rows].sort((a, b) => a.file.name.localeCompare(b.file.name, locale, { numeric: true, sensitivity: "base" }));
      expect(batchView(rows, "all", "name", locale)).toEqual(expected);
    }
    expect(rows.map(row => row.file.name)).toEqual(names);
  });
  it("selects by identity instead of duplicate filenames and ignores removed entries", () => {
    expect(selectedEntries(entries, new Set([3, 99])).map(item => item.id)).toEqual([3]);
  });
  it("selects and deselects only visible items without losing hidden selections", () => {
    const visible = batchView(entries, "done", "upload", "en");
    const first = toggleVisibleSelection(new Set([2]), visible);
    expect([...first].sort()).toEqual([1, 2, 3]);
    expect([...toggleVisibleSelection(first, visible)]).toEqual([2]);
    expect([...toggleVisibleSelection(first, [])].sort()).toEqual([1, 2, 3]);
  });
});
