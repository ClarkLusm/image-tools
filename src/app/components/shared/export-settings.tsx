"use client";

import { useId, useState } from "react";
import { useLocale } from "next-intl";
import { Button } from "@/app/components/ui/button";
import { Input } from "@/app/components/ui/input";
import { Card } from "@/app/components/ui/card";
import { pickText } from "@/lib/localized-text";
import { formatBytes } from "@/lib/image-utils";
import { archiveFilename, exportFilename, splitExportName } from "@/lib/export-filename";
import type { ImageDimensions } from "./editor-geometry";

export function SingleExportSettings({ filename, blob, dimensions, draft, onChange, disabled }: {
  filename: string; blob: Blob; dimensions: ImageDimensions; draft: string;
  onChange: (value: string) => void; disabled?: boolean;
}) {
  const locale = useLocale();
  const id = useId();
  const name = exportFilename(filename, draft, blob.type);
  const extension = splitExportName(name).extension;
  return <section aria-label={pickText(locale, { en: "Export settings", vi: "Cài đặt xuất ảnh", de: "Exporteinstellungen" })} className="min-w-0 space-y-2 border-t border-border pt-3">
    <h3 className="text-sm font-semibold">{pickText(locale, { en: "Export settings", vi: "Cài đặt xuất ảnh", de: "Exporteinstellungen" })}</h3>
    <label htmlFor={id} className="block text-sm font-medium">{pickText(locale, { en: "File name (without extension)", vi: "Tên tệp (không gồm đuôi)", de: "Dateiname (ohne Endung)" })}</label>
    <div className="flex min-w-0 items-center gap-2">
      <Input id={id} disabled={disabled} value={draft} placeholder={splitExportName(filename).stem} maxLength={180} aria-describedby={id + "-help"} onChange={event => onChange(event.target.value)} />
      {extension && <span className="shrink-0 text-sm font-medium">.{extension}</span>}
    </div>
    <p id={id + "-help"} className="break-all text-xs text-muted-foreground">{pickText(locale, { en: "Download as", vi: "Tải xuống với tên", de: "Herunterladen als" })}: {name}</p>
    <p className="break-words text-xs text-body">{blob.type || pickText(locale, { en: "Unknown MIME", vi: "MIME chưa xác định", de: "Unbekannter MIME-Typ" })} · {dimensions.width} × {dimensions.height} px · {formatBytes(blob.size)}</p>
    <Button variant="secondary" size="compact" disabled={disabled || !draft} onClick={() => onChange("")}>{pickText(locale, { en: "Reset file name", vi: "Đặt lại tên tệp", de: "Dateiname zurücksetzen" })}</Button>
  </section>;
}

// Keyed by the actual result URL by the parent. A failed reprocess keeps the
// existing name, a new successful result starts with its own default.
export function useSingleExportName(result: { url: string; filename: string; blob: Blob } | null) {
  const [entry, setEntry] = useState<{ url: string; draft: string } | null>(null);
  const draft = result && entry?.url === result.url ? entry.draft : "";
  return {
    draft,
    setDraft: (value: string) => { if (result) setEntry({ url: result.url, draft: value }); },
    filename: result ? exportFilename(result.filename, draft, result.blob.type) : "",
  };
}

export function useBatchExportNames(defaultArchive: string) {
  const [prefix, setPrefix] = useState("");
  const [archive, setArchive] = useState("");
  return {
    prefix, setPrefix, archive, setArchive,
    filename: (name: string, mime: string) => exportFilename(name, "", mime, prefix),
    archiveFilename: archiveFilename(defaultArchive, archive),
    reset: () => { setPrefix(""); setArchive(""); },
  };
}

export function BatchExportSettings({ names, count, disabled }: {
  names: ReturnType<typeof useBatchExportNames>; count: number; disabled?: boolean;
}) {
  const locale = useLocale();
  const id = useId();
  const title = pickText(locale, { en: "Batch export settings", vi: "Cài đặt xuất hàng loạt", de: "Stapelexporteinstellungen" });
  return <Card className="space-y-3">
    <section aria-label={title} className="min-w-0 space-y-3">
      <h2 className="text-base font-semibold">{title}</h2>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <label className="min-w-0 space-y-1 text-sm font-medium">{pickText(locale, { en: "File name prefix", vi: "Tiền tố tên tệp", de: "Dateinamenspräfix" })}
          <Input value={names.prefix} disabled={disabled} maxLength={60} onChange={event => names.setPrefix(event.target.value)} placeholder={pickText(locale, { en: "Optional", vi: "Không bắt buộc", de: "Optional" })} />
        </label>
        {count > 1 && <label className="min-w-0 space-y-1 text-sm font-medium">{pickText(locale, { en: "ZIP file name (without extension)", vi: "Tên ZIP (không gồm đuôi)", de: "ZIP-Dateiname (ohne Endung)" })}
          <Input value={names.archive} disabled={disabled} maxLength={180} onChange={event => names.setArchive(event.target.value)} placeholder={splitExportName(names.archiveFilename).stem} aria-describedby={id} />
        </label>}
      </div>
      {count > 1 && <p id={id} className="break-all text-xs text-muted-foreground">ZIP: {names.archiveFilename}</p>}
      <p className="text-xs text-muted-foreground">{pickText(locale, { en: "Names change only on export. ZIP entries with duplicate names receive a unique suffix.", vi: "Chỉ đổi tên khi xuất. Các tệp trùng tên trong ZIP được thêm hậu tố riêng.", de: "Namen ändern sich nur beim Export. Doppelte ZIP-Einträge erhalten einen eindeutigen Zusatz." })}</p>
      <Button variant="secondary" size="compact" disabled={disabled || (!names.prefix && !names.archive)} onClick={names.reset}>{pickText(locale, { en: "Reset export names", vi: "Đặt lại tên xuất", de: "Exportnamen zurücksetzen" })}</Button>
    </section>
  </Card>;
}

export function ExportNameDetails({ name, mime }: { name: string; mime: string }) {
  const locale = useLocale();
  return <span className="block break-all text-xs text-muted-foreground">{pickText(locale, { en: "Export", vi: "Xuất", de: "Export" })}: {name} · {mime || pickText(locale, { en: "Unknown MIME", vi: "MIME chưa xác định", de: "Unbekannter MIME-Typ" })}</span>;
}
