"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { useLocale } from "next-intl";
import { ArrowDown, ArrowUp, Download, X } from "lucide-react";
import { Uploader } from "@/app/components/shared/uploader";
import { Button, IconButton, buttonVariants } from "@/app/components/ui/button";
import { Card } from "@/app/components/ui/card";
import { Input, Select } from "@/app/components/ui/input";
import { ResultActions } from "@/app/components/shared/result-actions";
import { ToolFeedback } from "@/app/components/shared/tool-feedback";
import { ProgressBar } from "@/app/components/shared/batch-progress";
import { BatchExportSettings, useBatchExportNames } from "@/app/components/shared/export-settings";
import { imageWorkerClient } from "@/lib/image-worker-client";
import { downloadBlob, formatBytes } from "@/lib/image-utils";
import { downloadZip } from "@/lib/zip-utils";
import { pickText } from "@/lib/localized-text";
import { PRESET_SLOTS, readPresetSlot, savePresetSlot, type PresetSlot } from "@/lib/workflow-preset-storage";
import { defaultSteps, MAX_STEPS, MAX_RESULTS_BYTES, parsePreset, readBitmapSize, runWorkflow, type Format, type WorkflowResult, type WorkflowStep } from "@/lib/image-workflow";

const ACCEPT = { "image/jpeg": [".jpg", ".jpeg"], "image/png": [".png"], "image/webp": [".webp"] };
type Entry = { id: number; file: File; status: "waiting" | "running" | "ready" | "failed" | "stopped"; completed: number; result?: WorkflowResult };

// The server-rendered form has no event handlers until hydration. Keep its
// controls disabled until the client can commit changes to React state.
const subscribeHydration = () => () => undefined;
const clientReady = () => true;
const serverReady = () => false;

export default function ImageWorkflowClient() {
  const hydrated = useSyncExternalStore(subscribeHydration, clientReady, serverReady);
  const locale = useLocale();
  const tr = (en: string, vi: string, de: string) => pickText(locale, { en, vi, de });
  const rerunNoteId = useId();
  const [presetSlot, setPresetSlot] = useState<PresetSlot>(PRESET_SLOTS[0]);
  const [steps, setSteps] = useState<WorkflowStep[]>(defaultSteps);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [busy, setBusy] = useState(false);
  const [zipBusy, setZipBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  const seq = useRef(0);
  const names = useBatchExportNames("workflow-images.zip");
  const locked = !hydrated || busy || zipBusy;
  const valid = parsePreset(steps) !== null;
  const ready = entries.filter((entry): entry is Entry & { result: WorkflowResult } => entry.status === "ready" && !!entry.result);
  const hasRun = entries.some(entry => entry.status !== "waiting");
  const failedCount = entries.filter(entry => entry.status === "failed").length;
  const stoppedCount = entries.filter(entry => entry.status === "stopped").length;
  const stepSummary = steps.map(step => {
    if (step.kind === "resize") return tr("Resize", "Đổi kích thước", "Größe ändern") + (step.width ? " ≤ " + step.width + " px" : "");
    if (step.kind === "metadata") return tr("Remove metadata", "Xóa metadata", "Metadaten entfernen");
    const format = step.format === "webp" ? "WebP" : step.format.toUpperCase();
    return format + (step.format === "png" ? "" : " " + step.quality + "%");
  }).join(" → ");
  const validationText = tr("Use width 1–4096 and quality 10–100.", "Dùng chiều rộng 1–4096 và chất lượng 10–100.", "Breite 1–4096 und Qualität 10–100 verwenden.");
  const update = (id: number, changes: Partial<Entry>) => setEntries(current => current.map(entry => entry.id === id ? { ...entry, ...changes } : entry));
  useEffect(() => () => { active.current?.abort(); active.current = null; }, []);

  function changePlan(next: WorkflowStep[]) {
    if (locked || active.current) return;
    setSteps(next);
    // Do not mislabel an old output as the result of a changed pipeline.
    setEntries(current => current.map(entry => ({ id: entry.id, file: entry.file, status: "waiting", completed: 0 })));
    setNotice("");
    setError("");
  }

  function select(files: File[]) {
    if (locked || active.current || !files.length) return;
    setEntries(files.map(file => ({ id: ++seq.current, file, status: "waiting", completed: 0 })));
    names.reset();
    setError("");
    setNotice("");
  }
  function replaceStep(index: number, value: WorkflowStep) {
    changePlan(steps.map((step, i) => i === index ? value : step));
  }
  function move(index: number, delta: number) {
    const next = [...steps];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    changePlan(next);
  }
  function savePreset() {
    if (!valid) return;
    try {
      savePresetSlot(presetSlot, steps);
      setNotice(tr("Preset saved on this device.", "Đã lưu cấu hình trên thiết bị này.", "Voreinstellung auf diesem Gerät gespeichert."));
      setError("");
    } catch { setError(tr("Could not save the preset.", "Không thể lưu cấu hình.", "Voreinstellung konnte nicht gespeichert werden.")); }
  }
  function loadPreset() {
    try {
      const plan = readPresetSlot(presetSlot);
      if (!plan) throw new Error("Invalid preset");
      changePlan(plan);
      setNotice(tr("Saved preset loaded.", "Đã tải cấu hình đã lưu.", "Gespeicherte Voreinstellung geladen."));
    } catch { setError(tr("No valid saved preset.", "Không có cấu hình đã lưu hợp lệ.", "Keine gültige gespeicherte Voreinstellung.")); }
  }
  async function run() {
    if (locked || active.current || !entries.length || !valid) return;
    const controller = new AbortController();
    active.current = controller;
    const plan = steps;
    const batch = entries;
    let outputBytes = 0;
    setBusy(true); setError(""); setNotice("");
    setEntries(batch.map(entry => ({ id: entry.id, file: entry.file, status: "waiting", completed: 0 })));
    try {
      for (const entry of batch) {
        if (controller.signal.aborted) break;
        update(entry.id, { status: "running" });
        try {
          const result = await runWorkflow(entry.file, plan, (type, file, options) => imageWorkerClient.process(type, file, options, controller.signal),
            readBitmapSize, controller.signal, completed => {
              if (active.current === controller && !controller.signal.aborted) update(entry.id, { completed });
            });
          if (controller.signal.aborted || active.current !== controller) break;
          if (outputBytes + result.blob.size > MAX_RESULTS_BYTES) {
            update(entry.id, { status: "failed" });
            setError(tr("Output limit reached (80 MB). Use smaller batches.", "Đã đạt giới hạn đầu ra (80 MB). Hãy dùng nhóm ảnh nhỏ hơn.", "Ausgabelimit erreicht (80 MB). Verwende kleinere Stapel."));
            continue;
          }
          outputBytes += result.blob.size;
          update(entry.id, { status: "ready", result });
        } catch {
          if (controller.signal.aborted || active.current !== controller) break;
          update(entry.id, { status: "failed" });
        }
      }
    } finally {
      if (active.current === controller) {
        active.current = null;
        if (controller.signal.aborted) setEntries(current => current.map(entry =>
          entry.status === "running" || entry.status === "waiting" ? { ...entry, status: "stopped" } : entry));
        setBusy(false);
      }
    }
  }
  async function downloadAll() {
    if (locked || !ready.length) return;
    if (ready.length === 1) {
      const result = ready[0].result;
      downloadBlob(result.blob, names.filename(result.filename, result.blob.type));
      return;
    }
    setZipBusy(true);
    try { await downloadZip(ready.map(({ result }) => ({ blob: result.blob, filename: names.filename(result.filename, result.blob.type) })), names.archiveFilename); }
    catch { setError(tr("Could not create ZIP.", "Không thể tạo ZIP.", "ZIP konnte nicht erstellt werden.")); }
    finally { setZipBusy(false); }
  }

  const clearImages = () => { setEntries([]); names.reset(); setError(""); };
  const runButton = (
    <Button key="run" variant={ready.length && !busy ? "secondary" : undefined}
      disabled={!busy && (locked || !valid)} aria-describedby={ready.length && !busy ? rerunNoteId : undefined}
      onClick={busy ? () => active.current?.abort() : () => void run()}>
      {busy ? tr("Stop after current step", "Dừng sau bước hiện tại", "Nach aktuellem Schritt stoppen")
        : hasRun ? tr("Run whole batch again", "Chạy lại cả lô", "Gesamten Stapel erneut starten")
          : tr("Run workflow", "Chạy quy trình", "Workflow starten")}
    </Button>
  );
  const downloadButton = ready.length > 0 && !busy && (
    <Button key="download" disabled={locked} loading={zipBusy} onClick={() => void downloadAll()}>
      <Download aria-hidden="true" className="size-4" />
      {ready.length === 1 ? tr("Download Image", "Tải ảnh xuống", "Bild herunterladen") : tr("Download All (ZIP)", "Tải tất cả (ZIP)", "Alle herunterladen (ZIP)")}
    </Button>
  );
  const status = zipBusy ? tr("Preparing ZIP…", "Đang tạo ZIP…", "ZIP wird erstellt…")
    : busy ? tr("Processing images…", "Đang xử lý ảnh…", "Bilder werden verarbeitet…") + " " + ready.length + "/" + entries.length
      : hasRun ? ready.length + "/" + entries.length + " " + tr("completed", "hoàn tất", "fertig")
        + (failedCount ? " · " + failedCount + " " + tr("failed", "lỗi", "fehlgeschlagen") : "")
        + (stoppedCount ? " · " + stoppedCount + " " + tr("stopped", "đã dừng", "gestoppt") : "")
        : tr(entries.length + " image(s) selected", "Đã chọn " + entries.length + " ảnh", entries.length + " Bild(er) ausgewählt");

  return <div className="min-w-0 space-y-4" data-tool-active-image={entries.length ? "true" : undefined}>
    {entries.length > 0 && (
      <section id="workflow-actions" tabIndex={-1} aria-label={tr("Workflow actions", "Thao tác quy trình", "Workflow-Aktionen")} className="space-y-2 scroll-mt-24">
        <ResultActions note={<>
          <p role="status" className="text-sm font-semibold text-body">{status}</p>
          <p className="break-words text-sm text-body">{tr("Steps:", "Các bước:", "Schritte:")} {stepSummary}</p>
          {ready.length > 0 && !busy && <p id={rerunNoteId} className="text-xs text-muted-foreground">{tr("Running the whole batch again replaces the current results.", "Chạy lại cả lô sẽ thay thế kết quả hiện tại.", "Ein erneuter Lauf des gesamten Stapels ersetzt die aktuellen Ergebnisse.")}</p>}
          {!busy && hasRun && ready.length === 0 && failedCount > 0 && (
            <p className="text-sm text-warning">{tr("No images completed. Check the file errors below or choose different images.", "Không có ảnh nào xử lý xong. Hãy xem lỗi từng ảnh bên dưới hoặc chọn ảnh khác.", "Kein Bild wurde fertig. Prüfe unten die Dateifehler oder wähle andere Bilder.")}</p>
          )}
        </>}>
          {[downloadButton, runButton]}
          <a href="#workflow-settings" className={buttonVariants({ variant: "secondary", size: "compact" })}>{tr("Workflow settings", "Thiết lập quy trình", "Workflow-Einstellungen")}</a>
          <Button variant="secondary" size="compact" disabled={locked} onClick={clearImages}>{tr("Clear images", "Xóa danh sách ảnh", "Bilder entfernen")}</Button>
        </ResultActions>
        {!valid && <ToolFeedback tone="error">{validationText}</ToolFeedback>}
        {error && <ToolFeedback tone="error">{error}</ToolFeedback>}
      </section>
    )}
    <Uploader accept={ACCEPT} maxFiles={10} maxSizeMB={10} maxTotal={40} processingLocation="local"
      showSelectedPreview={false} isProcessing={locked}
      compactButtonLabel={entries.length > 0 ? tr("Replace image batch", "Thay lô ảnh", "Bilderstapel ersetzen") : undefined}
      onFileSelect={file => select([file])} onFilesSelect={select} />
    <Card id="workflow-settings" tabIndex={-1} className="min-w-0 space-y-4 scroll-mt-24">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{tr("Workflow steps", "Các bước xử lý", "Workflow-Schritte")}</h2>
        {entries.length > 0 && <a href="#workflow-actions" className={buttonVariants({ variant: "secondary", size: "compact" })}>{tr("Back to workflow actions", "Về nút thao tác", "Zurück zu den Workflow-Aktionen")}</a>}
      </div>
      <p className="text-sm text-body">{tr("Steps run in order for each image. Resize preserves aspect ratio and never enlarges. Resize and metadata steps produce PNG; put JPG or WebP conversion last if needed.", "Các bước chạy theo thứ tự cho từng ảnh. Resize giữ tỷ lệ và không phóng lớn. Resize và xóa metadata tạo PNG; đặt chuyển JPG hoặc WebP cuối nếu cần.", "Schritte laufen pro Bild in Reihenfolge. Größenänderung erhält das Seitenverhältnis und vergrößert nie. Größenänderung und Metadatenentfernung erzeugen PNG; JPG- oder WebP-Konvertierung bei Bedarf zuletzt.")}</p>
      {steps.map((step, index) => <fieldset key={index} disabled={locked} className="min-w-0 space-y-3 rounded-ui-md border border-border p-3">
        <legend className="px-1 text-sm font-semibold">{tr("Step", "Bước", "Schritt")} {index + 1}</legend>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <label className="min-w-0 flex-1 space-y-1 text-sm font-medium">{tr("Operation", "Thao tác", "Vorgang")}
            <Select value={step.kind} onChange={event => replaceStep(index, event.target.value === "resize" ? { kind: "resize", width: 1920 } : event.target.value === "convert" ? { kind: "convert", format: "webp", quality: 85 } : { kind: "metadata" })}>
              <option value="resize">{tr("Resize by maximum width", "Đổi kích thước theo chiều rộng tối đa", "Auf maximale Breite skalieren")}</option>
              <option value="convert">{tr("Convert format", "Chuyển định dạng", "Format konvertieren")}</option>
              <option value="metadata">{tr("Remove embedded metadata", "Xóa metadata nhúng", "Eingebettete Metadaten entfernen")}</option>
            </Select>
          </label>
          <div className="flex gap-1">
            <IconButton aria-label={tr("Move step up", "Di chuyển bước lên", "Schritt nach oben") + " " + (index + 1)} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp aria-hidden="true" className="size-4" /></IconButton>
            <IconButton aria-label={tr("Move step down", "Di chuyển bước xuống", "Schritt nach unten") + " " + (index + 1)} disabled={index === steps.length - 1} onClick={() => move(index, 1)}><ArrowDown aria-hidden="true" className="size-4" /></IconButton>
            <IconButton aria-label={tr("Remove step", "Xóa bước", "Schritt entfernen") + " " + (index + 1)} disabled={steps.length === 1} onClick={() => changePlan(steps.filter((_, i) => i !== index))}><X aria-hidden="true" className="size-4" /></IconButton>
          </div>
        </div>
        {step.kind === "resize" && <label className="block space-y-1 text-sm font-medium">{tr("Maximum width (px)", "Chiều rộng tối đa (px)", "Maximale Breite (px)")}
          <Input type="number" min={1} max={4096} step={1} value={step.width || ""} onChange={event => replaceStep(index, { ...step, width: Number(event.target.value) })} />
        </label>}
        {step.kind === "convert" && <div className="grid gap-2 sm:grid-cols-2">
          <label className="space-y-1 text-sm font-medium">{tr("Output format", "Định dạng đầu ra", "Ausgabeformat")}
            <Select value={step.format} onChange={event => replaceStep(index, { ...step, format: event.target.value as Format })}>
              <option value="png">PNG</option><option value="jpg">JPG</option><option value="webp">WebP</option>
            </Select>
          </label>
          {step.format !== "png" && <label className="space-y-1 text-sm font-medium">{tr("Quality (%)", "Chất lượng (%)", "Qualität (%)")}
            <Input type="number" min={10} max={100} step={1} value={step.quality || ""} onChange={event => replaceStep(index, { ...step, quality: Number(event.target.value) })} />
          </label>}
        </div>}
      </fieldset>)}
      {!valid && (entries.length > 0
        ? <p className="text-sm text-error">{validationText}</p>
        : <ToolFeedback tone="error">{validationText}</ToolFeedback>)}
      <label className="block max-w-xs space-y-1 text-sm font-medium">{tr("Preset slot", "Ô lưu preset", "Voreinstellungsplatz")}
        <Select disabled={locked} value={presetSlot} onChange={event => setPresetSlot(event.target.value as PresetSlot)}>
          {PRESET_SLOTS.map((slot, index) => <option key={slot} value={slot}>{tr("Preset", "Preset", "Voreinstellung")} {index + 1}</option>)}
        </Select>
      </label>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" disabled={locked || steps.length >= MAX_STEPS} onClick={() => changePlan([...steps, { kind: "metadata" }])}>{tr("Add step", "Thêm bước", "Schritt hinzufügen")}</Button>
        <Button variant="secondary" disabled={locked || !valid} onClick={savePreset}>{tr("Save preset", "Lưu cấu hình", "Voreinstellung speichern")}</Button>
        <Button variant="secondary" disabled={locked} onClick={loadPreset}>{tr("Load preset", "Tải cấu hình", "Voreinstellung laden")}</Button>
      </div>
      <p className="text-xs text-muted-foreground">{tr("Only step settings are saved locally. Images are never stored by this feature. Changing steps clears prior results.", "Chỉ lưu thiết lập bước trên thiết bị. Tính năng không lưu ảnh. Đổi bước sẽ xóa kết quả trước.", "Nur Schritteinstellungen werden lokal gespeichert. Bilder werden nicht gespeichert. Schrittänderungen löschen frühere Ergebnisse.")}</p>
      {notice && <p role="status" className="text-sm text-body">{notice}</p>}
      {!entries.length && <Button disabled>{tr("Run workflow", "Chạy quy trình", "Workflow starten")}</Button>}
      <p className="text-xs text-muted-foreground">{tr("Up to 10 images, 10 MB each, 40 MB total input. Decoded limit: 16 MP and 8192 px per edge; intermediate 40 MB, final batch 80 MB. Animated images may become still images. Re-encoding is not forensic metadata removal.", "Tối đa 10 ảnh, 10 MB mỗi ảnh, 40 MB tổng đầu vào. Giới hạn sau decode: 16 MP và 8192 px mỗi cạnh; trung gian 40 MB, đầu ra cả nhóm 80 MB. Ảnh động có thể thành ảnh tĩnh. Mã hóa lại không bảo đảm xóa metadata pháp chứng.", "Bis zu 10 Bilder, 10 MB pro Bild, 40 MB Eingabe insgesamt. Dekodiert maximal 16 MP und 8192 px je Kante; Zwischenprodukt 40 MB, Stapelausgabe 80 MB. Animationen können zu Standbildern werden. Neukodierung ist keine forensische Metadatenentfernung.")}</p>
    </Card>
    {!entries.length && error && <ToolFeedback tone="error">{error}</ToolFeedback>}
    {ready.length > 0 && <BatchExportSettings names={names} count={ready.length} disabled={locked} />}
    {entries.length > 0 && <Card className="min-w-0 space-y-3">
      <section aria-label={tr("Workflow results", "Kết quả quy trình", "Workflow-Ergebnisse")} className="space-y-3">
        <h2 className="text-base font-semibold">{tr("Workflow results", "Kết quả quy trình", "Workflow-Ergebnisse")}</h2>
        {entries.map(entry => <div key={entry.id} className="min-w-0 space-y-2 border-t border-border pt-3">
          <p className="break-all text-sm font-semibold">{entry.file.name}</p>
          <p className="text-sm text-body">{entry.status === "ready" ? tr("Ready", "Sẵn sàng", "Bereit") : entry.status === "failed" ? tr("Failed — check format, dimensions or browser support.", "Thất bại — kiểm tra định dạng, kích thước hoặc hỗ trợ trình duyệt.", "Fehlgeschlagen — Format, Abmessungen oder Browserunterstützung prüfen.") : entry.status === "stopped" ? tr("Stopped", "Đã dừng", "Gestoppt") : entry.status === "running" ? tr("Processing", "Đang xử lý", "Wird verarbeitet") : tr("Waiting", "Đang chờ", "Wartet")}</p>
          <ProgressBar value={entry.completed / steps.length * 100} label={entry.file.name} />
          {entry.result && <div className="space-y-1">
            <p className="break-all text-xs text-muted-foreground">{names.filename(entry.result.filename, entry.result.blob.type)} · {entry.result.size.width} × {entry.result.size.height} px · {formatBytes(entry.result.blob.size)} · {entry.result.blob.type}</p>
            <Button variant="secondary" size="compact" disabled={locked} onClick={() => { const result = entry.result!; downloadBlob(result.blob, names.filename(result.filename, result.blob.type)); }}>{tr("Download", "Tải", "Herunterladen")} {entry.file.name}</Button>
          </div>}
        </div>)}
      </section>
    </Card>}
  </div>;
}
