"use client";

import { useLocale } from "next-intl";
import { Undo2, Redo2 } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { pickText } from "@/lib/localized-text";

export type DraftControls = { canUndo: boolean; canRedo: boolean; undo: () => void; redo: () => void };

export function DraftHistoryControls({ controls, busy, autoApply = false }: { controls: DraftControls; busy: boolean; autoApply?: boolean }) {
  const locale = useLocale();
  const tr = (en: string, vi: string, de: string) => pickText(locale, { en, vi, de });
  return <div role="group" aria-label={tr("Settings history", "Lịch sử thiết lập", "Einstellungsverlauf")} className="space-y-1 border-t border-border pt-3">
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" size="compact" disabled={busy || !controls.canUndo} onClick={controls.undo}><Undo2 aria-hidden="true" className="size-4" />{tr("Undo settings", "Hoàn tác thiết lập", "Einstellungen rückgängig")}</Button>
      <Button variant="secondary" size="compact" disabled={busy || !controls.canRedo} onClick={controls.redo}><Redo2 aria-hidden="true" className="size-4" />{tr("Redo settings", "Làm lại thiết lập", "Einstellungen wiederholen")}</Button>
    </div>
    <p className="text-xs text-muted-foreground">{autoApply ? tr("Restore earlier settings. The preview updates automatically.", "Khôi phục thiết lập trước. Xem trước tự cập nhật.", "Frühere Einstellungen wiederherstellen. Die Vorschau wird automatisch aktualisiert.") : tr("Changes the settings only. Apply them to create a new result.", "Chỉ thay đổi thiết lập. Áp dụng để tạo kết quả mới.", "Ändert nur die Einstellungen. Anwenden erstellt ein neues Ergebnis.")}</p>
  </div>;
}
