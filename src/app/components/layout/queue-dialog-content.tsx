"use client";

import type { RefObject } from "react";
import { Button } from "@/app/components/ui/button";
import { ProgressBar } from "@/app/components/shared/batch-progress";
import { processingQueue, type QueueEntry, type QueueStatus } from "@/lib/processing-queue";
import { pickText } from "@/lib/localized-text";

export type QueueDialogContentProps = {
  entries: readonly QueueEntry[];
  finished: number;
  locale: string;
  closeButton: RefObject<HTMLButtonElement | null>;
};

export function QueueDialogContent({ entries, finished, locale, closeButton }: QueueDialogContentProps) {
  const tr = (en: string, vi: string, de: string) => pickText(locale, { en, vi, de });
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
  return <>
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
  </>;
}
