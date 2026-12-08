"use client";

import { useLocale } from "next-intl";
import { Undo2, Redo2 } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { pickText } from "@/lib/localized-text";
import { formatBytes } from "@/lib/image-utils";
import type { EditorHistoryState } from "./editor-history-state";

export type HistoryControls = {
  history: EditorHistoryState;
  goToHistory: (index: number) => void;
  restoreOriginal: () => void;
};

export function EditorHistoryPanel({ history, goToHistory, restoreOriginal, busy, autoApplySettings = false }: HistoryControls & { busy: boolean; autoApplySettings?: boolean }) {
  const locale = useLocale();
  const tr = (en: string, vi: string, de: string) => pickText(locale, { en, vi, de });
  const title = tr("Edit history", "Lịch sử chỉnh sửa", "Bearbeitungsverlauf");
  return <section aria-label={title} className="min-w-0 space-y-3 rounded-ui-lg border border-border bg-surface p-3">
    <h2 className="text-base font-semibold">{title}</h2>
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" size="compact" disabled={busy || history.cursor === 0} onClick={() => goToHistory(history.cursor - 1)}><Undo2 aria-hidden="true" className="size-4" />{tr("Undo", "Hoàn tác", "Rückgängig")}</Button>
      <Button variant="secondary" size="compact" disabled={busy || history.cursor === history.entries.length - 1} onClick={() => goToHistory(history.cursor + 1)}><Redo2 aria-hidden="true" className="size-4" />{tr("Redo", "Làm lại", "Wiederholen")}</Button>
      <Button variant="secondary" size="compact" disabled={busy || !history.entries[history.cursor].output} onClick={restoreOriginal}>{tr("Restore original", "Khôi phục ảnh gốc", "Original wiederherstellen")}</Button>
    </div>
    <ol className="space-y-1">
      {history.entries.map((entry, index) => <li key={entry.id}>
        <Button variant="secondary" className="w-full min-w-0 justify-start text-left" size="compact" disabled={busy} aria-current={index === history.cursor ? "step" : undefined} onClick={() => goToHistory(index)}>
          <span className="min-w-0 break-all">
            {entry.output ? tr("Version", "Phiên bản", "Version") + " " + entry.id + " · " + entry.output.dimensions.width + " × " + entry.output.dimensions.height + " px · " + formatBytes(entry.output.blob.size) : entry.id === 0 ? tr("Original image", "Ảnh gốc", "Originalbild") : tr("Return to original", "Về ảnh gốc", "Zurück zum Original") + " · " + entry.id}
            {index === history.cursor && <span className="block text-xs text-primary">{tr("Current view", "Đang xem", "Aktuelle Ansicht")}</span>}
          </span>
        </Button>
      </li>)}
    </ol>
    <p className="text-xs text-muted-foreground">{autoApplySettings ? tr("Output versions stay in this session. Selecting one does not rerun removal or change the draft settings. A new result after Undo discards Redo; older versions may be removed to limit memory.", "Phiên bản kết quả chỉ lưu trong phiên. Chọn phiên bản không chạy lại xóa nền hoặc đổi thiết lập. Kết quả mới sau Hoàn tác sẽ xóa nhánh Làm lại; phiên bản cũ có thể bị loại bỏ để giới hạn bộ nhớ.", "Ausgabeversionen bleiben in dieser Sitzung. Die Auswahl startet keine Entfernung und ändert keine Einstellungen. Ein neues Ergebnis nach Rückgängig verwirft Wiederholen; ältere Versionen können aus Speichergründen entfernt werden.") : tr("Session-only output versions. Use separate settings and zoom undo controls for unsaved edits. Applying settings always uses the original. A new result after Undo discards Redo. Older versions may be removed to limit memory.", "Phiên bản đầu ra chỉ lưu trong phiên. Dùng nút hoàn tác thiết lập và zoom riêng cho chỉnh sửa chưa áp dụng. Áp dụng thiết lập luôn dùng ảnh gốc. Kết quả mới sau Hoàn tác sẽ xóa nhánh Làm lại. Phiên bản cũ có thể bị loại bỏ để giới hạn bộ nhớ.", "Nur Ausgabeversionen dieser Sitzung. Nicht angewendete Einstellungen und Zoom haben eigene Rückgängig-Steuerungen. Einstellungen werden immer auf das Original angewendet. Ein neues Ergebnis nach Rückgängig verwirft Wiederholen. Ältere Versionen können aus Speichergründen entfernt werden.")}</p>
  </section>;
}
