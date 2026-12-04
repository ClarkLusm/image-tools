import { describe, expect, it } from "vitest";
import { appendHistory, initialHistory, navigateHistory, MAX_HISTORY_BYTES, MAX_HISTORY_ENTRIES } from "./editor-history-state";
import type { EditorExport } from "./use-editor-session";

function output(id: number, bytes = 4): EditorExport {
  return { filename: "version-" + id + ".png", dimensions: { width: id, height: id }, blob: new Blob([new Uint8Array(bytes)], { type: "image/png" }) };
}

describe("bounded editor output history", () => {
  it("starts with an original sentinel and never duplicates an original-only state", () => {
    const start = initialHistory();
    expect(start.entries).toEqual([{ id: 0, output: null }]);
    expect(start.cursor).toBe(0);
    expect(appendHistory(start, null)).toBe(start);
    expect(navigateHistory(start, -1)).toBe(start);
    expect(navigateHistory(start, 0.5)).toBe(start);
    expect(navigateHistory(start, 1)).toBe(start);
  });
  it("keeps exact output references for undo, redo and return to original", () => {
    const first = output(1);
    const a = appendHistory(initialHistory(), first);
    const b = appendHistory(a, null);
    expect(b.entries[b.cursor].output).toBeNull();
    const undone = navigateHistory(b, 1);
    expect(undone.entries[undone.cursor].output).toBe(first);
    expect(navigateHistory(undone, 2).entries[2].output).toBeNull();
    expect(undone.entries).toBe(b.entries);
  });
  it("drops redo entries on a new successful result without mutating prior history", () => {
    const a = appendHistory(appendHistory(initialHistory(), output(1)), output(2));
    const b = appendHistory(navigateHistory(a, 1), output(3));
    expect(a.entries.map(e => e.id)).toEqual([0, 1, 2]);
    expect(b.entries.map(e => e.id)).toEqual([0, 1, 3]);
    expect(b.cursor).toBe(2);
  });
  it("evicts oldest entries, retaining original and latest within the count bound", () => {
    let state = initialHistory();
    for (let i = 1; i <= 9; i++) state = appendHistory(state, output(i));
    expect(state.entries).toHaveLength(MAX_HISTORY_ENTRIES);
    expect(state.entries.map(e => e.id)).toEqual([0, 5, 6, 7, 8, 9]);
    expect(state.cursor).toBe(5);
  });
  it("enforces retained blob budget, except a single oversized current result", () => {
    // Simulate encoded sizes without allocating tens of MB for the fixture.
    const sized = (id: number, size: number) => {
      const entry = output(id);
      Object.defineProperty(entry.blob, "size", { value: size });
      return entry;
    };
    const first = sized(1, MAX_HISTORY_BYTES - 10);
    const second = sized(2, 20);
    const history = appendHistory(appendHistory(initialHistory(), first), second);
    expect(history.entries.map(e => e.id)).toEqual([0, 2]);
    const huge = sized(3, MAX_HISTORY_BYTES + 1);
    const next = appendHistory(history, huge);
    expect(next.entries.map(e => e.id)).toEqual([0, 3]);
    expect(next.entries[next.cursor].output).toBe(huge);
    const original = appendHistory(next, null);
    expect(original.entries.map(e => e.id)).toEqual([0, 4]);
  });
});
