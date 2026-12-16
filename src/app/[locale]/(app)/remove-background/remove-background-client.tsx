"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { useLocale } from "next-intl";
import { Download, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { Card } from "@/app/components/ui/card";
import { Slider } from "@/app/components/ui/slider";
import { Uploader } from "@/app/components/shared/uploader";
import { ToolFeedback } from "@/app/components/shared/tool-feedback";
import { ComparisonCanvas } from "@/app/components/shared/comparison-canvas";
import { EditorHistoryPanel } from "@/app/components/shared/editor-history-panel";
import { DraftHistoryControls } from "@/app/components/shared/draft-history-controls";
import { SingleExportSettings, useSingleExportName } from "@/app/components/shared/export-settings";
import { ExportFormatSettings } from "@/app/components/shared/export-format-settings";
import { useDraftHistory } from "@/app/components/shared/use-draft-history";
import { useEditorSession } from "@/app/components/shared/use-editor-session";
import { useImageWorker } from "@/hooks/use-image-worker";
import { downloadBlob, formatBytes, loadImage } from "@/lib/image-utils";
import { pickText } from "@/lib/localized-text";
import { DEFAULT_BACKGROUND, REFINE_DELAY_MS, backgroundRequestKey, shouldAutoProcess, backgroundDownloadFormat } from "./background-preview-state";

const ACCEPT = { "image/jpeg": [".jpg", ".jpeg"], "image/png": [".png"], "image/webp": [".webp"] };
const summaryClass = "cursor-pointer rounded-ui-md py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-primary";

export default function RemoveBackgroundClient() {
  const locale = useLocale();
  const tr = (en: string, vi: string, de: string) => pickText(locale, { en, vi, de });
  const edits = useDraftHistory(DEFAULT_BACKGROUND);
  const { threshold, softness } = edits.value;
  const [adjusting, setAdjusting] = useState(false);
  const [lastAttempt, setLastAttempt] = useState<string | null>(null);
  const { processImage } = useImageWorker();
  const editor = useEditorSession(
    tr("This image could not be opened.", "Không thể mở ảnh này.", "Dieses Bild konnte nicht geöffnet werden."),
    tr("Background removal failed. Try again.", "Xóa nền thất bại. Hãy thử lại.", "Hintergrundentfernung fehlgeschlagen. Versuche es erneut."),
  );
  const { source, result, busy, error } = editor;
  const ready = Boolean(source?.dimensions);
  const sourceUrl = source?.url ?? "";
  const requestKey = backgroundRequestKey(sourceUrl, threshold, softness);
  const pending = ready && requestKey !== lastAttempt;
  const exportName = useSingleExportName(result);
  const strengthLabel = tr("Removal strength", "Mức độ xóa nền", "Entfernungsstärke");
  const softnessLabel = tr("Edge softness", "Độ mềm viền", "Kantenweichheit");
  const appliedNote = strengthLabel + ": " + threshold + " · " + softnessLabel + ": " + softness;
  const stale = Boolean(result && result.note !== appliedNote);
  const format = backgroundDownloadFormat(result?.blob.type ?? "");

  function applyCurrent() {
    if (!ready || busy || adjusting) return;
    // Mark attempts, not successes. A failure needs explicit retry and must
    // never trigger a background retry loop. The session guards concurrent jobs.
    setLastAttempt(requestKey);
    void editor.run(async file => {
      const blob = await processImage("remove-background", file, { background: { threshold, softness } });
      if (!blob) return null;
      const image = await loadImage(blob);
      return { blob, dimensions: { width: image.naturalWidth, height: image.naturalHeight },
        filename: file.name.replace(/\.[^/.]+$/, "") + "_no-bg.png", note: appliedNote };
    });
  }
  const autoProcess = useEffectEvent(() => {
    if (shouldAutoProcess(ready, busy, adjusting, requestKey, lastAttempt)) applyCurrent();
  });
  useEffect(() => {
    if (!shouldAutoProcess(ready, busy, adjusting, requestKey, lastAttempt)) return;
    // Initial upload starts immediately; subsequent setting changes are debounced.
    const timer = window.setTimeout(() => autoProcess(), lastAttempt === null ? 0 : REFINE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [ready, busy, adjusting, requestKey, lastAttempt]);

  function select(file: File) {
    if (editor.select(file)) {
      edits.reset(DEFAULT_BACKGROUND);
      setLastAttempt(null);
      setAdjusting(false);
    }
  }
  function reset() {
    editor.reset();
    edits.reset(DEFAULT_BACKGROUND);
    setLastAttempt(null);
    setAdjusting(false);
  }
  function finishAdjustment() {
    edits.finish();
    setAdjusting(false);
  }
  const updating = busy || pending;
  const limitNote = tr(
    "Best for solid or simple backgrounds. Complex scenes, hair and similar foreground/background colors may need more editing.",
    "Phù hợp nhất với nền màu đơn giản. Cảnh phức tạp, tóc hoặc chủ thể trùng màu nền có thể cần chỉnh thêm.",
    "Am besten für einfarbige oder einfache Hintergründe. Komplexe Szenen, Haare und ähnliche Vorder- und Hintergrundfarben können weitere Bearbeitung erfordern.",
  );
  return <div data-tool-active-image={source ? "true" : undefined} className="min-w-0">
    {!source && <p className="mx-auto mb-4 max-w-xl text-center text-sm text-body">{limitNote}</p>}
    <div className={source ? "grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:grid-rows-[auto_1fr] lg:gap-x-6 lg:gap-y-3" : "mx-auto max-w-3xl"}>
      {source && (
        <Card className={result ? "space-y-3 lg:col-start-2 lg:row-start-1" : "row-start-2 space-y-3 lg:col-start-2 lg:row-start-1"}>
          {result && <>
            <h2 role="status" className="flex items-center gap-2 text-base font-semibold">
              <CheckCircle2 aria-hidden="true" className="size-5 shrink-0 text-success" />
              {updating ? tr("Previous result", "Kết quả trước", "Vorheriges Ergebnis") : tr("Result ready", "Kết quả đã sẵn sàng", "Ergebnis ist fertig")}
            </h2>
            <p className="break-words text-sm text-body">{result.dimensions.width} × {result.dimensions.height} px · {formatBytes(result.blob.size)} · {format || result.blob.type}</p>
            <p className="text-xs text-muted-foreground">{result.note}</p>
            {stale && !updating && <ToolFeedback tone="info">{tr("The displayed result uses earlier settings. Download saves this result; apply the current settings to update it.", "Kết quả đang hiển thị dùng thiết lập trước. Tải xuống sẽ lưu kết quả này; áp dụng thiết lập hiện tại để cập nhật.", "Das angezeigte Ergebnis nutzt frühere Einstellungen. Der Download speichert dieses Ergebnis; wende die aktuellen Einstellungen an, um es zu aktualisieren.")}</ToolFeedback>}
            <Button className="w-full" disabled={updating} onClick={() => downloadBlob(result.blob, exportName.filename)}>
              <Download aria-hidden="true" className="size-4" />
              {format ? tr("Download " + format, "Tải " + format + " xuống", format + " herunterladen") : tr("Download image", "Tải ảnh xuống", "Bild herunterladen")}
            </Button>
            {format === "JPG" && <p className="text-xs text-muted-foreground">{tr("JPG has a white background, not transparency. Use Undo in output history to recover the previous version.", "JPG có nền trắng, không trong suốt. Dùng Hoàn tác trong lịch sử đầu ra để lấy lại phiên bản trước.", "JPG hat einen weißen Hintergrund ohne Transparenz. Nutze Rückgängig im Ausgabeverlauf, um die vorherige Version wiederherzustellen.")}</p>}
          </>}
          {!result && !updating && ready && <Button className="w-full" onClick={applyCurrent}>{tr("Remove Background", "Xóa nền", "Hintergrund entfernen")}</Button>}
          {result && !updating && (stale || error) && <Button className="w-full" variant="secondary" onClick={applyCurrent}>{tr("Apply settings", "Áp dụng thiết lập", "Einstellungen anwenden")}</Button>}
          <Button className="w-full" variant="secondary" disabled={busy} onClick={reset}>{tr("Process Another", "Xử lý ảnh khác", "Weiteres Bild bearbeiten")}</Button>
        </Card>
      )}
      <div className={source ? "min-w-0 space-y-3 lg:col-start-1 lg:row-start-1 lg:row-span-2" : "min-w-0 space-y-3"}>
        <Uploader key={editor.resetKey} onFileSelect={select} accept={ACCEPT} maxSizeMB={20}
          processingLocation="local" isProcessing={busy} interactivePreview={Boolean(result)}
          previewLabel={result ? tr("Before / After", "Trước / Sau", "Vorher / Nachher") : undefined}
          previewContent={source && result && source.dimensions
            ? <ComparisonCanvas key={source.url} beforeUrl={source.url} afterUrl={result.url} beforeDimensions={source.dimensions} afterDimensions={result.dimensions} backgroundOptions compactControls />
            : source && !error && (!ready || updating) ? <div className="flex min-h-48 w-full flex-col items-center justify-center gap-3 px-3 text-center" role="status">
              <Loader2 aria-hidden="true" className="size-8 animate-spin text-primary motion-reduce:animate-none" />
              <p className="font-semibold">{ready ? tr("Removing background…", "Đang xóa nền…", "Hintergrund wird entfernt…") : tr("Reading image…", "Đang đọc ảnh…", "Bild wird gelesen…")}</p>
              <p className="text-xs text-muted-foreground">{tr("Processing on your device", "Đang xử lý trên thiết bị", "Verarbeitung auf deinem Gerät")}</p>
            </div> : undefined} />
        {error && <ToolFeedback tone="error">{error}</ToolFeedback>}
        {source && result && updating && <ToolFeedback tone="processing">{tr("Updating preview… The last successful result stays visible.", "Đang cập nhật xem trước… Kết quả thành công trước vẫn được hiển thị.", "Vorschau wird aktualisiert… Das letzte erfolgreiche Ergebnis bleibt sichtbar.")}</ToolFeedback>}
      </div>
      {source && <div className="min-w-0 space-y-3 lg:col-start-2 lg:row-start-2">
        {ready && <Card>
          <details>
            <summary className={summaryClass}>{tr("Refine edges", "Tinh chỉnh đường viền", "Kanten verfeinern")}</summary>
            <div className="space-y-3 pt-2">
              <p className="text-xs text-muted-foreground">{limitNote}</p>
              <div>
                <label htmlFor="background-threshold" className="text-sm font-medium">{strengthLabel}</label>
                <span aria-hidden="true" className="float-right text-sm tabular-nums text-primary">{threshold}</span>
                <Slider id="background-threshold" min={8} max={120} step={1} value={threshold} disabled={busy}
                  aria-describedby="background-strength-help" onPointerDown={() => setAdjusting(true)} onPointerUp={finishAdjustment} onPointerCancel={finishAdjustment} onBlur={finishAdjustment} onKeyUp={edits.finish}
                  onChange={event => { const threshold = Number(event.target.value); edits.update(current => ({ ...current, threshold }), "threshold"); }} />
                <p id="background-strength-help" className="text-xs text-muted-foreground">{tr("Increase if background remains; reduce if parts of the subject disappear.", "Tăng nếu còn nền; giảm nếu mất một phần chủ thể.", "Erhöhe den Wert bei Hintergrundresten, senke ihn, wenn Teile des Motivs verschwinden.")}</p>
              </div>
              <div>
                <label htmlFor="background-softness" className="text-sm font-medium">{softnessLabel}</label>
                <span aria-hidden="true" className="float-right text-sm tabular-nums text-primary">{softness}</span>
                <Slider id="background-softness" min={0} max={60} step={1} value={softness} disabled={busy}
                  aria-describedby="background-softness-help" onPointerDown={() => setAdjusting(true)} onPointerUp={finishAdjustment} onPointerCancel={finishAdjustment} onBlur={finishAdjustment} onKeyUp={edits.finish}
                  onChange={event => { const softness = Number(event.target.value); edits.update(current => ({ ...current, softness }), "softness"); }} />
                <p id="background-softness-help" className="text-xs text-muted-foreground">{tr("Increase for a gentler transition; reduce for a sharper edge.", "Tăng để viền chuyển mềm hơn; giảm để viền sắc hơn.", "Erhöhe den Wert für weichere Übergänge, senke ihn für schärfere Kanten.")}</p>
              </div>
              <p className="text-xs text-muted-foreground">{tr("Preview updates automatically after you finish adjusting.", "Xem trước tự cập nhật sau khi bạn chỉnh xong.", "Die Vorschau wird nach der Einstellung automatisch aktualisiert.")}</p>
              <Button variant="secondary" className="w-full" disabled={busy} onClick={() => edits.update(() => DEFAULT_BACKGROUND)}>{tr("Reset settings", "Đặt lại thiết lập", "Einstellungen zurücksetzen")}</Button>
              <DraftHistoryControls controls={edits} busy={busy} autoApply />
            </div>
          </details>
        </Card>}
        {result && <Card>
          <details>
            <summary className={summaryClass}>{tr("Download settings", "Cài đặt tải xuống", "Download-Einstellungen")}</summary>
            <div className="space-y-3 pt-2">
              <SingleExportSettings filename={result.filename} blob={result.blob} dimensions={result.dimensions} draft={exportName.draft} onChange={exportName.setDraft} disabled={updating} />
              <ExportFormatSettings key={result.url} result={result} busy={updating} convert={editor.convertExport} />
            </div>
          </details>
        </Card>}
        {ready && editor.history.entries.length > 1 && <Card>
          <details>
            <summary className={summaryClass}>{tr("Output history", "Lịch sử kết quả", "Ausgabeverlauf")}</summary>
            <EditorHistoryPanel history={editor.history} goToHistory={editor.goToHistory} restoreOriginal={editor.restoreOriginal} busy={updating} autoApplySettings />
          </details>
        </Card>}
      </div>}
    </div>
  </div>;
}
