"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocale } from "next-intl";
import { Button } from "@/app/components/ui/button";
import { pickText } from "@/lib/localized-text";
import { batchOffsets, visibleBatchIndices, WINDOW_THRESHOLD } from "./batch-window";

type RowId = string | number;

function MeasuredRow({ id, index, count, top, onHeight, onFocus, onBlur, children }: {
  id: RowId; index: number; count: number; top: number;
  onHeight: (id: RowId, height: number) => void; onFocus: () => void; onBlur: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => onHeight(id, Math.ceil(element.getBoundingClientRect().height));
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [id, onHeight]);
  return <div ref={ref} role="listitem" aria-posinset={index + 1} aria-setsize={count}
    className={index === count - 1 ? "" : "border-b border-border"}
    style={{ position: "absolute", top, left: 0, right: 0 }}
    onFocusCapture={onFocus} onBlurCapture={event => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onBlur();
    }}>{children}</div>;
}

export function VirtualBatchList<T extends { id: RowId }>({ entries, renderRow }: {
  entries: readonly T[]; renderRow: (entry: T) => ReactNode;
}) {
  const locale = useLocale();
  const tr = (en: string, vi: string, de: string) => pickText(locale, { en, vi, de });
  const viewport = useRef<HTMLDivElement>(null);
  const [all, setAll] = useState(false);
  const [scroll, setScroll] = useState({ top: 0, height: 640 });
  const [heights, setHeights] = useState<ReadonlyMap<RowId, number>>(() => new Map());
  const [focused, setFocused] = useState<RowId | null>(null);
  // Stable callback prevents re-observing every row on scroll.
  const onHeight = useMemo(() => (id: RowId, height: number) => {
    if (height > 0) setHeights(current => {
      if (current.get(id) === height) return current;
      const next = new Map(current);
      next.delete(id);
      next.set(id, height);
      // Bound stale measurements even across repeated append/remove cycles.
      if (next.size > 512) {
        const oldest = next.keys().next().value;
        if (oldest !== undefined) next.delete(oldest);
      }
      return next;
    });
  }, []);
  const ids = useMemo(() => entries.map(entry => entry.id), [entries]);
  const offsets = useMemo(() => batchOffsets(ids, heights), [ids, heights]);
  const virtual = entries.length > WINDOW_THRESHOLD && !all;
  const total = offsets[offsets.length - 1];
  const top = Math.min(scroll.top, Math.max(0, total - scroll.height));
  const indices = visibleBatchIndices(offsets, top, scroll.height, focused === null ? -1 : ids.indexOf(focused));
  useEffect(() => {
    if (!virtual) return;
    const element = viewport.current;
    if (!element) return;
    const read = () => setScroll(current => {
      const next = { top: element.scrollTop, height: element.clientHeight };
      return current.top === next.top && current.height === next.height ? current : next;
    });
    const observer = new ResizeObserver(read);
    observer.observe(element);
    element.addEventListener("scroll", read, { passive: true });
    return () => { observer.disconnect(); element.removeEventListener("scroll", read); };
  }, [virtual]);
  if (entries.length <= WINDOW_THRESHOLD) return <>{entries.map(renderRow)}</>;
  return <>
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-3">
      <p className="text-xs text-muted-foreground">{virtual
        ? tr("Large list: rows load as you scroll.", "Danh sách lớn: hàng hiển thị khi cuộn.", "Große Liste: Zeilen werden beim Scrollen angezeigt.")
        : tr("All rows shown.", "Đang hiển thị toàn bộ hàng.", "Alle Zeilen werden angezeigt.")}</p>
      <Button variant="secondary" size="compact" aria-pressed={all} onClick={() => { setAll(value => !value); setScroll({ top: 0, height: 640 }); setFocused(null); }}>
        {all ? tr("Use compact list", "Dùng danh sách tối ưu", "Kompakte Liste verwenden") : tr("Show all images", "Hiện tất cả ảnh", "Alle Bilder anzeigen")}
      </Button>
    </div>
    {virtual ? <div ref={viewport} data-batch-virtual-viewport="" tabIndex={0}
      role="region" aria-label={tr("Scrollable image list", "Danh sách ảnh có thể cuộn", "Scrollbare Bilderliste")}
      className="max-h-[640px] overflow-y-auto focus-visible:outline-2 focus-visible:outline-primary">
      <div role="list" style={{ position: "relative", height: total, overflowAnchor: "none" }}>
        {indices.map(index => <MeasuredRow key={entries[index].id} id={entries[index].id} index={index} count={entries.length}
          top={offsets[index]} onHeight={onHeight} onFocus={() => setFocused(entries[index].id)}
          onBlur={() => setFocused(current => current === entries[index].id ? null : current)}>
          {renderRow(entries[index])}
        </MeasuredRow>)}
      </div>
    </div> : <div role="list">{entries.map((entry, index) => <div key={entry.id} role="listitem" aria-posinset={index + 1} aria-setsize={entries.length}>{renderRow(entry)}</div>)}</div>}
  </>;
}
