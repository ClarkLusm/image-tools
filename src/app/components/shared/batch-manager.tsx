"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useLocale } from "next-intl";
import { Eye } from "lucide-react";
import { Button, IconButton } from "@/app/components/ui/button";
import { Select } from "@/app/components/ui/input";
import { Card } from "@/app/components/ui/card";
import { formatBytes } from "@/lib/image-utils";
import { pickText } from "@/lib/localized-text";
import { batchStatusLabel } from "./batch-workspace-helpers";
import { batchView, selectedEntries, toggleVisibleSelection, type BatchId, type BatchFilter, type BatchSort, type BatchEntry } from "./batch-manager-state";

export type ManagedImage = BatchEntry & {
  file: File; previewUrl: string; blob?: Blob; error?: string; appliedQuality?: number;
};

export function useBatchManager<T extends ManagedImage>(entries: readonly T[]) {
  const locale = useLocale();
  const [filter, setFilter] = useState<BatchFilter>("all");
  const [sort, setSort] = useState<BatchSort>("upload");
  const [ids, setIds] = useState<Set<BatchId>>(() => new Set());
  const [inspectedId, setInspectedId] = useState<BatchId | null>(null);
  // Keep render data free of DOM refs. Each manager gets its own stable IDs.
  const controlId = useId();
  const filterControlId = controlId + "-filter";
  const inspectControlId = (id: BatchId) => controlId + "-inspect-" + typeof id + "-" + encodeURIComponent(String(id));
  const visible = useMemo(() => batchView(entries, filter, sort, locale), [entries, filter, sort, locale]);
  const selected = useMemo(() => selectedEntries(entries, ids), [entries, ids]);
  const selectedIds = useMemo(() => new Set(selected.map(entry => entry.id)), [selected]);
  const visibleIds = useMemo(() => new Set(visible.map(entry => entry.id)), [visible]);
  const inspected = entries.find(entry => entry.id === inspectedId);
  function forget(id: BatchId) {
    setIds(current => { const next = new Set(current); next.delete(id); return next; });
    setInspectedId(current => current === id ? null : current);
  }
  return {
    filter, setFilter, sort, setSort, visible, selected, selectedIds, inspected,
    allVisibleSelected: visible.length > 0 && visible.every(entry => selectedIds.has(entry.id)),
    hiddenCount: selected.filter(entry => !visibleIds.has(entry.id)).length,
    toggle: (id: BatchId) => setIds(current => {
      const next = new Set(selectedEntries(entries, current).map(entry => entry.id));
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    }),
    toggleVisible: () => setIds(current => toggleVisibleSelection(new Set(selectedEntries(entries, current).map(entry => entry.id)), visible)),
    clearSelection: () => setIds(new Set()),
    filterControlId, inspectControlId,
    inspect: (id: BatchId) => setInspectedId(current => current === id ? null : id),
    closeInspector: () => {
      // Resolve DOM elements only in this event handler, not during rendering.
      const trigger = inspectedId === null ? null : document.getElementById(inspectControlId(inspectedId));
      setInspectedId(null);
      // The originating row may have been filtered out or removed.
      if (trigger instanceof HTMLButtonElement && !trigger.disabled) trigger.focus();
      else document.getElementById(filterControlId)?.focus();
    },
    forget,
    reset: () => { setIds(new Set()); setInspectedId(null); setFilter("all"); setSort("upload"); },
  };
}

type Manager = ReturnType<typeof useBatchManager<ManagedImage>>;
type GroupAction = { label: string; count: number; run: () => void };

export function BatchManagerPanel({ manager, total, disabled, actions }: {
  manager: Manager; total: number; disabled: boolean; actions: GroupAction[];
}) {
  const locale = useLocale();
  const id = useId();
  const filters: BatchFilter[] = ["all", "pending", "processing", "done", "failed"];
  return <Card className="space-y-3">
    <section aria-labelledby={id} className="min-w-0 space-y-3">
      <h2 id={id} className="text-base font-semibold">{pickText(locale, { en: "Manage images", vi: "Quản lý ảnh", de: "Bilder verwalten" })}</h2>
      <div className="grid min-w-0 gap-2 sm:grid-cols-2">
        <label className="min-w-0 space-y-1 text-sm font-medium">{pickText(locale, { en: "Filter status", vi: "Lọc trạng thái", de: "Status filtern" })}
          <Select id={manager.filterControlId} value={manager.filter} onChange={event => manager.setFilter(event.target.value as BatchFilter)}>
            {filters.map(filter => <option key={filter} value={filter}>{filter === "all" ? pickText(locale, { en: "All statuses", vi: "Tất cả trạng thái", de: "Alle Status" }) : batchStatusLabel(locale, filter)}</option>)}
          </Select>
        </label>
        <label className="min-w-0 space-y-1 text-sm font-medium">{pickText(locale, { en: "Sort images", vi: "Sắp xếp ảnh", de: "Bilder sortieren" })}
          <Select value={manager.sort} onChange={event => manager.setSort(event.target.value as BatchSort)}>
            <option value="upload">{pickText(locale, { en: "Upload order", vi: "Thứ tự tải lên", de: "Upload-Reihenfolge" })}</option>
            <option value="name">{pickText(locale, { en: "Name (A–Z)", vi: "Tên (A–Z)", de: "Name (A–Z)" })}</option>
            <option value="size">{pickText(locale, { en: "Original size (largest first)", vi: "Dung lượng gốc (lớn trước)", de: "Originalgröße (größte zuerst)" })}</option>
          </Select>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="compact" disabled={!manager.visible.length || disabled}
          aria-pressed={manager.allVisibleSelected} onClick={manager.toggleVisible}>
          {pickText(locale, { en: "Select visible images", vi: "Chọn ảnh đang hiển thị", de: "Sichtbare Bilder auswählen" })}
        </Button>
        <Button variant="secondary" size="compact" disabled={!manager.selected.length || disabled} onClick={manager.clearSelection}>
          {pickText(locale, { en: "Clear selection", vi: "Bỏ chọn", de: "Auswahl aufheben" })}
        </Button>
      </div>
      <p role="status" className="text-sm text-body">{pickText(locale, {
        en: String(manager.selected.length) + " selected · " + manager.visible.length + " of " + total + " shown",
        vi: String(manager.selected.length) + " đã chọn · hiển thị " + manager.visible.length + "/" + total,
        de: String(manager.selected.length) + " ausgewählt · " + manager.visible.length + " von " + total + " angezeigt",
      })}{manager.hiddenCount > 0 && " · " + pickText(locale, { en: manager.hiddenCount + " selected outside filter", vi: manager.hiddenCount + " ảnh đã chọn ngoài bộ lọc", de: manager.hiddenCount + " ausgewählte außerhalb des Filters" })}</p>
      {manager.selected.length > 0 && <>
        <p className="text-xs text-muted-foreground">{pickText(locale, { en: "Group actions include selected images outside the current filter, when eligible.", vi: "Thao tác nhóm bao gồm ảnh đã chọn ngoài bộ lọc nếu đủ điều kiện.", de: "Gruppenaktionen umfassen geeignete ausgewählte Bilder auch außerhalb des Filters." })}</p>
        <div className="flex flex-wrap gap-2">
          {actions.map(action => <Button key={action.label} variant="secondary" size="compact" disabled={disabled || !action.count} onClick={action.run}>{action.label} ({action.count})</Button>)}
        </div>
      </>}
      {!manager.visible.length && <p className="text-sm text-muted-foreground">{pickText(locale, { en: "No images match the filter.", vi: "Không có ảnh phù hợp bộ lọc.", de: "Keine Bilder entsprechen dem Filter." })}</p>}
    </section>
  </Card>;
}

export function BatchRowControls({ entry, manager, disabled }: { entry: ManagedImage; manager: Manager; disabled: boolean }) {
  const locale = useLocale();
  const name = entry.file.name;
  return <div className="flex shrink-0 items-center gap-1">
    <label className="flex size-11 cursor-pointer items-center justify-center rounded-ui-md hover:bg-muted">
      <input type="checkbox" className="size-5 accent-primary focus-visible:outline-2 focus-visible:outline-primary"
        aria-label={pickText(locale, { en: "Select " + name, vi: "Chọn " + name, de: name + " auswählen" })}
        disabled={disabled} checked={manager.selectedIds.has(entry.id)} onChange={() => manager.toggle(entry.id)} />
    </label>
    <IconButton id={manager.inspectControlId(entry.id)} aria-label={pickText(locale, { en: "Inspect " + name, vi: "Xem chi tiết " + name, de: name + " prüfen" })}
      aria-expanded={manager.inspected?.id === entry.id} onClick={() => manager.inspect(entry.id)}>
      <Eye aria-hidden="true" className="size-4" />
    </IconButton>
  </div>;
}

function InspectorImage({ entry }: { entry: ManagedImage }) {
  const locale = useLocale();
  const [dimensions, setDimensions] = useState("");
  return <>
    <div className="flex min-h-28 items-center justify-center rounded-ui-md bg-muted p-2">
      {/* eslint-disable-next-line @next/next/no-img-element -- Reuse the existing source preview URL. */}
      <img src={entry.previewUrl} alt={pickText(locale, { en: "Original preview: " + entry.file.name, vi: "Xem trước ảnh gốc: " + entry.file.name, de: "Originalvorschau: " + entry.file.name })}
        className="max-h-48 max-w-full object-contain"
        onLoad={event => { const image = event.currentTarget; if (!image.src.endsWith("/no-image.svg")) setDimensions(image.naturalWidth + " × " + image.naturalHeight + " px"); }}
        onError={event => { setDimensions(""); if (!event.currentTarget.src.endsWith("/no-image.svg")) event.currentTarget.src = "/no-image.svg"; }} />
    </div>
    {dimensions && <p className="text-sm text-body">{pickText(locale, { en: "Original dimensions", vi: "Kích thước gốc", de: "Originalabmessungen" })}: {dimensions}</p>}
  </>;
}

// Only the open inspector owns a result URL. Never create URLs for every row.
function InspectorResultImage({ blob, name }: { blob: Blob; name: string }) {
  const locale = useLocale();
  const ref = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState<{ blob: Blob; dimensions: string } | null>(null);
  const [failed, setFailed] = useState<Blob | null>(null);
  useEffect(() => {
    const image = ref.current;
    if (!image) return;
    const url = URL.createObjectURL(blob);
    image.src = url;
    return () => {
      image.removeAttribute("src");
      URL.revokeObjectURL(url);
    };
  }, [blob]);
  return <div className="min-w-0 space-y-1">
    <h3 className="text-sm font-medium">{pickText(locale, { en: "Result", vi: "Kết quả", de: "Ergebnis" })}</h3>
    <div className="flex min-h-28 items-center justify-center rounded-ui-md bg-muted p-2">
      {/* eslint-disable-next-line @next/next/no-img-element -- Inspector-owned local object URL. */}
      <img ref={ref} alt={pickText(locale, { en: "Result preview: " + name, vi: "Xem trước kết quả: " + name, de: "Ergebnisvorschau: " + name })}
        className={failed === blob ? "hidden" : "max-h-48 max-w-full object-contain"}
        onLoad={event => setLoaded({ blob, dimensions: event.currentTarget.naturalWidth + " × " + event.currentTarget.naturalHeight + " px" })}
        onError={() => setFailed(blob)} />
      {failed === blob && <p className="text-sm text-body">{pickText(locale, { en: "Preview unavailable. The file is still downloadable.", vi: "Không xem trước được. Vẫn có thể tải tệp xuống.", de: "Vorschau nicht verfügbar. Die Datei kann weiterhin heruntergeladen werden." })}</p>}
    </div>
    {loaded?.blob === blob && failed !== blob && <p className="text-sm text-body">{pickText(locale, { en: "Result dimensions", vi: "Kích thước kết quả", de: "Ergebnisabmessungen" })}: {loaded.dimensions}</p>}
  </div>;
}

export function BatchInspector({ entry, onClose, qualityScale = 1 }: {
  entry: ManagedImage | undefined; onClose: () => void; qualityScale?: number;
}) {
  const locale = useLocale();
  if (!entry) return null;
  const title = pickText(locale, { en: "Image details", vi: "Chi tiết ảnh", de: "Bilddetails" });
  return <Card className="space-y-2">
    <section aria-label={title} className="min-w-0 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{title}</h2>
        <Button variant="secondary" size="compact" onClick={onClose}>{pickText(locale, { en: "Close details", vi: "Đóng chi tiết", de: "Details schließen" })}</Button>
      </div>
      <p className="break-all text-sm font-medium">{pickText(locale, { en: "Source", vi: "Ảnh nguồn", de: "Quelle" })}: {entry.file.name}</p>
      <div className={entry.blob && entry.status === "done" ? "grid min-w-0 gap-3 sm:grid-cols-2" : "space-y-1"}>
        <div className="min-w-0 space-y-1">
          <h3 className="text-sm font-medium">{pickText(locale, { en: "Original", vi: "Ảnh gốc", de: "Original" })}</h3>
          <InspectorImage key={String(entry.id)} entry={entry} />
        </div>
        {entry.blob && entry.status === "done" && <InspectorResultImage key={String(entry.id)} blob={entry.blob} name={entry.file.name} />}
      </div>
      <dl className="space-y-2 text-sm">
        <div><dt className="text-muted-foreground">{pickText(locale, { en: "Original file", vi: "Tệp gốc", de: "Originaldatei" })}</dt><dd className="break-all">{formatBytes(entry.file.size)} · {entry.file.type || "—"}</dd></div>
        <div><dt className="text-muted-foreground">{pickText(locale, { en: "Status", vi: "Trạng thái", de: "Status" })}</dt><dd>{batchStatusLabel(locale, entry.status)}</dd></div>
        {entry.blob && <div><dt className="text-muted-foreground">{pickText(locale, { en: "Output file", vi: "Tệp đầu ra", de: "Ausgabedatei" })}</dt><dd className="break-all">{formatBytes(entry.blob.size)} · {entry.blob.type || "—"}</dd></div>}
        {entry.appliedQuality !== undefined && <div><dt className="text-muted-foreground">{pickText(locale, { en: "Applied quality", vi: "Chất lượng đã áp dụng", de: "Angewandte Qualität" })}</dt><dd>{Math.round(entry.appliedQuality * qualityScale)}%</dd></div>}
      </dl>
      {entry.error && <p className="break-words text-sm text-error">{entry.error}</p>}
    </section>
  </Card>;
}
