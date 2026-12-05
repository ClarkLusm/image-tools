"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useLocale } from "next-intl";
import { ListTodo, X } from "lucide-react";
import { Button, IconButton } from "@/app/components/ui/button";
import { ProgressBar } from "@/app/components/shared/batch-progress";
import { processingQueue, type QueueStatus } from "@/lib/processing-queue";
import { pickText } from "@/lib/localized-text";

export function ProcessingQueueButton() {
  const entries = useSyncExternalStore(processingQueue.subscribe, processingQueue.getSnapshot, processingQueue.getServerSnapshot);
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const locale = useLocale();
  const tr = (en: string, vi: string, de: string) => pickText(locale, { en, vi, de });
  const title = tr("Processing queue", "Hàng đợi xử lý", "Verarbeitungswarteschlange");
  const active = entries.filter(entry => ["queued", "running", "stopping"].includes(entry.status)).length;
  const finished = entries.length - active;
  const status: Record<QueueStatus, string> = {
    queued: tr("Queued", "Đang chờ", "In Warteschlange"),
    running: tr("Running", "Đang chạy", "Läuft"),
    stopping: tr("Stopping after current operation", "Dừng sau thao tác hiện tại", "Stopp nach aktuellem Vorgang"),
    completed: tr("Completed", "Hoàn tất", "Abgeschlossen"),
    failed: tr("Failed", "Thất bại", "Fehlgeschlagen"),
    cancelled: tr("Cancelled", "Đã hủy", "Abgebrochen"),
    "monitor-ended": tr("Monitoring ended; server status unknown", "Đã dừng theo dõi; chưa rõ trạng thái máy chủ", "Überwachung beendet; Serverstatus unbekannt"),
  };
  const operation: Record<string, string> = {
    resize: tr("Resize", "Đổi kích thước", "Skalieren"),
    crop: tr("Crop", "Cắt ảnh", "Zuschneiden"),
    "remove-metadata": tr("Remove metadata", "Xóa metadata", "Metadaten entfernen"),
    "remove-background": tr("Remove background", "Xóa nền", "Hintergrund entfernen"),
    "convert-to-jpg": tr("Convert to JPG", "Chuyển JPG", "In JPG konvertieren"),
    "png-to-jpg": tr("Convert to JPG", "Chuyển JPG", "In JPG konvertieren"),
    "convert-to-png": tr("Convert to PNG", "Chuyển PNG", "In PNG konvertieren"),
    "convert-to-webp": tr("Convert to WebP", "Chuyển WebP", "In WebP konvertieren"),
    "server-job": tr("Server job monitoring", "Theo dõi job máy chủ", "Serverjob-Überwachung"),
  };
  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [open]);
  return <>
    <IconButton ref={trigger} aria-label={title} aria-haspopup="dialog" className="relative" onClick={() => setOpen(true)}>
      <ListTodo aria-hidden="true" className="size-5" />
      {active > 0 && <span aria-hidden="true" className="absolute right-0 top-0 rounded-full bg-primary px-1 text-[10px] text-primary-foreground">{active}</span>}
    </IconButton>
    <span className="sr-only" aria-live="polite">{tr("Processing tasks: ", "Tác vụ xử lý: ", "Verarbeitungsaufgaben: ")}{active} / {finished} {tr("finished", "đã kết thúc", "beendet")}</span>
    {open && <dialog ref={dialog} aria-label={title} className="fixed inset-0 m-auto max-h-[85dvh] w-[min(94vw,580px)] overflow-auto rounded-ui-lg border border-border bg-surface p-4 text-foreground shadow-xl backdrop:bg-black/70"
      onClose={() => { setOpen(false); trigger.current?.focus(); }}>
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="min-w-0 break-words text-lg font-semibold">{title}</h2>
          <IconButton ref={closeButton} aria-label={tr("Close queue", "Đóng hàng đợi", "Warteschlange schließen")} onClick={() => dialog.current?.close()}><X aria-hidden="true" className="size-5" /></IconButton>
        </div>
        <p className="text-sm text-body">{tr("Local operations run one at a time. Server entries show job monitoring only, not artifact download or per-image success. Retry from the original tool.", "Tác vụ cục bộ chạy lần lượt. Mục máy chủ chỉ theo dõi job, không xác nhận tải artifact hay thành công từng ảnh. Thử lại ở công cụ gốc.", "Lokale Vorgänge laufen einzeln. Servereinträge zeigen nur die Jobüberwachung, nicht den Artefaktdownload oder Erfolg pro Bild. Erneut im ursprünglichen Werkzeug versuchen.")}</p>
        <p className="text-xs text-muted-foreground">{tr("No files or job credentials are stored in this list. Navigation may end monitoring. Running local work stops only after the current operation settles.", "Danh sách không lưu file hoặc thông tin xác thực job. Điều hướng có thể dừng theo dõi. Tác vụ cục bộ đang chạy chỉ dừng sau khi thao tác hiện tại kết thúc.", "Die Liste speichert keine Dateien oder Job-Zugangsdaten. Navigation kann die Überwachung beenden. Laufende lokale Arbeit stoppt erst nach dem aktuellen Vorgang.")}</p>
        <Button variant="secondary" size="compact" disabled={!finished} onClick={() => { closeButton.current?.focus(); processingQueue.clearFinished(); }}>{tr("Clear finished", "Xóa tác vụ đã kết thúc", "Beendete entfernen")}</Button>
        {!entries.length && <p className="text-sm">{tr("No tasks yet.", "Chưa có tác vụ.", "Noch keine Aufgaben.")}</p>}
        <ol className="space-y-2">
          {[...entries].reverse().map(entry => <li key={entry.id} className="space-y-2 rounded-ui-md border border-border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">#{entry.id} · {operation[entry.operation] ?? tr("Local operation", "Tác vụ cục bộ", "Lokaler Vorgang")}</p>
              <span className="text-xs text-body">{entry.kind === "local" ? tr("Local", "Cục bộ", "Lokal") : tr("Server", "Máy chủ", "Server")}</span>
            </div>
            <p className="text-sm text-body">{status[entry.status]}</p>
            {entry.progress !== null && <ProgressBar value={entry.progress} label={tr("Task progress", "Tiến trình tác vụ", "Aufgabenfortschritt") + " " + entry.id} />}
            {entry.kind === "local" && (entry.status === "queued" || entry.status === "running") && <Button variant="secondary" size="compact" onClick={() => processingQueue.cancelLocal(entry.id)}>{tr("Cancel local task", "Hủy tác vụ cục bộ", "Lokale Aufgabe abbrechen")} #{entry.id}</Button>}
          </li>)}
        </ol>
      </div>
    </dialog>}
  </>;
}
