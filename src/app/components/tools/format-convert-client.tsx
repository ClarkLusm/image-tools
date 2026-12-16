"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale } from "next-intl";
import { Download, Settings, X } from "lucide-react";
import { Uploader } from "@/app/components/shared/uploader";
import { Button, IconButton } from "@/app/components/ui/button";
import { Card } from "@/app/components/ui/card";
import { Slider } from "@/app/components/ui/slider";
import { ToolWorkspace } from "@/app/components/shared/tool-workspace";
import { ResultActions } from "@/app/components/shared/result-actions";
import { ToolFeedback } from "@/app/components/shared/tool-feedback";
import { BatchFileRow, FileStatus, type BatchStatus } from "@/app/components/shared/batch-file-row";
import { ProgressBar } from "@/app/components/shared/batch-progress";
import { BatchInspector, BatchManagerPanel, BatchRowControls, useBatchManager } from "@/app/components/shared/batch-manager";
import { VirtualBatchList } from "@/app/components/shared/virtual-batch-list";
import { BatchExportSettings, ExportNameDetails, useBatchExportNames } from "@/app/components/shared/export-settings";
import { ResultSummary } from "@/app/components/shared/result-summary";
import { BatchThumbnail, batchStatusLabel } from "@/app/components/shared/batch-workspace-helpers";
import { downloadBlob, formatBytes } from "@/lib/image-utils";
import { createConvertToSvgJob, downloadImageToolsArtifact, resolveSingleJobDownloadUrl, waitForImageToolsJobCompletion } from "@/lib/image-tools-api";
import { downloadZip } from "@/lib/zip-utils";
import { useImageWorker } from "@/app/hooks/use-image-worker";
import { pickText } from "@/lib/localized-text";

type WorkerConvertTask = "convert-to-jpg" | "convert-to-webp" | "convert-to-png";
type ConvertTask = WorkerConvertTask | "convert-to-svg";
type FormatConvertClientProps = {
  task: ConvertTask;
  accept: Record<string, string[]>;
  outputExt: string;
  outputMime: string;
  qualityDefault?: number;
  showQuality?: boolean;
  buttonLabel?: string;
  note?: string;
  autoProcessOnSelect?: boolean;
};
type ConversionItem = {
  id: number;
  file: File;
  previewUrl: string;
  status: BatchStatus;
  blob?: Blob;
  error?: string;
  appliedQuality?: number;
};

export default function FormatConvertClient({
  task, accept, outputExt, outputMime, qualityDefault = 0.9, showQuality = true,
  buttonLabel, note, autoProcessOnSelect = false,
}: FormatConvertClientProps) {
  const locale = useLocale();
  const exportNames = useBatchExportNames("converted-images.zip");
  const auto = autoProcessOnSelect || task === "convert-to-svg";
  const [items, setItems] = useState<ConversionItem[]>([]);
  const manager = useBatchManager(items);
  const [quality, setQuality] = useState(qualityDefault);
  const [isSettingsOpen, setIsSettingsOpen] = useState(!auto);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zipBusy, setZipBusy] = useState(false);
  const itemsRef = useRef<ConversionItem[]>([]);
  const sequenceRef = useRef(0);
  const activeRef = useRef<AbortController | null>(null);
  const { processImage } = useImageWorker();

  // All list mutations use the same synchronous snapshot; object URLs are created
  // outside state updaters and revoked on removal, replacement or unmount.
  function commitItems(next: ConversionItem[]) {
    itemsRef.current = next;
    setItems(next);
  }
  function updateItem(id: number, changes: Partial<ConversionItem>) {
    commitItems(itemsRef.current.map((item) => item.id === id ? { ...item, ...changes } : item));
  }
  useEffect(() => () => {
    activeRef.current?.abort();
    activeRef.current = null;
    itemsRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    itemsRef.current = [];
  }, []);

  async function convertFile(file: File, appliedQuality: number, signal: AbortSignal) {
    if (task === "convert-to-svg") {
      const jobId = await createConvertToSvgJob(file);
      const completed = await waitForImageToolsJobCompletion(jobId, { signal });
      const url = resolveSingleJobDownloadUrl(completed, ["convertedUrl", "resultUrl"]);
      if (!url) throw new Error(pickText(locale, { en: "The SVG output is not available yet.", vi: "Tệp SVG đầu ra hiện chưa sẵn sàng.", de: "Die SVG-Ausgabe ist noch nicht verfügbar." }));
      return downloadImageToolsArtifact(url);
    }
    const blob = await processImage(task, file, { quality: appliedQuality, mimeType: outputMime, fillWhite: outputMime === "image/jpeg" });
    if (!blob) throw new Error(pickText(locale, { en: "Conversion failed. Please try another image.", vi: "Chuyển đổi thất bại. Vui lòng thử ảnh khác.", de: "Die Konvertierung ist fehlgeschlagen. Versuche es mit einem anderen Bild." }));
    return blob;
  }

  async function run(selected: ConversionItem[]) {
    if (!selected.length || activeRef.current) return;
    const controller = new AbortController();
    activeRef.current = controller;
    const applied = quality;
    const ids = new Set(selected.map((item) => item.id));
    setBusy(true);
    setError(null);
    commitItems(itemsRef.current.map((item) => ids.has(item.id)
      ? { ...item, status: "pending", blob: undefined, error: undefined, appliedQuality: showQuality && task !== "convert-to-svg" ? applied : undefined }
      : item));
    try {
      for (const item of selected) {
        if (controller.signal.aborted) return;
        updateItem(item.id, { status: "processing" });
        try {
          const blob = await convertFile(item.file, applied, controller.signal);
          if (controller.signal.aborted) return;
          updateItem(item.id, { status: "done", blob });
        } catch (failure) {
          if (controller.signal.aborted) return;
          updateItem(item.id, { status: "failed", error: failure instanceof Error ? failure.message : pickText(locale, { en: "Conversion failed.", vi: "Chuyển đổi thất bại.", de: "Konvertierung fehlgeschlagen." }) });
        }
      }
    } finally {
      if (activeRef.current === controller) {
        activeRef.current = null;
        setBusy(false);
      }
    }
  }

  function selectFiles(files: File[]) {
    if (!files.length || activeRef.current || zipBusy) return;
    const next = files.map((file): ConversionItem => ({
      id: ++sequenceRef.current, file, previewUrl: URL.createObjectURL(file), status: "pending",
    }));
    if (!auto || !itemsRef.current.length) { manager.reset(); exportNames.reset(); }
    if (!auto) itemsRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    commitItems(auto ? [...itemsRef.current, ...next] : next);
    setError(null);
    if (auto) void run(next);
  }

  function remove(id: number) {
    if (activeRef.current || zipBusy) return;
    const item = itemsRef.current.find((entry) => entry.id === id);
    if (item) URL.revokeObjectURL(item.previewUrl);
    commitItems(itemsRef.current.filter((entry) => entry.id !== id));
    manager.forget(id);
  }

  function clear() {
    if (activeRef.current || zipBusy) return;
    itemsRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    commitItems([]);
    manager.reset();
    exportNames.reset();
    setError(null);
  }

  const filename = (file: File) => file.name.replace(/\.[^/.]+$/, "") + outputExt;
  const exportName = (item: ConversionItem) => exportNames.filename(filename(item.file), item.blob?.type ?? "");
  const done = items.filter((item): item is ConversionItem & { blob: Blob } => item.status === "done" && Boolean(item.blob));
  const failed = items.filter((item) => item.status === "failed");
  const pending = items.filter((item) => item.status === "pending");
  const changed = done.filter((item) => item.appliedQuality !== undefined && item.appliedQuality !== quality);
  const selectedDone = done.filter(entry => manager.selectedIds.has(entry.id));
  const selectedPending = pending.filter(entry => manager.selectedIds.has(entry.id));
  const selectedFailed = failed.filter(entry => manager.selectedIds.has(entry.id));
  const selectedChanged = changed.filter(entry => manager.selectedIds.has(entry.id));
  const progressLabel = pickText(locale, { en: "Batch Progress", vi: "Tiến trình hàng loạt", de: "Fortschritt des Stapels" });
  const resultsLabel = pickText(locale, { en: "Your images", vi: "Ảnh của bạn", de: "Deine Bilder" });
  const retryLabel = pickText(locale, { en: "Retry", vi: "Thử lại", de: "Erneut versuchen" });
  const reconvertLabel = pickText(locale, { en: "Apply new quality", vi: "Áp dụng chất lượng mới", de: "Neue Qualität anwenden" });
  const downloadLabel = pickText(locale, { en: "Download Image", vi: "Tải ảnh xuống", de: "Bild herunterladen" });
  const zipLabel = pickText(locale, { en: "Download All (ZIP)", vi: "Tải tất cả (ZIP)", de: "Alle herunterladen (ZIP)" });

  async function downloadResults(selected = done) {
    if (busy || zipBusy || !selected.length) return;
    if (selected.length === 1) {
      downloadBlob(selected[0].blob, exportName(selected[0]));
      return;
    }
    setZipBusy(true);
    try {
      await downloadZip(selected.map((item) => ({ blob: item.blob, filename: exportName(item) })), exportNames.archiveFilename);
    } catch {
      setError(pickText(locale, { en: "Could not create ZIP. Try individual downloads.", vi: "Không thể tạo ZIP. Hãy tải từng ảnh.", de: "ZIP konnte nicht erstellt werden. Lade einzelne Bilder herunter." }));
    } finally {
      setZipBusy(false);
    }
  }

  const qualitySettings = showQuality && task !== "convert-to-svg" && isSettingsOpen;
  return (
    <div data-tool-active-image={items.length ? "true" : undefined}>
      <ToolWorkspace settings={qualitySettings ? (
        <Card className="space-y-4">
          <h2 className="text-base font-semibold">{pickText(locale, { en: "Quality Settings", vi: "Cài đặt chất lượng", de: "Qualitätseinstellungen" })}</h2>
          <label htmlFor="conversion-quality" className="flex justify-between text-sm font-medium">
            {pickText(locale, { en: "Quality", vi: "Chất lượng", de: "Qualität" })}
            <span className="text-primary">{Math.round(quality * 100)}%</span>
          </label>
          <Slider id="conversion-quality" min={0.1} max={1} step={0.01} value={quality} disabled={busy || zipBusy} onChange={(event) => setQuality(Number(event.target.value))} />
          <p className="text-xs text-muted-foreground">{pickText(locale, { en: "Existing results keep their applied quality until converted again.", vi: "Kết quả hiện có giữ chất lượng đã áp dụng cho đến khi chuyển đổi lại.", de: "Vorhandene Ergebnisse behalten ihre Qualität bis zur erneuten Konvertierung." })}</p>
          {changed.length > 0 && <Button variant="secondary" className="w-full" disabled={busy || zipBusy} onClick={() => void run(changed)}>{reconvertLabel} ({changed.length})</Button>}
        </Card>
      ) : undefined}>
        {items.length > 0 && (
          <ResultActions>
            {done.length > 0 && <Button disabled={busy || zipBusy} loading={zipBusy} onClick={() => void downloadResults()}><Download aria-hidden="true" className="size-4" />{done.length > 1 ? zipLabel : downloadLabel}</Button>}
            {!auto && pending.length > 0 && <Button disabled={busy || zipBusy} onClick={() => void run(pending)}>{buttonLabel ?? pickText(locale, { en: "Convert", vi: "Chuyển đổi", de: "Konvertieren" })} ({pending.length})</Button>}
            {failed.length > 0 && <Button variant="secondary" disabled={busy || zipBusy} onClick={() => void run(failed)}>{retryLabel} ({failed.length})</Button>}
            <Button variant="secondary" disabled={busy || zipBusy} onClick={clear}>{pickText(locale, { en: "Clear list", vi: "Xóa danh sách", de: "Liste leeren" })}</Button>
          </ResultActions>
        )}
        <Uploader processingLocation={task === "convert-to-svg" ? "server" : "local"}
          onFileSelect={(file) => selectFiles([file])} onFilesSelect={selectFiles}
          accept={accept} maxFiles={10} showSelectedPreview={false} isProcessing={busy || zipBusy}
          topRightAction={showQuality && task !== "convert-to-svg" ? (
            <IconButton aria-label={pickText(locale, { en: "Toggle quality settings", vi: "Bật hoặc tắt cài đặt chất lượng", de: "Qualitätseinstellungen ein- oder ausblenden" })}
              aria-pressed={isSettingsOpen} onClick={() => setIsSettingsOpen((value) => !value)}><Settings aria-hidden="true" className="size-5" /></IconButton>
          ) : undefined} />
        {items.length > 0 && <p className="text-xs text-muted-foreground">{auto ? pickText(locale, { en: "New images are added to this batch.", vi: "Ảnh mới được thêm vào danh sách hiện tại.", de: "Neue Bilder werden diesem Stapel hinzugefügt." }) : pickText(locale, { en: "Selecting new images replaces this batch.", vi: "Chọn ảnh mới sẽ thay thế danh sách hiện tại.", de: "Eine neue Auswahl ersetzt diesen Stapel." })}</p>}
        {note && <ToolFeedback tone="info">{note}</ToolFeedback>}
        {outputMime === "image/jpeg" && <p className="text-xs text-muted-foreground">{pickText(locale, { en: "JPEG does not support transparency. Transparent areas are filled with white.", vi: "JPEG không hỗ trợ nền trong suốt. Vùng trong suốt được tô trắng.", de: "JPEG unterstützt keine Transparenz. Transparente Bereiche werden weiß gefüllt." })}</p>}
        {error && <ToolFeedback tone="error">{error}</ToolFeedback>}
        {items.length > 0 && <>
          <Card className="space-y-3">
            <h2 className="text-base font-semibold">{progressLabel}</h2>
            <p role="status" className="text-sm text-body">{pickText(locale, {
              en: `${done.length} of ${items.length} completed · ${failed.length} failed`,
              vi: `${done.length}/${items.length} hoàn tất · ${failed.length} thất bại`,
              de: `${done.length} von ${items.length} fertig · ${failed.length} fehlgeschlagen`,
            })}</p>
            <ProgressBar
              value={(done.length + failed.length) * 100 / items.length}
              label={progressLabel}
              tone={failed.length > 0 ? (done.length > 0 ? "warning" : "error") : "primary"}
            />
          </Card>
          {done.length > 0 && <ResultSummary metrics={[
            { label: pickText(locale, { en: "Original", vi: "Gốc", de: "Original" }), value: formatBytes(done.reduce((sum, item) => sum + item.file.size, 0)) },
            { label: pickText(locale, { en: "Output", vi: "Đầu ra", de: "Ausgabe" }), value: formatBytes(done.reduce((sum, item) => sum + item.blob.size, 0)) },
            { label: pickText(locale, { en: "Format", vi: "Định dạng", de: "Format" }), value: [...new Set(done.map(item => item.blob.type || "—"))].join(", ") },
          ]} />}
          {done.length > 0 && <BatchExportSettings names={exportNames} count={done.length} disabled={busy || zipBusy} />}
          <BatchManagerPanel manager={manager} total={items.length} disabled={busy || zipBusy} actions={[
            { label: pickText(locale, { en: "Download selected", vi: "Tải ảnh đã chọn", de: "Ausgewählte herunterladen" }), count: selectedDone.length, run: () => void downloadResults(selectedDone) },
            { label: pickText(locale, { en: "Process selected", vi: "Xử lý ảnh đã chọn", de: "Ausgewählte verarbeiten" }), count: selectedPending.length, run: () => void run(selectedPending) },
            { label: pickText(locale, { en: "Retry selected", vi: "Thử lại ảnh đã chọn", de: "Ausgewählte erneut versuchen" }), count: selectedFailed.length, run: () => void run(selectedFailed) },
            { label: pickText(locale, { en: "Apply quality to selected", vi: "Áp dụng chất lượng cho ảnh đã chọn", de: "Qualität auf Auswahl anwenden" }), count: selectedChanged.length, run: () => void run(selectedChanged) },
            { label: pickText(locale, { en: "Remove selected", vi: "Xóa ảnh đã chọn", de: "Ausgewählte entfernen" }), count: manager.selected.length, run: () => { manager.selected.forEach(entry => remove(entry.id)); manager.clearSelection(); } },
          ]} />
          <BatchInspector entry={manager.inspected} onClose={manager.closeInspector} qualityScale={100} />
          <section aria-label={resultsLabel} className="rounded-ui-lg border border-border bg-surface">
            <VirtualBatchList entries={manager.visible} renderRow={item => <BatchFileRow key={item.id} name={item.file.name} selection={<BatchRowControls entry={item} manager={manager} disabled={busy || zipBusy} />}
              preview={<BatchThumbnail url={item.previewUrl} />}
              details={<>{formatBytes(item.file.size)}{item.blob && <> → {formatBytes(item.blob.size)}<ExportNameDetails name={exportName(item)} mime={item.blob.type} /></>}
                {item.appliedQuality !== undefined && <> · {pickText(locale, { en: "Quality", vi: "Chất lượng", de: "Qualität" })} {Math.round(item.appliedQuality * 100)}%</>}</>}
              status={<FileStatus status={item.status} label={batchStatusLabel(locale, item.status)} />}
              error={item.error}
              actions={<>
                {item.blob && <IconButton aria-label={pickText(locale, { en: `Download ${item.file.name}`, vi: `Tải ${item.file.name}`, de: `${item.file.name} herunterladen` })} onClick={() => item.blob && downloadBlob(item.blob, exportName(item))}><Download aria-hidden="true" className="size-4" /></IconButton>}
                {item.status === "failed" && <Button variant="secondary" size="compact" disabled={busy || zipBusy} onClick={() => void run([item])}>{retryLabel}</Button>}
                <IconButton disabled={busy || zipBusy} aria-label={pickText(locale, { en: `Remove ${item.file.name}`, vi: `Xóa ${item.file.name}`, de: `${item.file.name} entfernen` })} onClick={() => remove(item.id)}><X aria-hidden="true" className="size-4" /></IconButton>
              </>} />} />
          </section>
        </>}
      </ToolWorkspace>
    </div>
  );
}
