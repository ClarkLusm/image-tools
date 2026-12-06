"use client";

import { useState } from "react";
import { useDraftHistory } from "@/app/components/shared/use-draft-history";
import { useLocale } from "next-intl";
import { Button } from "@/app/components/ui/button";
import { ImageComparisonWorkspace } from "@/app/components/shared/image-comparison-workspace";
import { useEditorSession } from "@/app/components/shared/use-editor-session";
import { ProgressBar } from "@/app/components/shared/batch-progress";
import { outputExtension } from "@/app/components/shared/editor-geometry";
import { loadImage } from "@/lib/image-utils";
import { createUpscaleJob, downloadImageToolsArtifact, resolveSingleJobDownloadUrl, waitForImageToolsJobCompletion } from "@/lib/image-tools-api";
import { pickText } from "@/lib/localized-text";

const SCALES = [2, 4, 8] as const;
type Scale = (typeof SCALES)[number];

export default function UpscaleImageClient() {
  const locale = useLocale();
  const edits = useDraftHistory<{ scale: Scale; faceEnhance: boolean }>({ scale: 4, faceEnhance: false });
  const { scale, faceEnhance } = edits.value;
  const [progress, setProgress] = useState<number | null>(null);
  const [stage, setStage] = useState<"submit" | "process" | "download">("submit");
  const editor = useEditorSession(
    pickText(locale, { en: "This image could not be opened.", vi: "Không thể mở ảnh này.", de: "Dieses Bild konnte nicht geöffnet werden." }),
    pickText(locale, { en: "Upscale failed. Try again.", vi: "Tăng độ phân giải thất bại. Hãy thử lại.", de: "Vergrößerung fehlgeschlagen. Versuche es erneut." }),
  );
  const standardLabel = pickText(locale, { en: "Standard Balance", vi: "Cân bằng tiêu chuẩn", de: "Standard (ausgewogen)" });
  const portraitLabel = pickText(locale, { en: "Portrait (Face Enhance)", vi: "Chân dung (Tăng cường khuôn mặt)", de: "Porträt (Gesichtsverbesserung)" });
  const progressLabel = pickText(locale, { en: "Upscale progress", vi: "Tiến trình tăng độ phân giải", de: "Vergrößerungsfortschritt" });
  const original = editor.source?.dimensions;
  const stageLabel = stage === "submit" ? pickText(locale, { en: "Submitting image…", vi: "Đang gửi ảnh…", de: "Bild wird gesendet…" })
    : stage === "download" ? pickText(locale, { en: "Preparing result…", vi: "Đang chuẩn bị kết quả…", de: "Ergebnis wird vorbereitet…" })
    : pickText(locale, { en: "Processing upscale job…", vi: "Đang tăng độ phân giải…", de: "Vergrößerung wird verarbeitet…" });

  return <ImageComparisonWorkspace {...editor} draftControls={edits} processingLocation="server" maxSizeMB={10}
    onSelect={file => { if (editor.select(file)) edits.reset({ scale, faceEnhance }); }} onReset={() => { editor.reset(); edits.reset({ scale: 4, faceEnhance: false }); setProgress(null); setStage("submit"); }}
    settings={<>
      <h2 className="text-base font-semibold">{pickText(locale, { en: "Upscale Settings", vi: "Thiết lập tăng độ phân giải", de: "Einstellungen für die Vergrößerung" })}</h2>
      <fieldset disabled={editor.busy} className="space-y-2">
        <legend className="text-sm font-medium">{pickText(locale, { en: "Upscale Factor", vi: "Mức phóng to", de: "Vergrößerungsfaktor" })}</legend>
        <div className="grid grid-cols-3 gap-2">
          {SCALES.map((factor) => <Button key={factor} variant={scale === factor ? "primary" : "secondary"} size="compact"
            aria-pressed={scale === factor} onClick={() => edits.update(current => ({ ...current, scale: factor }))}>{factor}x</Button>)}
        </div>
      </fieldset>
      {original && <div className="rounded-ui-md bg-primary-soft p-3">
        <p className="text-xs text-body">{pickText(locale, { en: "Estimated output dimensions", vi: "Kích thước đầu ra dự kiến", de: "Geschätzte Ausgabeabmessungen" })}</p>
        <p className="mt-1 text-sm font-semibold tabular-nums text-primary">{original.width * scale} × {original.height * scale} px</p>
      </div>}
      <fieldset disabled={editor.busy} className="space-y-2">
        <legend className="text-sm font-medium">{pickText(locale, { en: "AI Model", vi: "Mô hình AI", de: "KI-Modell" })}</legend>
        <Button variant={faceEnhance ? "secondary" : "primary"} aria-pressed={!faceEnhance} className="h-auto w-full flex-col items-start gap-1 text-left" onClick={() => edits.update(current => ({ ...current, faceEnhance: false }))}>
          {standardLabel}<span className="text-xs font-normal">{pickText(locale, { en: "Products, screenshots and general images.", vi: "Ảnh sản phẩm, ảnh chụp màn hình và ảnh thông thường.", de: "Produkte, Screenshots und allgemeine Bilder." })}</span>
        </Button>
        <Button variant={faceEnhance ? "primary" : "secondary"} aria-pressed={faceEnhance} className="h-auto w-full flex-col items-start gap-1 text-left" onClick={() => edits.update(current => ({ ...current, faceEnhance: true }))}>
          {portraitLabel}<span className="text-xs font-normal">{pickText(locale, { en: "Portraits and selfies.", vi: "Ảnh chân dung và selfie.", de: "Porträts und Selfies." })}</span>
        </Button>
      </fieldset>
      <p className="text-xs text-muted-foreground">{pickText(locale, { en: "Images are sent to the server. Reapplying settings submits a new job.", vi: "Ảnh được gửi đến máy chủ. Áp dụng lại thiết lập sẽ gửi tác vụ mới.", de: "Bilder werden an den Server gesendet. Erneutes Anwenden startet einen neuen Auftrag." })}</p>
    </>}
    progressContent={<div className="space-y-2 border-t border-border pt-3">
      <p role="status" className="text-sm text-body">{stageLabel}</p>
      {stage === "process" && progress !== null && <><p className="text-right text-xs tabular-nums">{progress}%</p><ProgressBar value={progress} label={progressLabel} /></>}
    </div>}
    actions={<Button variant={editor.result ? "secondary" : "primary"} disabled={!original} loading={editor.busy} onClick={() => void editor.run(async (file, _dimensions, signal) => {
      setStage("submit");
      setProgress(null);
      const jobId = await createUpscaleJob(file, { scale, faceEnhance });
      if (signal.aborted) return null;
      setStage("process");
      const completed = await waitForImageToolsJobCompletion(jobId, { signal, onUpdate: (job) => {
        if (!signal.aborted && Number.isFinite(job.progress)) setProgress(Math.round(Math.min(100, Math.max(0, job.progress))));
      } });
      if (signal.aborted) return null;
      const url = resolveSingleJobDownloadUrl(completed, ["enhancedUrl"]);
      if (!url) throw new Error(pickText(locale, { en: "Upscale job completed without a downloadable file.", vi: "Quá trình tăng độ phân giải đã hoàn tất nhưng không có tệp để tải xuống.", de: "Der Vergrößerungsauftrag wurde ohne herunterladbare Datei abgeschlossen." }));
      setStage("download");
      const blob = await downloadImageToolsArtifact(url);
      if (signal.aborted) return null;
      const image = await loadImage(blob);
      return { blob, dimensions: { width: image.naturalWidth, height: image.naturalHeight },
        filename: `${file.name.replace(/\.[^/.]+$/, "")}_upscaled_${scale}x.${outputExtension(blob.type)}`,
        note: `${scale}x · ${faceEnhance ? portraitLabel : standardLabel}` };
    })}>{pickText(locale, { en: `Upscale ${scale}x`, vi: `Tăng độ phân giải ${scale}x`, de: `${scale}x vergrößern` })}</Button>} />;
}
