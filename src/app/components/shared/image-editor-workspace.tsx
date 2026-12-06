"use client";

import type { ReactNode } from "react";
import dynamic from "next/dynamic";
import { useLocale } from "next-intl";
import type { PercentCrop } from "react-image-crop";
import "react-image-crop/dist/ReactCrop.css";
import { Download } from "lucide-react";
import { Uploader } from "./uploader";
import { ToolWorkspace } from "./tool-workspace";
import { ToolActionBar } from "./tool-action-bar";
import { ToolFeedback } from "./tool-feedback";
import { ZoomableImage } from "./preview-viewport";
import { DraftHistoryControls, type DraftControls } from "./draft-history-controls";
import { EditorHistoryPanel, type HistoryControls } from "./editor-history-panel";
import { SingleExportSettings, useSingleExportName } from "./export-settings";
import { ExportFormatSettings, type ConvertExport } from "./export-format-settings";
import { Card } from "@/app/components/ui/card";
import { Button } from "@/app/components/ui/button";
import { downloadBlob, formatBytes } from "@/lib/image-utils";
import { pickText } from "@/lib/localized-text";
import type { EditorSource, EditorResult } from "./use-editor-session";
import type { ImageDimensions } from "./editor-geometry";

const ReactCrop = dynamic(() => import("react-image-crop"), { ssr: false });

export function EditorImage({ url, alt }: { url: string; alt: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- Blob previews are local.
    <img src={url} alt={alt} className="mx-auto block max-h-[min(55dvh,520px)] max-w-full h-auto w-auto object-contain" />
  );
}

export function CropCanvas({ url, crop, onChange, onComplete, aspect, disabled, label }: {
  url: string; crop?: PercentCrop; onChange: (crop: PercentCrop) => void;
  aspect?: number; disabled: boolean; label: string; onComplete?: () => void;
}) {
  return (
    <ReactCrop key={url} crop={crop} onChange={(_, percent) => onChange(percent)} onComplete={onComplete}
      aspect={aspect || undefined} disabled={disabled} keepSelection
      className="max-w-full [&>.ReactCrop__child-wrapper]:max-w-full">
      <EditorImage url={url} alt={label} />
    </ReactCrop>
  );
}

export function EditorDimensions({ label, size }: { label: string; size: ImageDimensions }) {
  return <div className="flex flex-wrap items-center justify-between gap-2 rounded-ui-md bg-muted px-3 py-2 text-sm">
    <span className="text-body">{label}</span>
    <span className="font-semibold tabular-nums">{size.width} × {size.height} px</span>
  </div>;
}

export function ImageEditorWorkspace({ source, result, busy, error, resetKey, onSelect, onEdit, onReset,
  settings, canvas, actions, accept, interactive = false, downloadLabel, editLabel, resetLabel, history, goToHistory, restoreOriginal, convertExport, draftControls,
}: {
  source: EditorSource | null; result: EditorResult | null; busy: boolean; error: string | null;
  resetKey: number; onSelect: (file: File) => void; onEdit: () => void; onReset: () => void;
  settings?: ReactNode; canvas?: ReactNode; actions?: ReactNode; accept?: Record<string, string[]>;
  interactive?: boolean; downloadLabel?: string; editLabel?: string; resetLabel?: string;
  convertExport?: ConvertExport; draftControls?: DraftControls;
} & HistoryControls) {
  const locale = useLocale();
  const exportName = useSingleExportName(result);
  const originalLabel = pickText(locale, { en: "Original size", vi: "Kích thước gốc", de: "Originalgröße" });
  return (
    <div data-tool-active-image={source ? "true" : undefined}>
      <ToolWorkspace settings={source ? (
        <Card className="space-y-4">
          {source.dimensions && <EditorDimensions label={originalLabel} size={source.dimensions} />}
          {result ? <>
            <h2 className="text-base font-semibold" role="status">{pickText(locale, { en: "Image ready", vi: "Ảnh đã sẵn sàng", de: "Bild ist fertig" })}</h2>
            <EditorDimensions label={pickText(locale, { en: "Output size", vi: "Kích thước đầu ra", de: "Ausgabegröße" })} size={result.dimensions} />
            <p className="break-words text-sm text-body">{formatBytes(result.blob.size)} · {result.blob.type}</p>
            <SingleExportSettings filename={result.filename} blob={result.blob} dimensions={result.dimensions} draft={exportName.draft} onChange={exportName.setDraft} disabled={busy} />
            {convertExport && <ExportFormatSettings key={result.url} result={result} busy={busy} convert={convertExport} />}
            {result.note && <ToolFeedback tone="info">{result.note}</ToolFeedback>}
          </> : <>{settings}{draftControls && <DraftHistoryControls controls={draftControls} busy={busy || !source.dimensions} />}</>}
        </Card>
      ) : undefined} actions={source ? (
        <ToolActionBar className="sm:flex-wrap">
          {result ? <>
            <Button variant="secondary" disabled={busy} onClick={onEdit}>{editLabel ?? pickText(locale, { en: "Edit again", vi: "Chỉnh sửa lại", de: "Erneut bearbeiten" })}</Button>
            <Button variant="secondary" disabled={busy} onClick={onReset}>{resetLabel ?? pickText(locale, { en: "Select another image", vi: "Chọn ảnh khác", de: "Weiteres Bild auswählen" })}</Button>
            <Button disabled={busy} onClick={() => downloadBlob(result.blob, exportName.filename)}><Download aria-hidden="true" className="size-4" />{downloadLabel ?? pickText(locale, { en: "Download Image", vi: "Tải ảnh xuống", de: "Bild herunterladen" })}</Button>
          </> : actions}
        </ToolActionBar>
      ) : undefined}>
        <Uploader key={resetKey} processingLocation="local" onFileSelect={onSelect} isProcessing={busy}
          accept={accept} interactivePreview={interactive}
          previewLabel={result ? pickText(locale, { en: "Output preview", vi: "Xem trước kết quả", de: "Ausgabevorschau" }) : undefined}
          previewContent={result ? <ZoomableImage url={result.url} dimensions={result.dimensions} alt={pickText(locale, { en: "Output preview", vi: "Xem trước kết quả", de: "Ausgabevorschau" })} /> : canvas ?? (source?.dimensions ? <ZoomableImage url={source.url} dimensions={source.dimensions} alt={source.file.name} /> : undefined)} />
        {source && !source.dimensions && !error && <ToolFeedback tone="processing">{pickText(locale, { en: "Reading image…", vi: "Đang đọc ảnh…", de: "Bild wird gelesen…" })}</ToolFeedback>}
        {error && <ToolFeedback tone="error">{error}</ToolFeedback>}
        {source?.dimensions && <EditorHistoryPanel history={history} goToHistory={goToHistory} restoreOriginal={restoreOriginal} busy={busy} />}
      </ToolWorkspace>
    </div>
  );
}
