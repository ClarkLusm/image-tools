"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale } from "next-intl";
import { Uploader } from "@/app/components/shared/uploader";
import { downloadBlob, formatBytes } from "@/lib/image-utils";
import {
  createDeepCompressionJob,
  downloadImageToolsArtifact,
  resolveDeepCompressionResults,
  resolveImageToolsAssetUrl,
  waitForImageToolsJobCompletion,
} from "@/lib/image-tools-api";
import { downloadZip } from "@/lib/zip-utils";
import { Button, IconButton } from "@/app/components/ui/button";
import { Card } from "@/app/components/ui/card";
import { ToolWorkspace } from "@/app/components/shared/tool-workspace";
import { ToolActionBar } from "@/app/components/shared/tool-action-bar";
import { ToolFeedback } from "@/app/components/shared/tool-feedback";
import { ProgressBar } from "@/app/components/shared/batch-progress";
import { BatchFileRow, FileStatus } from "@/app/components/shared/batch-file-row";
import { BatchInspector, BatchManagerPanel, BatchRowControls, useBatchManager } from "@/app/components/shared/batch-manager";
import { VirtualBatchList } from "@/app/components/shared/virtual-batch-list";
import { BatchExportSettings, ExportNameDetails, useBatchExportNames } from "@/app/components/shared/export-settings";
import { ResultSummary } from "@/app/components/shared/result-summary";
import { Download, X } from "lucide-react";
import { pickText } from "@/lib/localized-text";
import {
  canDecodeImageFile,
  COMPRESS_ACCEPT,
  COMPRESS_API_BATCH_UPLOAD_LIMIT,
  COMPRESS_MAX_FILE_SIZE_BYTES,
  COMPRESS_MAX_TOTAL_SIZE_BYTES,
  COMPRESSION_PROFILES,
  computeAggregateStats,
  computeOverallProgress,
  createJobId,
  createPendingJob,
  isSupportedCompressFile,
  NO_IMAGE_PREVIEW_URL,
  type CompressionProfile,
  type FileJob,
} from "./compress-image-utils";
import { CompressionSettingsPanel } from "./compression-settings-panel";

// The homepage uses the same automatic upload, validation, processing and
// downloads. Compact mode has no controls that can change the default quality.
export default function CompressImageClient({ compact = false }: { compact?: boolean }) {
  const locale = useLocale();
  const exportNames = useBatchExportNames("compressed-images.zip");
  const [jobs, setJobs] = useState<FileJob[]>([]);
  const manager = useBatchManager(jobs);
  const [isPending, setIsPending] = useState(false);
  const [zipBusy, setZipBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [compressionProfile, setCompressionProfile] =
    useState<CompressionProfile | "custom">("balanced");
  const [qualitySetting, setQuality] = useState<number>(COMPRESSION_PROFILES[0].quality);
  const quality = compact ? COMPRESSION_PROFILES[0].quality : qualitySetting;
  const activeRequestRef = useRef<AbortController | null>(null);
  const jobsRef = useRef<FileJob[]>([]);
  // Own URLs as soon as they are allocated, including asynchronous validation
  // and previews not yet committed to React state.
  const ownedUrlsRef = useRef(new Set<string>());
  const createPreviewUrl = (file: File) => {
    const url = URL.createObjectURL(file);
    ownedUrlsRef.current.add(url);
    return url;
  };
  const releasePreviewUrl = (url: string) => {
    if (ownedUrlsRef.current.delete(url)) URL.revokeObjectURL(url);
  };

  useEffect(() => {
    jobsRef.current = jobs;
  }, [jobs]);

  const revokePreviewUrls = (items: FileJob[]) => {
    items.forEach((item) => {
      if (item.previewSource === "local") {
        releasePreviewUrl(item.previewUrl);
      }
    });
  };

  const validateFileForCompression = async (file: File) => {
    if (!isSupportedCompressFile(file)) {
      return {
        isValid: false,
        error: pickText(locale, {
          en: "Unsupported format. Please use JPG, JPEG, PNG, WebP, or AVIF.",
          vi: "Định dạng không được hỗ trợ. Vui lòng dùng JPG, JPEG, PNG, WebP hoặc AVIF.",
          de: "Nicht unterstütztes Format. Bitte verwende JPG, JPEG, PNG, WebP oder AVIF.",
        }),
        previewUrl: createPreviewUrl(file),
        previewSource: "local" as const,
      };
    }

    if (file.size > COMPRESS_MAX_FILE_SIZE_BYTES) {
      return {
        isValid: false,
        error: pickText(locale, {
          en: "Each file must be 10MB or smaller.",
          vi: "Mỗi tệp phải nhỏ hơn hoặc bằng 10MB.",
          de: "Jede Datei darf höchstens 10 MB groß sein.",
        }),
        previewUrl: createPreviewUrl(file),
        previewSource: "local" as const,
      };
    }

    const previewUrl = createPreviewUrl(file);
    const canDecode = await canDecodeImageFile(file, previewUrl);

    if (canDecode) {
      return {
        isValid: true,
        previewUrl,
        previewSource: "local" as const,
      };
    }

    releasePreviewUrl(previewUrl);

    return {
      isValid: false,
      error: pickText(locale, {
        en: "The file is corrupted or unreadable",
        vi: "Tệp bị hỏng hoặc không thể đọc được.",
        de: "Die Datei ist beschädigt oder nicht lesbar",
      }),
      previewUrl: NO_IMAGE_PREVIEW_URL,
      previewSource: "fallback" as const,
    };
  };

  useEffect(() => {
    const ownedUrls = ownedUrlsRef.current;
    return () => {
      activeRequestRef.current?.abort();
      activeRequestRef.current = null;
      ownedUrls.forEach((url) => URL.revokeObjectURL(url));
      ownedUrls.clear();
      jobsRef.current = [];
    };
  }, []);

  const handleProcess = async (
    filesToCompress: File[],
    options?: { append?: boolean; leadingJobs?: FileJob[]; replaceIds?: string[]; quality?: number },
  ) => {
    const leadingJobs = options?.leadingJobs ?? [];
    const requestedQuality = options?.quality ?? quality;

    if (filesToCompress.length === 0) {
      if (leadingJobs.length > 0) {
        if (options?.append) {
          setJobs((prev) => [...prev, ...leadingJobs]);
        } else {
          revokePreviewUrls(jobsRef.current);
          setJobs(leadingJobs);
        }
      }
      setIsPending(false);
      return;
    }

    setError(null);
    setIsPending(true);
    activeRequestRef.current?.abort();
    const abortController = new AbortController();
    activeRequestRef.current = abortController;

    const initialJobs: FileJob[] = filesToCompress.map((file) =>
      ({ ...createPendingJob(file, createPreviewUrl(file), "local"), appliedQuality: requestedQuality, retryable: true }),
    );
    const initialJobIdSet = new Set(initialJobs.map((job) => job.id));

    if (options?.replaceIds) {
      const replacements = new Map(options.replaceIds.map((id, index) => [id, initialJobs[index]]));
      revokePreviewUrls(jobsRef.current.filter((job) => replacements.has(job.id)));
      setJobs((prev) => prev.map((job) => replacements.get(job.id) ?? job));
    } else if (options?.append) {
      setJobs((prev) => [...prev, ...leadingJobs, ...initialJobs]);
    } else {
      revokePreviewUrls(jobsRef.current);
      setJobs([...leadingJobs, ...initialJobs]);
    }

    try {
      for (
        let chunkStart = 0;
        chunkStart < initialJobs.length;
        chunkStart += COMPRESS_API_BATCH_UPLOAD_LIMIT
      ) {
        const chunkJobs = initialJobs.slice(
          chunkStart,
          chunkStart + COMPRESS_API_BATCH_UPLOAD_LIMIT,
        );
        const chunkJobIdSet = new Set(chunkJobs.map((job) => job.id));
        const chunkFiles = chunkJobs.map((job) => job.file);
        const jobIdByResultIndex = new Map(
          chunkJobs.map((job, index) => [index, job.id]),
        );

        setJobs((prev) =>
          prev.map((job) =>
            chunkJobIdSet.has(job.id) ? { ...job, status: "processing" } : job,
          ),
        );

        const remoteJobId = await createDeepCompressionJob(chunkFiles, {
          quality: requestedQuality,
        });
        if (abortController.signal.aborted) return;
        const completedJob = await waitForImageToolsJobCompletion(remoteJobId, {
          signal: abortController.signal,
          onUpdate: (job) => {
            if (abortController.signal.aborted) return;
            setJobs((prev) =>
              prev.map((item) =>
                chunkJobIdSet.has(item.id)
                  ? {
                      ...item,
                      progress:
                        Number.isFinite(job.progress) ? Math.max(0, Math.min(100, job.progress)) : 0,
                    }
                  : item,
              ),
            );
          },
        });
        const compressionResults = resolveDeepCompressionResults(completedJob);

        if (compressionResults.length === 0) {
          throw new Error(
            pickText(locale, {
              en: "Compression job completed without per-file results.",
              vi: "Tiến trình nén đã hoàn tất nhưng không trả về kết quả cho từng tệp.",
              de: "Der Komprimierungsauftrag wurde ohne Ergebnisse pro Datei abgeschlossen.",
            }),
          );
        }

        const resolvedResults = await Promise.all(
          compressionResults.map(async (result) => {
            const localJobId = jobIdByResultIndex.get(result.index);

            if (!localJobId || abortController.signal.aborted) {
              return result;
            }

            if (result.status !== "completed" || !result.downloadUrl) {
              return result;
            }

            try {
              const blob = await downloadImageToolsArtifact(result.downloadUrl);
              return { ...result, blob };
            } catch (downloadError) {
              return {
                ...result,
                status: "failed" as const,
                error:
                  downloadError instanceof Error
                    ? downloadError.message
                    : pickText(locale, {
                        en: "Failed to download compressed image.",
                        vi: "Không thể tải tệp ảnh đã nén.",
                        de: "Das komprimierte Bild konnte nicht heruntergeladen werden.",
                      }),
              };
            }
          }),
        );
        const resultsByJobId = new Map(
          resolvedResults.flatMap((result) => {
            const localJobId = jobIdByResultIndex.get(result.index);
            return localJobId ? [[localJobId, result] as const] : [];
          }),
        );

        if (abortController.signal.aborted) return;
        setJobs((prev) =>
          prev.map((job) => {
            if (!chunkJobIdSet.has(job.id)) return job;

            const result = resultsByJobId.get(job.id);
            if (!result) {
              return {
                ...job,
                status: "failed",
                progress: 100,
                error: pickText(locale, {
                  en: "Compression result missing for this file.",
                  vi: "Thiếu kết quả nén cho tệp này.",
                  de: "Für diese Datei fehlt das Komprimierungsergebnis.",
                }),
              };
            }

            if (result.status === "completed" && "blob" in result && result.blob) {
              return {
                ...job,
                status: "done",
                blob: result.blob,
                downloadUrl: result.downloadUrl,
                progress: 100,
                error: undefined,
              };
            }

            return {
              ...job,
              status: "failed",
              progress: 100,
              error:
                result.error ??
                pickText(locale, {
                  en: "Compression failed for this file.",
                  vi: "Nén thất bại cho tệp này.",
                  de: "Die Komprimierung dieser Datei ist fehlgeschlagen.",
                }),
            };
          }),
        );
      }
    } catch (err) {
      if (abortController.signal.aborted || (err instanceof DOMException && err.name === "AbortError")) {
        revokePreviewUrls(initialJobs);
        return;
      }

      const failure = err instanceof Error ? err.message : pickText(locale, {
        en: "Upload failed.", vi: "Tải tệp lên thất bại.", de: "Upload fehlgeschlagen.",
      });
      setError(failure);
      setJobs((prev) =>
        prev.map((job) =>
          initialJobIdSet.has(job.id) && job.status !== "done" && !job.blob
            ? { ...job, status: "failed", error: failure }
            : job,
        ),
      );
    } finally {
      if (activeRequestRef.current === abortController) {
        activeRequestRef.current = null;
        setIsPending(false);
      }
    }
  };

  const startCompressionForFiles = async (files: File[], append = false) => {
    if (activeRequestRef.current) return;
    setError(null);
    setIsPending(true);

    const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
    if (totalBytes > COMPRESS_MAX_TOTAL_SIZE_BYTES) {
      setError(
        pickText(locale, {
          en: "Each upload can include any number of files, but the total must stay within 50MB.",
          vi: "Mỗi lần tải lên không giới hạn số lượng tệp, nhưng tổng dung lượng phải trong 50MB.",
          de: "Pro Upload sind beliebig viele Dateien möglich, insgesamt aber höchstens 50 MB.",
        }),
      );
      setIsPending(false);
      return;
    }

    // Validation is part of the active operation, even before any API request.
    const validation = new AbortController();
    activeRequestRef.current = validation;
    const validatedFiles = await Promise.all(
      files.map((file) => validateFileForCompression(file)),
    );
    if (validation.signal.aborted || activeRequestRef.current !== validation) return;

    const validFiles: File[] = [];
    const invalidJobs: FileJob[] = [];

    validatedFiles.forEach((validatedFile, index) => {
      const file = files[index];
      if (!file) return;

      if (validatedFile.isValid) {
        if (validatedFile.previewSource === "local") {
          releasePreviewUrl(validatedFile.previewUrl);
        }
        validFiles.push(file);
        return;
      }

      invalidJobs.push({
        id: createJobId(),
        file,
        status: "failed",
        progress: 0,
        error: validatedFile.error,
        previewUrl: validatedFile.previewUrl,
        previewSource: validatedFile.previewSource,
      });
    });

    if (validFiles.length === 0) {
      if (invalidJobs.length > 0) {
        if (append) {
          setJobs((prev) => [...prev, ...invalidJobs]);
        } else {
          revokePreviewUrls(jobsRef.current);
          setJobs(invalidJobs);
        }
      }
      activeRequestRef.current = null;
      setIsPending(false);
      return;
    }

    // Transfer ownership from validation to the existing processing controller.
    activeRequestRef.current = null;
    await handleProcess(validFiles, { append, leadingJobs: invalidJobs });
  };

  const buildFilename = (job: FileJob) => {
    const ext = job.file.name.match(/\.[^./]+$/)?.[0] ?? ".jpg";
    const base = job.file.name.replace(/\.[^./]+$/, "");
    return exportNames.filename(`${base}_compressed${ext}`, job.blob?.type ?? "");
  };

  const handleDownload = (job: FileJob) => {
    if (job.blob) {
      downloadBlob(job.blob, buildFilename(job));
      return;
    }

    if (job.downloadUrl) {
      const link = document.createElement("a");
      link.href = resolveImageToolsAssetUrl(job.downloadUrl);
      link.rel = "noopener";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  const handleRemoveJob = (jobId: string) => {
    if (isPending || zipBusy) return;
    const jobToRemove = jobsRef.current.find((job) => job.id === jobId);
    if (!jobToRemove) return;

    if (jobToRemove.previewSource === "local") {
      releasePreviewUrl(jobToRemove.previewUrl);
    }

    setJobs((prev) => prev.filter((job) => job.id !== jobId));
    manager.forget(jobId);
  };

  const downloadGroup = async (selected: FileJob[]) => {
    if (isPending || zipBusy || !selected.length) return;
    if (selected.length === 1) {
      handleDownload(selected[0]);
      return;
    }
    setZipBusy(true);
    try {
      const items = selected
        .filter((job) => job.blob)
        .map((job) => ({
          blob: job.blob as Blob,
          filename: buildFilename(job),
        }));
      if (items.length > 1) {
        await downloadZip(items, exportNames.archiveFilename);
      }
    } catch {
      setError(pickText(locale, {
        en: "Could not create ZIP. Try individual downloads.",
        vi: "Không thể tạo ZIP. Hãy tải từng ảnh.",
        de: "ZIP konnte nicht erstellt werden. Lade einzelne Bilder herunter.",
      }));
    } finally {
      setZipBusy(false);
    }
  };

  const aggregateStats = useMemo(() => computeAggregateStats(jobs), [jobs]);
  const completedJobs = jobs.filter((job) => job.blob);
  const isBatchComplete = jobs.length > 0 && !isPending;
  const completedCount = completedJobs.length;
  const overallProgress = computeOverallProgress(jobs);
  const totalSavingsLabel = `${aggregateStats.savingsPercent.toFixed(
    aggregateStats.savingsPercent >= 10 ? 0 : 1,
  )}%`;

  const handleUploaderSelection = (files: File[]) => {
    if (files.length === 0 || isPending || zipBusy) return;
    if (!jobsRef.current.length) { manager.reset(); exportNames.reset(); }
    void startCompressionForFiles(files, jobsRef.current.length > 0);
  };

  const failedCount = jobs.filter((job) => job.status === "failed").length;
  const retryableJobs = jobs.filter((job) => job.status === "failed" && job.retryable);
  const changedJobs = jobs.filter((job) => job.status === "done" && job.appliedQuality !== quality);

  const retryJobs = (items: FileJob[]) => {
    if (isPending || zipBusy || activeRequestRef.current || !items.length) return;
    if (items.reduce((sum, job) => sum + job.file.size, 0) > COMPRESS_MAX_TOTAL_SIZE_BYTES) {
      setError(pickText(locale, {
        en: "This selection exceeds 50 MB. Retry or recompress a single file instead.",
        vi: "Lựa chọn vượt 50 MB. Hãy thử lại hoặc nén lại từng tệp.",
        de: "Die Auswahl überschreitet 50 MB. Versuche es mit einer einzelnen Datei.",
      }));
      return;
    }
    void handleProcess(items.map((job) => job.file), { replaceIds: items.map((job) => job.id), quality });
  };

  const selectedDone = completedJobs.filter((entry) => manager.selectedIds.has(entry.id));
  const selectedRetry = retryableJobs.filter((entry) => manager.selectedIds.has(entry.id));
  const selectedChanged = changedJobs.filter((entry) => manager.selectedIds.has(entry.id));
  const progressLabel = pickText(locale, { en: "Batch Progress", vi: "Tiến trình hàng loạt", de: "Fortschritt des Stapels" });
  const retryLabel = pickText(locale, { en: "Retry", vi: "Thử lại", de: "Erneut versuchen" });
  const recompressLabel = pickText(locale, { en: "Recompress", vi: "Nén lại", de: "Erneut komprimieren" });

  const settings = compact ? undefined : (
    <CompressionSettingsPanel
      locale={locale}
      isPending={isPending}
      compressionProfile={compressionProfile}
      quality={quality}
      changedCount={changedJobs.length}
      retryableCount={retryableJobs.length}
      retryLabel={retryLabel}
      recompressLabel={recompressLabel}
      onSelectProfile={(profile, nextQuality) => {
        setCompressionProfile(profile);
        setQuality(nextQuality);
      }}
      onQualityChange={(next) => {
        setQuality(next);
        setCompressionProfile(COMPRESSION_PROFILES.find((profile) => profile.quality === next)?.id ?? "custom");
      }}
      onRecompressAll={() => retryJobs(changedJobs)}
      onRetryAll={() => retryJobs(retryableJobs)}
    />
  );

  const compactActive = compact && jobs.length > 0;
  const compactStatus = isPending
    ? pickText(locale, { en: `Compressing: ${completedCount}/${jobs.length} ready`, vi: `Đang nén: ${completedCount}/${jobs.length} ảnh đã xong`, de: `Komprimierung: ${completedCount}/${jobs.length} fertig` })
    : pickText(locale, { en: `${completedCount}/${jobs.length} compressed`, vi: `${completedCount}/${jobs.length} ảnh đã nén`, de: `${completedCount}/${jobs.length} komprimiert` });
  const compactFailureStatus = failedCount > 0
    ? pickText(locale, { en: ` · ${failedCount} failed`, vi: ` · ${failedCount} lỗi`, de: ` · ${failedCount} fehlgeschlagen` })
    : "";
  const compactDownloadLabel = completedCount > 1
    ? pickText(locale, { en: `Download ZIP (${completedCount} images)`, vi: `Tải ZIP (${completedCount} ảnh)`, de: `ZIP herunterladen (${completedCount} Bilder)` })
    : pickText(locale, { en: "Download Image", vi: "Tải ảnh xuống", de: "Bild herunterladen" });

  return (
    <ToolWorkspace className="space-y-4" settings={settings}
      actions={!compact && completedCount > 0 ? (
        <ToolActionBar>
          <Button className="w-full sm:w-auto" disabled={!isBatchComplete || zipBusy} loading={zipBusy} onClick={() => void downloadGroup(completedJobs)}>
            <Download aria-hidden="true" className="size-5" />
            {completedCount > 1 ? pickText(locale, { en: "Download All (ZIP)", vi: "Tải tất cả (ZIP)", de: "Alle herunterladen (ZIP)" }) : pickText(locale, { en: "Download Image", vi: "Tải ảnh xuống", de: "Bild herunterladen" })}
          </Button>
        </ToolActionBar>
      ) : undefined}>
      <div data-tool-active-image={jobs.length > 0 ? "true" : undefined} className="space-y-4">
        {compactActive && (
          <Card className="space-y-3 p-3 sm:p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <p role="status" className="text-sm font-semibold text-body">{compactStatus}{compactFailureStatus}</p>
              <div className="flex flex-wrap items-center gap-2">
                {completedCount > 0 && (
                  <Button className="w-full sm:w-auto" disabled={!isBatchComplete || zipBusy} loading={zipBusy} onClick={() => void downloadGroup(completedJobs)}>
                    <Download aria-hidden="true" className="size-5" />
                    {compactDownloadLabel}
                  </Button>
                )}
                {isBatchComplete && retryableJobs.length > 0 && (
                  <Button variant="secondary" disabled={zipBusy} onClick={() => retryJobs(retryableJobs)}>
                    {pickText(locale, { en: `Retry failed (${retryableJobs.length})`, vi: `Thử lại ảnh lỗi (${retryableJobs.length})`, de: `Fehlgeschlagene erneut versuchen (${retryableJobs.length})` })}
                  </Button>
                )}
              </div>
            </div>
            {isPending && <ProgressBar value={overallProgress} label={progressLabel} />}
          </Card>
        )}
        <Uploader processingLocation="server" onFileSelect={(file) => handleUploaderSelection([file])}
          onFilesSelect={handleUploaderSelection} accept={COMPRESS_ACCEPT} isProcessing={isPending || zipBusy}
          maxFiles={0} maxSizeMB={10} maxTotal={50} showSelectedPreview={false}
          selectButtonLabel={compact ? pickText(locale, { en: "Choose images to compress", vi: "Chọn ảnh để nén nhanh", de: "Bilder zum Komprimieren auswählen" }) : undefined}
          compactButtonLabel={compactActive ? pickText(locale, { en: "Add images", vi: "Thêm ảnh", de: "Bilder hinzufügen" }) : undefined} />
        {error && <ToolFeedback tone="error">{error}</ToolFeedback>}
        {jobs.length > 0 && <>
          {!compact && <Card className="space-y-3">
            <h2 className="text-base font-semibold">{progressLabel}</h2>
            <p role="status" className="text-sm text-body">{pickText(locale, {
              en: `${completedCount} of ${jobs.length} completed · ${failedCount} failed`,
              vi: `${completedCount}/${jobs.length} hoàn tất · ${failedCount} thất bại`,
              de: `${completedCount} von ${jobs.length} fertig · ${failedCount} fehlgeschlagen`,
            })}</p>
            <ProgressBar
              value={overallProgress}
              label={progressLabel}
              tone={failedCount > 0 ? (completedCount > 0 ? "warning" : "error") : "primary"}
            />
          </Card>}
          {completedCount > 0 && <ResultSummary metrics={[
            { label: pickText(locale, { en: "Original", vi: "Gốc", de: "Original" }), value: formatBytes(aggregateStats.originalBytes) },
            { label: pickText(locale, { en: "Output", vi: "Đầu ra", de: "Ausgabe" }), value: formatBytes(aggregateStats.compressedBytes) },
            { label: aggregateStats.savedBytes >= 0 ? pickText(locale, { en: "Saved", vi: "Tiết kiệm", de: "Gespart" }) : pickText(locale, { en: "Size increase", vi: "Dung lượng tăng", de: "Größenzunahme" }), value: aggregateStats.savedBytes >= 0 ? totalSavingsLabel : `+${Math.abs(aggregateStats.savingsPercent).toFixed(1)}%`, positive: aggregateStats.savedBytes > 0 },
          ]} />}
          {!compact && completedCount > 0 && <BatchExportSettings names={exportNames} count={completedCount} disabled={isPending || zipBusy} />}
          {!compact && <BatchManagerPanel manager={manager} total={jobs.length} disabled={isPending || zipBusy} actions={[
            { label: pickText(locale, { en: "Download selected", vi: "Tải ảnh đã chọn", de: "Ausgewählte herunterladen" }), count: selectedDone.length, run: () => void downloadGroup(selectedDone) },
            { label: pickText(locale, { en: "Retry selected", vi: "Thử lại ảnh đã chọn", de: "Ausgewählte erneut versuchen" }), count: selectedRetry.length, run: () => retryJobs(selectedRetry) },
            { label: pickText(locale, { en: "Apply quality to selected", vi: "Áp dụng chất lượng cho ảnh đã chọn", de: "Qualität auf Auswahl anwenden" }), count: selectedChanged.length, run: () => retryJobs(selectedChanged) },
            { label: pickText(locale, { en: "Remove selected", vi: "Xóa ảnh đã chọn", de: "Ausgewählte entfernen" }), count: manager.selected.length, run: () => { manager.selected.forEach(entry => handleRemoveJob(entry.id)); manager.clearSelection(); } },
          ]} />}
          {!compact && <BatchInspector entry={manager.inspected} onClose={manager.closeInspector} />}
          <section aria-label={pickText(locale, { en: "Your images", vi: "Ảnh của bạn", de: "Deine Bilder" })} className="min-w-0 rounded-ui-lg border border-border bg-surface">
            <VirtualBatchList entries={compact ? jobs : manager.visible} renderRow={job => (
              <BatchFileRow key={job.id} name={job.file.name} selection={compact ? undefined : <BatchRowControls entry={job} manager={manager} disabled={isPending || zipBusy} />}
                preview={
                  // eslint-disable-next-line @next/next/no-img-element -- Local blob URL.
                  <img src={job.previewUrl} alt="" className="size-full object-cover" onError={(event) => { if (!event.currentTarget.src.endsWith(NO_IMAGE_PREVIEW_URL)) event.currentTarget.src = NO_IMAGE_PREVIEW_URL; }} />
                }
                details={<>{formatBytes(job.file.size)}{job.blob && <> → {formatBytes(job.blob.size)}<ExportNameDetails name={buildFilename(job)} mime={job.blob.type} /></>}
                  {!compact && job.appliedQuality !== undefined && <> · {pickText(locale, { en: "Quality", vi: "Chất lượng", de: "Qualität" })} {job.appliedQuality}%</>}
                </>}
                status={<FileStatus status={job.status} label={job.status === "done" ? pickText(locale, { en: "Done", vi: "Hoàn tất", de: "Fertig" }) : job.status === "failed" ? pickText(locale, { en: "Failed", vi: "Thất bại", de: "Fehlgeschlagen" }) : job.status === "processing" ? pickText(locale, { en: "Compressing", vi: "Đang nén", de: "Wird komprimiert" }) : pickText(locale, { en: "Waiting", vi: "Đang chờ", de: "Wartet" })} />}
                error={job.status === "failed" ? job.error : undefined}
                progress={job.status === "processing" ? <ProgressBar value={job.progress} label={job.file.name} /> : undefined}
                actions={<>
                  {job.blob && <IconButton aria-label={pickText(locale, { en: `Download ${job.file.name}`, vi: `Tải ${job.file.name}`, de: `${job.file.name} herunterladen` })} onClick={() => handleDownload(job)}><Download aria-hidden="true" className="size-4" /></IconButton>}
                  {!isPending && (job.status === "failed" && job.retryable || !compact && job.status === "done" && job.appliedQuality !== quality) &&
                    <Button variant="secondary" size="compact" onClick={() => retryJobs([job])}>{job.status === "failed" ? retryLabel : recompressLabel}</Button>}
                  <IconButton disabled={isPending || zipBusy} aria-label={pickText(locale, { en: `Remove ${job.file.name}`, vi: `Xóa ${job.file.name}`, de: `${job.file.name} entfernen` })} onClick={() => handleRemoveJob(job.id)}><X aria-hidden="true" className="size-4" /></IconButton>
                </>} />
            )} />
          </section>
        </>}
      </div>
    </ToolWorkspace>
  );
}
