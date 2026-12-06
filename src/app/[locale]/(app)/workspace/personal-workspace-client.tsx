"use client";

import { useEffect, useState } from "react";
import { useLocale } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Button, buttonVariants } from "@/app/components/ui/button";
import { Card } from "@/app/components/ui/card";
import { ToolFeedback } from "@/app/components/shared/tool-feedback";
import { useWorkspace, useWorkspaceStorageIssue } from "@/app/components/shared/workspace-tracker";
import { pickText } from "@/lib/localized-text";
import { clearActivity, clearFavorites, setTracking, toggleFavorite, TOOL_LABELS, type ToolPath } from "@/lib/personal-workspace";
import { deletePresetSlot, PRESET_SLOTS, readPresetSlot } from "@/lib/workflow-preset-storage";
import type { WorkflowStep } from "@/lib/workflow-preset";

export default function PersonalWorkspaceClient() {
  const locale = useLocale();
  const tr = (en: string, vi: string, de: string) => pickText(locale, { en, vi, de });
  const workspace = useWorkspace();
  const storageIssue = useWorkspaceStorageIssue();
  const [presets, setPresets] = useState<(WorkflowStep[] | null)[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    const refresh = () => setPresets(PRESET_SLOTS.map(readPresetSlot));
    refresh();
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);
  const title = (path: ToolPath) => pickText(locale, TOOL_LABELS[path]);
  const list = (paths: ToolPath[], favorite: boolean) => <ul className="space-y-2">
    {paths.map(path => <li key={path} className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-ui-md border border-border p-2">
      <Link href={path} className="min-w-0 break-words font-medium text-primary hover:underline">{title(path)}</Link>
      {favorite && <Button variant="secondary" size="compact" onClick={() => toggleFavorite(path)} aria-label={tr("Remove favorite", "Bỏ yêu thích", "Favorit entfernen") + ": " + title(path)}>{tr("Remove", "Xóa", "Entfernen")}</Button>}
    </li>)}
  </ul>;
  const statuses = {
    completed: tr("Completed", "Hoàn tất", "Abgeschlossen"),
    failed: tr("Failed", "Thất bại", "Fehlgeschlagen"),
    cancelled: tr("Cancelled", "Đã hủy", "Abgebrochen"),
    "monitor-ended": tr("Monitoring ended; server status unknown", "Đã dừng theo dõi; chưa rõ trạng thái máy chủ", "Überwachung beendet; Serverstatus unbekannt"),
  };
  const operations: Record<string, string> = {
    resize: title("/resize-image"), crop: title("/crop-image"),
    "remove-metadata": title("/remove-metadata"), "remove-background": title("/remove-background"),
    "png-to-jpg": title("/convert-to-jpg"), "convert-to-jpg": title("/convert-to-jpg"),
    "convert-to-png": title("/convert-to-png"), "convert-to-webp": title("/convert-to-webp"),
    "server-job": tr("Server job monitoring", "Theo dõi job máy chủ", "Serverjob-Überwachung"),
    "local-operation": tr("Local operation", "Tác vụ cục bộ", "Lokaler Vorgang"),
  };
  return <div className="space-y-4">
    <Card className="space-y-3">
      <h2 className="text-lg font-semibold">{tr("Privacy controls", "Quyền riêng tư", "Datenschutzeinstellungen")}</h2>
      <p className="text-sm text-body">{tr("Favorites and saved presets stay in this browser. Optional activity history is off by default. No images, file names, job IDs, tokens or download links are saved here.", "Công cụ yêu thích và bộ thiết lập (preset) được lưu ngay trong trình duyệt này. Lịch sử hoạt động mặc định tắt. Chúng tôi không lưu ảnh, tên tệp, mã tác vụ hay liên kết tải xuống.", "Favoriten und Voreinstellungen bleiben in diesem Browser. Der optionale Verlauf ist standardmäßig aus. Keine Bilder, Dateinamen, Job-IDs, Tokens oder Downloadlinks werden hier gespeichert.")}</p>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 py-1.5 text-sm font-medium">
        <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={workspace.tracking} disabled={storageIssue === "privacy-removal-failed"} onChange={event => setTracking(event.target.checked)} />
        {tr("Remember recent tools and processing activity", "Ghi nhớ công cụ gần đây và hoạt động xử lý", "Letzte Werkzeuge und Verarbeitung speichern")}
      </label>
      <p className="text-xs text-muted-foreground">{tr("Turning this off attempts to clear saved activity. If the browser blocks deletion, a warning appears. Data is not synced to an account.", "Tắt tùy chọn sẽ yêu cầu xóa hoạt động đã lưu. Nếu trình duyệt chặn xóa, cảnh báo sẽ xuất hiện. Không đồng bộ tài khoản.", "Beim Deaktivieren wird versucht, gespeicherte Aktivitäten zu löschen. Bei blockierter Löschung erscheint eine Warnung. Keine Kontosynchronisierung.")}</p>
      {storageIssue === "privacy-removal-failed" && <ToolFeedback tone="error">{tr("Saved activity could not be deleted. Tracking is off in this tab, but old activity may return after reload. Retry deletion or clear this site's data in your browser.", "Không thể xóa hoạt động đã lưu. Đã tắt ghi nhớ trong tab này, nhưng dữ liệu cũ có thể trở lại sau khi tải lại. Hãy thử xóa lại hoặc xóa dữ liệu trang web trong trình duyệt.", "Gespeicherte Aktivitäten konnten nicht gelöscht werden. Die Aufzeichnung ist in diesem Tab aus, alte Aktivitäten können nach Neuladen zurückkehren. Erneut löschen oder Websitedaten im Browser löschen.")}</ToolFeedback>}
      {storageIssue === "privacy-removed" && <p role="status" className="text-sm text-body">{tr("Saved activity was removed using a storage fallback. Favorites are now session-only; saved workflow presets and appearance are unchanged.", "Đã xóa hoạt động bằng phương án dự phòng. Yêu thích hiện chỉ giữ trong phiên; preset quy trình và giao diện không đổi.", "Gespeicherte Aktivitäten wurden über eine Speicher-Ausweichlösung entfernt. Favoriten gelten nur für diese Sitzung; Workflow-Voreinstellungen und Darstellung bleiben unverändert.")}</p>}
      {storageIssue === "session-only" && <ToolFeedback tone="error">{tr("Browser storage is unavailable. Tracking is off in this tab. Saved data may still exist; changes may not survive reload.", "Không thể sử dụng bộ nhớ trình duyệt. Đã tắt ghi nhớ trong tab này. Dữ liệu đã lưu có thể vẫn còn; thay đổi có thể mất sau khi tải lại.", "Browserspeicher ist nicht verfügbar. Die Aufzeichnung ist in diesem Tab aus. Gespeicherte Daten können noch vorhanden sein; Änderungen können nach Neuladen verloren gehen.")}</ToolFeedback>}
      {storageIssue === "privacy-removal-failed" || storageIssue === "session-only" ? <Button variant="secondary" size="compact" onClick={clearActivity}>{tr("Retry clearing saved activity", "Thử xóa hoạt động đã lưu", "Gespeicherte Aktivitäten erneut löschen")}</Button> : null}
      <Button variant="secondary" size="compact" disabled={!workspace.recent.length && !workspace.history.length} onClick={clearActivity}>{tr("Clear activity", "Xóa hoạt động", "Aktivitäten löschen")}</Button>
    </Card>
    <div className="grid min-w-0 gap-4 md:grid-cols-2">
      <Card className="space-y-3">
        <section aria-label={tr("Favorite tools", "Công cụ yêu thích", "Favoriten")} className="space-y-3">
          <h2 className="text-lg font-semibold">{tr("Favorite tools", "Công cụ yêu thích", "Favoriten")}</h2>
          {workspace.favorites.length ? list(workspace.favorites, true) : <p className="text-sm text-muted-foreground">{tr("No favorite tools saved.", "Chưa lưu công cụ yêu thích.", "Keine Favoriten gespeichert.")}</p>}
          {workspace.favorites.length > 0 && <Button variant="secondary" size="compact" onClick={clearFavorites}>{tr("Clear favorites", "Xóa yêu thích", "Favoriten löschen")}</Button>}
          <Link href="/" className={buttonVariants({ variant: "secondary", size: "compact" })}>{tr("Browse tools", "Khám phá công cụ", "Werkzeuge durchsuchen")}</Link>
        </section>
      </Card>
      <Card className="space-y-3">
        <section aria-label={tr("Recent tools", "Công cụ gần đây", "Letzte Werkzeuge")} className="space-y-3">
          <h2 className="text-lg font-semibold">{tr("Recent tools", "Công cụ gần đây", "Letzte Werkzeuge")}</h2>
          {workspace.recent.length ? list(workspace.recent, false) : <p className="text-sm text-muted-foreground">{tr("No recent tools saved.", "Chưa lưu công cụ gần đây.", "Keine letzten Werkzeuge gespeichert.")}</p>}
        </section>
      </Card>
    </div>
    <Card className="space-y-3">
      <section aria-label={tr("Saved workflow presets", "Preset quy trình đã lưu", "Gespeicherte Workflow-Voreinstellungen")} className="space-y-3">
        <h2 className="text-lg font-semibold">{tr("Saved workflow presets", "Preset quy trình đã lưu", "Gespeicherte Workflow-Voreinstellungen")}</h2>
        <p className="text-sm text-body">{tr("Save and load any of three slots in Image Workflow. Slot 1 is the existing workflow preset.", "Lưu và tải tối đa ba bộ thiết lập trong Quy trình xử lý ảnh. Ô 1 tương ứng với bộ thiết lập mặc định hiện có.", "Drei Speicherplätze in Bild-Workflow speichern und laden. Platz 1 ist die vorhandene Voreinstellung.")}</p>
        {PRESET_SLOTS.map((slot, index) => <div key={slot} className="flex flex-wrap items-center justify-between gap-2 rounded-ui-md border border-border p-3">
          <div><p className="font-medium">{tr("Preset", "Preset", "Voreinstellung")} {index + 1}</p>
            <p className="text-sm text-muted-foreground">{presets[index] ? presets[index]!.length + " " + tr("steps", "bước", "Schritte") : tr("Empty", "Trống", "Leer")}</p></div>
          <Button variant="secondary" size="compact" disabled={!presets[index]} onClick={() => {
            try { deletePresetSlot(slot); setPresets(PRESET_SLOTS.map(readPresetSlot)); setError(""); }
            catch { setError(tr("Could not delete preset.", "Không thể xóa preset.", "Voreinstellung konnte nicht gelöscht werden.")); }
          }}>{tr("Delete preset", "Xóa preset", "Voreinstellung löschen")} {index + 1}</Button>
        </div>)}
        <Link href="/image-workflow" className={buttonVariants({ variant: "secondary", size: "compact" })}>{tr("Open Image Workflow", "Mở quy trình xử lý ảnh", "Bild-Workflow öffnen")}</Link>
      </section>
    </Card>
    {error && <ToolFeedback tone="error">{error}</ToolFeedback>}
    <Card className="space-y-3">
      <section aria-label={tr("Processing activity", "Hoạt động xử lý", "Verarbeitungsaktivität")} className="space-y-3">
        <h2 className="text-lg font-semibold">{tr("Processing activity", "Hoạt động xử lý", "Verarbeitungsaktivität")}</h2>
        <p className="text-sm text-body">{tr("Up to 30 recent completed operations within 30 days. This records status only and does not store your files or download history.", "Lưu tối đa 30 hoạt động xử lý gần nhất trong 30 ngày. Mục này chỉ ghi nhận trạng thái, không lưu tệp ảnh hay khôi phục dữ liệu đã tải.", "Bis zu 30 abgeschlossene Vorgänge innerhalb von 30 Tagen. Gespeichert wird nur der Status, keine Dateien oder Download-Verläufe.")}</p>
        {workspace.history.length ? <ol className="space-y-2">{workspace.history.map((entry, index) => <li key={index} className="rounded-ui-md border border-border p-3 text-sm">
          <p className="font-medium">{operations[entry.operation]} · {statuses[entry.status]}</p>
          <p className="text-muted-foreground"><time dateTime={new Date(entry.at).toISOString()}>{new Date(entry.at).toLocaleString(locale)}</time></p>
        </li>)}</ol> : <p className="text-sm text-muted-foreground">{tr("No activity saved.", "Chưa lưu hoạt động.", "Keine Aktivitäten gespeichert.")}</p>}
      </section>
    </Card>
  </div>;
}
