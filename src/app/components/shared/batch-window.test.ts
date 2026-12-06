import { describe, expect, it } from "vitest";
import { batchOffsets, visibleBatchIndices } from "./batch-window";
describe("batch window geometry", () => {
  it("uses measured variable heights and estimates only unmeasured rows", () => {
    expect(batchOffsets([1, 2, 3], new Map([[1, 100], [3, 250]]))).toEqual([0, 100, 260, 510]);
  });
  it("renders a bounded visible window and keeps a focused offscreen row mounted", () => {
    const ids = Array.from({ length: 100 }, (_, i) => i);
    const offsets = batchOffsets(ids, new Map());
    const indices = visibleBatchIndices(offsets, 8000, 640, 0);
    expect(indices).toContain(0);
    expect(indices).toContain(50);
    expect(indices).not.toContain(99);
    expect(indices.length).toBeLessThan(15);
    expect(visibleBatchIndices(offsets, offsets[100] - 640, 640, -1)).toContain(99);
  });
});
