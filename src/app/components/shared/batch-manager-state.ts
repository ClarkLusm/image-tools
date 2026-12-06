import type { BatchStatus } from "./batch-file-row";

export type BatchId = string | number;
export type BatchFilter = "all" | BatchStatus;
export type BatchSort = "upload" | "name" | "size";
export type BatchEntry = { id: BatchId; file: Pick<File, "name" | "size">; status: BatchStatus };

export function batchView<T extends BatchEntry>(entries: readonly T[], filter: BatchFilter, sort: BatchSort, locale: string): T[] {
  const visible = entries.filter(entry => filter === "all" || entry.status === filter);
  if (sort === "name" && visible.length > 1) {
    // Reuse the locale-aware comparator for this sort.
    const collator = new Intl.Collator(locale, { numeric: true, sensitivity: "base" });
    visible.sort((a, b) => collator.compare(a.file.name, b.file.name));
  }
  if (sort === "size") visible.sort((a, b) => b.file.size - a.file.size);
  return visible;
}

export function selectedEntries<T extends BatchEntry>(entries: readonly T[], ids: ReadonlySet<BatchId>) {
  return entries.filter(entry => ids.has(entry.id));
}

export function toggleVisibleSelection(ids: ReadonlySet<BatchId>, visible: readonly BatchEntry[]) {
  const next = new Set(ids);
  const all = visible.length > 0 && visible.every(entry => next.has(entry.id));
  for (const entry of visible) {
    if (all) next.delete(entry.id);
    else next.add(entry.id);
  }
  return next;
}
