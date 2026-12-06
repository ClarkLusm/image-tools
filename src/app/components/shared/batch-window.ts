export const WINDOW_THRESHOLD = 12;
export const ESTIMATED_ROW_HEIGHT = 160;
export const OVERSCAN = 320;
export function batchOffsets(ids: readonly (string | number)[], heights: ReadonlyMap<string | number, number>) {
  const offsets = [0];
  for (const id of ids) offsets.push(offsets[offsets.length - 1] + (heights.get(id) ?? ESTIMATED_ROW_HEIGHT));
  return offsets;
}
export function visibleBatchIndices(offsets: readonly number[], top: number, height: number, focused: number) {
  const count = offsets.length - 1;
  const start = Math.max(0, top - OVERSCAN), end = top + height + OVERSCAN;
  const indices = [];
  for (let i = 0; i < count; i++) {
    if ((offsets[i + 1] >= start && offsets[i] <= end) || i === focused) indices.push(i);
  }
  return indices;
}
