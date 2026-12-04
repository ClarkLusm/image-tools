import type { EditorExport } from "./use-editor-session";

// No object URLs in the timeline. Original is a sentinel, not a duplicate Blob.
export const MAX_HISTORY_ENTRIES = 6;
export const MAX_HISTORY_BYTES = 64 * 1024 * 1024;
export type HistoryEntry = { id: number; output: EditorExport | null };
export type EditorHistoryState = { entries: HistoryEntry[]; cursor: number; nextId: number };

export function initialHistory(): EditorHistoryState {
  return { entries: [{ id: 0, output: null }], cursor: 0, nextId: 1 };
}

export function appendHistory(history: EditorHistoryState, output: EditorExport | null): EditorHistoryState {
  if (!output && !history.entries[history.cursor].output) return history;
  const entries = [...history.entries.slice(0, history.cursor + 1), { id: history.nextId, output }];
  let bytes = entries.reduce((sum, entry) => sum + (entry.output?.blob.size ?? 0), 0);
  // Keep original and newest state. A single oversized current export remains
  // downloadable, but older outputs are evicted to bound retained history.
  while (entries.length > 2 && (entries.length > MAX_HISTORY_ENTRIES || bytes > MAX_HISTORY_BYTES)) {
    const [removed] = entries.splice(1, 1);
    bytes -= removed.output?.blob.size ?? 0;
  }
  return { entries, cursor: entries.length - 1, nextId: history.nextId + 1 };
}

export function navigateHistory(history: EditorHistoryState, index: number): EditorHistoryState {
  if (!Number.isInteger(index) || index < 0 || index >= history.entries.length || index === history.cursor) return history;
  return { ...history, cursor: index };
}
