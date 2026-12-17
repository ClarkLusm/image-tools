"use client";

import { Link } from "@/i18n/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { useLocale } from "next-intl";
import { Download, X } from "lucide-react";
import { Uploader } from "@/app/components/shared/uploader";
import { Button, IconButton, buttonVariants } from "@/app/components/ui/button";
import { Card } from "@/app/components/ui/card";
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
import { createDeepCompressionJob, downloadImageToolsArtifact, resolveDeepCompressionResults, waitForImageToolsJobCompletion } from "@/lib/image-tools-api";
import { downloadZip } from "@/lib/zip-utils";
import { pickText } from "@/lib/localized-text";

type TargetCompressClientProps = { targetSizeKB: number; targetLabel: string };
type FileJob = { id: number; file: File; previewUrl: string; status: BatchStatus; progress: number; blob?: Blob; error?: string };
const ACCEPT = { "image/jpeg": [".jpg", ".jpeg"], "image/png": [".png"], "image/webp": [".webp"], "image/avif": [".avif"] };

export default function TargetCompressClient({ targetSizeKB, targetLabel }: TargetCompressClientProps) {
  const locale = useLocale();
  const overTargetNoteId = useId();
  const exportNames = useBatchExportNames(`compressed-${targetSizeKB}kb.zip`);
  const targetSizeBytes = targetSizeKB * 1024;
  const [jobs, setJobs] = useState<FileJob[]>([]);
  const manager = useBatchManager(jobs);
  const [operation, setOperation] = useState<"compress" | "retry" | null>(null);
  const busy = operation !== null;
  const [zipBusy, setZipBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const jobsRef = useRef<FileJob[]>([]);
  const sequenceRef = useRef(0);
  const activeRef = useRef<AbortController | null>(null);

  function commitJobs(next: FileJob[]) {
    jobsRef.current = next;
    setJobs(next);
  }
  useEffect(() => () => {
    activeRef.current?.abort();
    activeRef.current = null;
    jobsRef.current.forEach((job) => URL.revokeObjectURL(job.previewUrl));
    jobsRef.current = [];
  }, []);

  function selectFiles(files: File[]) {
    if (activeRef.current || zipBusy || !files.length) return;
    jobsRef.current.forEach((job) => URL.revokeObjectURL(job.previewUrl));
    manager.reset();
    exportNames.reset();
    commitJobs(files.map((file) => ({ id: ++sequenceRef.current, file, previewUrl: URL.createObjectURL(file), status: "pending", progress: 0 })));
    setError(null);
  }
  function remove(id: number) {
    if (activeRef.current || zipBusy) return;
    const job = jobsRef.current.find((entry) => entry.id === id);
    if (job) URL.revokeObjectURL(job.previewUrl);
    commitJobs(jobsRef.current.filter((entry) => entry.id !== id));
    manager.forget(id);
  }
  function clear() {
    if (activeRef.current || zipBusy) return;
    jobsRef.current.forEach((job) => URL.revokeObjectURL(job.previewUrl));
    commitJobs([]);
    manager.reset();
    exportNames.reset();
    setError(null);
  }

  async function run(selected: FileJob[]) {
    if (!selected.length || activeRef.current) return;
    const controller = new AbortController();
    activeRef.current = controller;
    const ids = new Set(selected.map((job) => job.id));
    setOperation(selected.every(job => job.status === "failed") ? "retry" : "compress");
    setError(null);
    commitJobs(jobsRef.current.map((job) => ids.has(job.id) ? { ...job, status: "processing", progress: 0, blob: undefined, error: undefined } : job));
    const failureLabel = pickText(locale, { en: "Compression failed for this file.", vi: "Nén thất bại cho tệp này.", de: "Die Komprimierung dieser Datei ist fehlgeschlagen." });
    try {
      const jobId = await createDeepCompressionJob(selected.map((job) => job.file), { targetSizeKb: targetSizeKB });
      const completed = await waitForImageToolsJobCompletion(jobId, {
        signal: controller.signal,
        onUpdate: (remote) => {
          if (controller.signal.aborted) return;
          const progress = Number.isFinite(remote.progress) ? Math.min(100, Math.max(0, remote.progress)) : 0;
          commitJobs(jobsRef.current.map((job) => ids.has(job.id) ? { ...job, progress } : job));
        },
      });
      const results = resolveDeepCompressionResults(completed);
      const mapped = await Promise.all(selected.map(async (job, index): Promise<FileJob> => {
        const result = results.find((entry) => entry.index === index);
        if (!result || result.status !== "completed" || !result.downloadUrl) return {
          ...job, status: "failed", progress: 100, blob: undefined, error: result?.error ?? failureLabel,
        };
        try {
          const blob = await downloadImageToolsArtifact(result.downloadUrl);
          return { ...job, status: "done", progress: 100, blob, error: undefined };
        } catch (failure) {
          return { ...job, status: "failed", progress: 100, blob: undefined, error: failure instanceof Error ? failure.message : failureLabel };
        }
      }));
      if (controller.signal.aborted) return;
      const byId = new Map(mapped.map((job) => [job.id, job]));
      commitJobs(jobsRef.current.map((job) => byId.get(job.id) ?? job));
    } catch (failure) {
      if (controller.signal.aborted) return;
      const message = failure instanceof Error ? failure.message : failureLabel;
      setError(message);
      commitJobs(jobsRef.current.map((job) => ids.has(job.id) ? { ...job, status: "failed", progress: 100, error: message } : job));
    } finally {
      if (activeRef.current === controller) {
        activeRef.current = null;
        setOperation(null);
      }
    }
  }

  const filename = (file: File) => {
    const ext = file.name.match(/\.[^./]+$/)?.[0] ?? ".jpg";
    return `${file.name.replace(/\.[^./]+$/, "")}_${targetSizeKB}kb${ext}`;
  };
  const exportName = (job: FileJob) => exportNames.filename(filename(job.file), job.blob?.type ?? "");
  const done = jobs.filter((job): job is FileJob & { blob: Blob } => job.status === "done" && Boolean(job.blob));
  const failed = jobs.filter((job) => job.status === "failed");
  const pending = jobs.filter((job) => job.status === "pending");
  const selectedDone = done.filter(entry => manager.selectedIds.has(entry.id));
  const selectedPending = pending.filter(entry => manager.selectedIds.has(entry.id));
  const selectedFailed = failed.filter(entry => manager.selectedIds.has(entry.id));
  const met = done.filter((job) => job.blob.size <= targetSizeBytes);
  const over = done.length - met.length;
  const alreadyUnder = jobs.filter((job) => job.file.size <= targetSizeBytes).length;
  const aggressive = jobs.filter((job) => job.file.size / targetSizeBytes >= 10).length;
  const extreme = jobs.filter((job) => job.file.size / targetSizeBytes >= 20).length;
  const retryLabel = pickText(locale, { en: "Retry", vi: "Thử lại", de: "Erneut versuchen" });
  const progressLabel = pickText(locale, { en: "Batch Progress", vi: "Tiến trình hàng loạt", de: "Fortschritt des Stapels" });

  async function downloadResults(selected = done) {
    if (busy || zipBusy || !selected.length) return;
    if (selected.length === 1) {
      downloadBlob(selected[0].blob, exportName(selected[0]));
      return;
    }
    setZipBusy(true);
    try {
      await downloadZip(selected.map((job) => ({ blob: job.blob, filename: exportName(job) })), exportNames.archiveFilename);
    } catch {
      setError(pickText(locale, { en: "Could not create ZIP. Try individual downloads.", vi: "Không thể tạo ZIP. Hãy tải từng ảnh.", de: "ZIP konnte nicht erstellt werden. Lade einzelne Bilder herunter." }));
    } finally {
      setZipBusy(false);
    }
  }

  return (
    <div data-tool-active-image={jobs.length ? "true" : undefined}>
      <ToolWorkspace settings={<Card className="space-y-4">
        <h2 className="text-base font-semibold">{pickText(locale, { en: "Target size", vi: "Dung lượng mục tiêu", de: "Zielgröße" })}</h2>
        <p className="text-3xl font-semibold tabular-nums text-primary">{targetLabel}</p>
        <p className="text-sm text-body">{pickText(locale, {
          en: "Per file. Target compression is best effort; exact size is not guaranteed.",
          vi: "Cho mỗi tệp. Nén theo khả năng, không đảm bảo chính xác dung lượng mục tiêu.",
          de: "Pro Datei. Die Zielgröße wird angestrebt, aber nicht garantiert.",
        })}</p>
        {alreadyUnder > 0 && <p className="text-sm text-info">{pickText(locale, {
          en: `${alreadyUnder} original file(s) already at or below target.`, vi: `${alreadyUnder} tệp gốc đã bằng hoặc dưới mục tiêu.`, de: `${alreadyUnder} Originaldatei(en) bereits bei oder unter dem Ziel.`,
        })}</p>}
        {aggressive > 0 && <p className="text-sm text-warning">{pickText(locale, {
          en: `${extreme || aggressive} file(s) need ${extreme ? "very " : ""}aggressive reduction. Quality may drop noticeably.`,
          vi: `${extreme || aggressive} tệp cần giảm dung lượng ${extreme ? "rất " : ""}mạnh. Chất lượng có thể giảm rõ rệt.`,
          de: `${extreme || aggressive} Datei(en) müssen ${extreme ? "sehr " : ""}stark verkleinert werden. Die Qualität kann merklich sinken.`,
        })}</p>}
      </Card>}>
        {jobs.length > 0 && (
          <ResultActions note={<>
            {over > 0 && (
              <p id={overTargetNoteId} role="status" className="text-sm text-warning">
                {pickText(locale, {
                  en: `${over} file(s) stayed above ${targetLabel}. Download includes these files.`,
                  vi: `${over} tệp vẫn vượt ${targetLabel}. Kết quả tải xuống bao gồm cả các tệp vượt mốc.`,
                  de: `${over} Datei(en) liegen über ${targetLabel}. Sie sind im Download enthalten.`,
                })}
              </p>
            )}
            {busy || zipBusy ? (
              <p role="status" className="text-sm text-body">{operation === "retry"
                ? pickText(locale, { en: "Retrying failed images…", vi: "Đang thử lại ảnh lỗi…", de: "Fehlgeschlagene Bilder werden erneut verarbeitet…" })
                : zipBusy ? pickText(locale, { en: "Preparing ZIP…", vi: "Đang tạo ZIP…", de: "ZIP wird erstellt…" })
                  : pickText(locale, { en: "Compressing images…", vi: "Đang nén ảnh…", de: "Bilder werden komprimiert…" })}
              </p>
            ) : failed.length > 0 && (
              <p role="status" className="text-sm text-warning">
                {pickText(locale, {
                  en: failed.length + " of " + jobs.length + " images failed. Retry processes only those images.",
                  vi: failed.length + "/" + jobs.length + " ảnh nén thất bại. Thử lại chỉ xử lý các ảnh lỗi.",
                  de: failed.length + " von " + jobs.length + " Bildern sind fehlgeschlagen. Nur diese werden erneut verarbeitet.",
                })}
              </p>
            )}
          </>}>
            {done.length > 0 && <Button disabled={busy || zipBusy} loading={zipBusy} aria-describedby={over > 0 ? overTargetNoteId : undefined} onClick={() => void downloadResults()}><Download aria-hidden="true" className="size-4" />{done.length > 1 ? pickText(locale, { en: "Download All (ZIP)", vi: "Tải tất cả (ZIP)", de: "Alle herunterladen (ZIP)" }) : pickText(locale, { en: "Download Image", vi: "Tải ảnh xuống", de: "Bild herunterladen" })}</Button>}
            {pending.length > 0 && <Button variant={done.length ? "secondary" : undefined} disabled={busy || zipBusy} onClick={() => void run(pending)}>{pickText(locale, { en: `Compress to ${targetLabel}`, vi: `Nén về ${targetLabel}`, de: `Auf ${targetLabel} komprimieren` })}</Button>}
            {failed.length > 0 && <Button variant={done.length || pending.length ? "secondary" : undefined} disabled={busy || zipBusy} onClick={() => void run(failed)}>{retryLabel} ({failed.length})</Button>}
            <Button variant="secondary" disabled={busy || zipBusy} onClick={clear}>{pickText(locale, { en: "Clear list", vi: "Xóa danh sách", de: "Liste leeren" })}</Button>
          </ResultActions>
        )}
        <Uploader processingLocation="server" onFileSelect={(file) => selectFiles([file])} onFilesSelect={selectFiles} accept={ACCEPT} maxFiles={10} showSelectedPreview={false} isProcessing={busy || zipBusy}
          compactButtonLabel={jobs.length > 0 ? pickText(locale, { en: "Replace image batch", vi: "Thay lô ảnh", de: "Bilderstapel ersetzen" }) : undefined} />
        {jobs.length > 0 && <p className="text-xs text-muted-foreground">{pickText(locale, { en: "Selecting new images replaces this batch.", vi: "Chọn ảnh mới sẽ thay thế danh sách hiện tại.", de: "Eine neue Auswahl ersetzt diesen Stapel." })}</p>}
        {error && <ToolFeedback tone="error">{error}</ToolFeedback>}
        {jobs.length > 0 && <>
          <Card className="space-y-3">
            <h2 className="text-base font-semibold">{progressLabel}</h2>
            <p role="status" className="text-sm text-body">{pickText(locale, { en: `${done.length} of ${jobs.length} completed · ${failed.length} failed`, vi: `${done.length}/${jobs.length} hoàn tất · ${failed.length} thất bại`, de: `${done.length} von ${jobs.length} fertig · ${failed.length} fehlgeschlagen` })}</p>
            <ProgressBar
              value={jobs.reduce((sum, job) => sum + (job.status === "done" || job.status === "failed" ? 100 : job.progress), 0) / jobs.length}
              label={progressLabel}
              tone={failed.length > 0 ? (done.length > 0 ? "warning" : "error") : "primary"}
            />
          </Card>
          {done.length > 0 && <ResultSummary metrics={[
            { label: pickText(locale, { en: "Original", vi: "Gốc", de: "Original" }), value: formatBytes(done.reduce((sum, job) => sum + job.file.size, 0)) },
            { label: pickText(locale, { en: "Output", vi: "Đầu ra", de: "Ausgabe" }), value: formatBytes(done.reduce((sum, job) => sum + job.blob.size, 0)) },
            { label: pickText(locale, { en: "Target reached", vi: "Đạt mục tiêu", de: "Ziel erreicht" }), value: `${met.length}/${done.length}`, positive: met.length > 0 && over === 0 },
          ]} />}
          {done.length > 0 && <BatchExportSettings names={exportNames} count={done.length} disabled={busy || zipBusy} />}
          <BatchManagerPanel manager={manager} total={jobs.length} disabled={busy || zipBusy} actions={[
            { label: pickText(locale, { en: "Download selected", vi: "Tải ảnh đã chọn", de: "Ausgewählte herunterladen" }), count: selectedDone.length, run: () => void downloadResults(selectedDone) },
            { label: pickText(locale, { en: "Process selected", vi: "Xử lý ảnh đã chọn", de: "Ausgewählte verarbeiten" }), count: selectedPending.length, run: () => void run(selectedPending) },
            { label: pickText(locale, { en: "Retry selected", vi: "Thử lại ảnh đã chọn", de: "Ausgewählte erneut versuchen" }), count: selectedFailed.length, run: () => void run(selectedFailed) },
            { label: pickText(locale, { en: "Remove selected", vi: "Xóa ảnh đã chọn", de: "Ausgewählte entfernen" }), count: manager.selected.length, run: () => { manager.selected.forEach(entry => remove(entry.id)); manager.clearSelection(); } },
          ]} />
          <BatchInspector entry={manager.inspected} onClose={manager.closeInspector} />
          <section aria-label={pickText(locale, { en: "Your images", vi: "Ảnh của bạn", de: "Deine Bilder" })} className="rounded-ui-lg border border-border bg-surface">
            <VirtualBatchList entries={manager.visible} renderRow={job => <BatchFileRow key={job.id} name={job.file.name} selection={<BatchRowControls entry={job} manager={manager} disabled={busy || zipBusy} />} preview={<BatchThumbnail url={job.previewUrl} />}
              details={<>{formatBytes(job.file.size)}{job.blob && <> → {formatBytes(job.blob.size)}<ExportNameDetails name={exportName(job)} mime={job.blob.type} /><span className={`block ${job.blob.size <= targetSizeBytes ? "text-success" : "text-warning"}`}>{job.blob.size <= targetSizeBytes
                ? pickText(locale, { en: "Target reached.", vi: "Đã đạt mục tiêu.", de: "Ziel erreicht." })
                : pickText(locale, { en: `Best effort: above ${targetLabel}.`, vi: `Kết quả tối ưu: trên ${targetLabel}.`, de: `Bestmögliches Ergebnis: über ${targetLabel}.` })}</span></>}</>}
              status={<FileStatus status={job.status} label={batchStatusLabel(locale, job.status)} />}
              error={job.error} progress={job.status === "processing" ? <ProgressBar value={job.progress} label={job.file.name} /> : undefined}
              actions={<>
                {job.blob && <IconButton aria-label={pickText(locale, { en: `Download ${job.file.name}`, vi: `Tải ${job.file.name}`, de: `${job.file.name} herunterladen` })} onClick={() => job.blob && downloadBlob(job.blob, exportName(job))}><Download aria-hidden="true" className="size-4" /></IconButton>}
                {job.status === "failed" && <Button variant="secondary" size="compact" disabled={busy || zipBusy} onClick={() => void run([job])}>{retryLabel}</Button>}
                <IconButton disabled={busy || zipBusy} aria-label={pickText(locale, { en: `Remove ${job.file.name}`, vi: `Xóa ${job.file.name}`, de: `${job.file.name} entfernen` })} onClick={() => remove(job.id)}><X aria-hidden="true" className="size-4" /></IconButton>
              </>} />} />
          </section>
          {over > 0 && <Card className="space-y-3">
            <p className="text-sm text-warning">{pickText(locale, { en: `Try resizing, cropping or changing format to reduce file size further.`, vi: `Hãy thử đổi kích thước, cắt ảnh hoặc đổi định dạng để giảm dung lượng thêm.`, de: `Versuche eine Größenänderung, einen Zuschnitt oder einen Formatwechsel, um Dateien weiter zu verkleinern.` })}</p>
            <div className="flex flex-wrap gap-2">
              <Link href="/resize-image" className={buttonVariants({ variant: "secondary", size: "compact" })}>{pickText(locale, { en: "Resize Image", vi: "Đổi kích thước ảnh", de: "Größe ändern" })}</Link>
              <Link href="/crop-image" className={buttonVariants({ variant: "secondary", size: "compact" })}>{pickText(locale, { en: "Crop Image", vi: "Cắt ảnh", de: "Bild zuschneiden" })}</Link>
              <Link href="/convert-to-jpg" className={buttonVariants({ variant: "secondary", size: "compact" })}>{pickText(locale, { en: "Convert to JPG", vi: "Đổi sang JPG", de: "In JPG umwandeln" })}</Link>
              <Link href="/convert-to-webp" className={buttonVariants({ variant: "secondary", size: "compact" })}>{pickText(locale, { en: "Convert to WebP", vi: "Đổi sang WebP", de: "In WebP umwandeln" })}</Link>
            </div>
          </Card>}
        </>}
      </ToolWorkspace>
    </div>
  );
}
