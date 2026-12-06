"use client";

import type { ReactNode } from "react";
import { useLocale } from "next-intl";
import { Download } from "lucide-react";
import { Uploader } from "./uploader";
import { ToolWorkspace } from "./tool-workspace";
import { ToolActionBar } from "./tool-action-bar";
import { ToolFeedback } from "./tool-feedback";
import { ComparisonCanvas } from "./comparison-canvas";
import { ZoomableImage } from "./preview-viewport";
import { DraftHistoryControls, type DraftControls } from "./draft-history-controls";
import { EditorHistoryPanel, type HistoryControls } from "./editor-history-panel";
import { SingleExportSettings, useSingleExportName } from "./export-settings";
import { ExportFormatSettings, type ConvertExport } from "./export-format-settings";
import { Button } from "@/app/components/ui/button";
import { Card } from "@/app/components/ui/card";
import { downloadBlob, formatBytes } from "@/lib/image-utils";
import { pickText } from "@/lib/localized-text";
import type { EditorSource, EditorResult } from "./use-editor-session";
import type { ImageDimensions } from "./editor-geometry";

const ACCEPT = { "image/jpeg": [".jpg", ".jpeg"], "image/png": [".png"], "image/webp": [".webp"] };

function SizeDetails({ label, dimensions, bytes }: { label: string; dimensions: ImageDimensions; bytes: number }) {
  return <div className="min-w-0 rounded-ui-md bg-muted p-3">
    <p className="text-xs text-muted-foreground">{label}</p>
    <p className="mt-1 break-words text-sm font-semibold tabular-nums">{dimensions.width} × {dimensions.height} px</p>
    <p className="text-xs text-body">{formatBytes(bytes)}</p>
  </div>;
}

export function ImageComparisonWorkspace({ source, result, busy, error, resetKey, onSelect, onReset,
  settings, actions, processingLocation, maxSizeMB = 20, progressContent, downloadLabel, history, goToHistory, restoreOriginal, convertExport, draftControls,
}: {
  source: EditorSource | null; result: EditorResult | null; busy: boolean; error: string | null;
  resetKey: number; onSelect: (file: File) => void; onReset: () => void;
  settings: ReactNode; actions: ReactNode; processingLocation: "local" | "server";
  maxSizeMB?: number; progressContent?: ReactNode; downloadLabel?: string;
  convertExport?: ConvertExport; draftControls?: DraftControls;
} & HistoryControls) {
  const locale = useLocale();
  const exportName = useSingleExportName(result);
  const originalLabel = pickText(locale, { en: "Original size", vi: "Kích thước gốc", de: "Originalgröße" });
  const outputLabel = pickText(locale, { en: "Output size", vi: "Kích thước đầu ra", de: "Ausgabegröße" });
  return (
    <div data-tool-active-image={source ? "true" : undefined}>
      <ToolWorkspace settings={<Card className="space-y-4">
        {settings}
        {source?.dimensions && draftControls && <DraftHistoryControls controls={draftControls} busy={busy} />}
        {source?.dimensions && <div className="space-y-2 border-t border-border pt-4">
          <SizeDetails label={originalLabel} dimensions={source.dimensions} bytes={source.file.size} />
          {result && <>
            <h2 role="status" className="text-sm font-semibold">{pickText(locale, { en: "Result ready", vi: "Kết quả đã sẵn sàng", de: "Ergebnis ist fertig" })}</h2>
            <SizeDetails label={outputLabel} dimensions={result.dimensions} bytes={result.blob.size} />
            <SingleExportSettings filename={result.filename} blob={result.blob} dimensions={result.dimensions} draft={exportName.draft} onChange={exportName.setDraft} disabled={busy} />
            {convertExport && <ExportFormatSettings key={result.url} result={result} busy={busy} convert={convertExport} />}
            {result.note && <p className="break-words text-xs text-muted-foreground">{result.note}</p>}
            <p className="text-xs text-muted-foreground">{pickText(locale, { en: "The preview and download show the selected successful export. Apply settings again to process the original.", vi: "Xem trước và tải xuống dùng kết quả thành công đã chọn. Áp dụng lại thiết lập để xử lý ảnh gốc.", de: "Vorschau und Download zeigen den ausgewählten erfolgreichen Export. Wende die Einstellungen erneut auf das Original an." })}</p>
          </>}
        </div>}
        {busy && progressContent}
      </Card>} actions={source ? <ToolActionBar className="sm:flex-wrap">
        <Button variant="secondary" disabled={busy} onClick={onReset}>{pickText(locale, { en: "Process Another", vi: "Xử lý ảnh khác", de: "Weiteres Bild bearbeiten" })}</Button>
        {actions}
        {result && <Button disabled={busy} onClick={() => downloadBlob(result.blob, exportName.filename)}>
          <Download aria-hidden="true" className="size-4" />{downloadLabel ?? pickText(locale, { en: "Download Image", vi: "Tải ảnh xuống", de: "Bild herunterladen" })}
        </Button>}
      </ToolActionBar> : undefined}>
        <Uploader key={resetKey} onFileSelect={onSelect} accept={ACCEPT} maxSizeMB={maxSizeMB}
          processingLocation={processingLocation} isProcessing={busy} interactivePreview={Boolean(result)}
          previewLabel={result ? pickText(locale, { en: "Before / After", vi: "Trước / Sau", de: "Vorher / Nachher" }) : undefined}
          previewContent={source && result ? <ComparisonCanvas key={result.url} beforeUrl={source.url} afterUrl={result.url} beforeDimensions={source.dimensions ?? result.dimensions} afterDimensions={result.dimensions} /> : source?.dimensions ? <ZoomableImage url={source.url} dimensions={source.dimensions} alt={source.file.name} /> : undefined} />
        {source && !source.dimensions && !error && <ToolFeedback tone="processing">{pickText(locale, { en: "Reading image…", vi: "Đang đọc ảnh…", de: "Bild wird gelesen…" })}</ToolFeedback>}
        {error && <ToolFeedback tone="error">{error}</ToolFeedback>}
        {source?.dimensions && <EditorHistoryPanel history={history} goToHistory={goToHistory} restoreOriginal={restoreOriginal} busy={busy} />}
      </ToolWorkspace>
    </div>
  );
}
