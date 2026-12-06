"use client";

import { useState } from "react";
import { useLocale } from "next-intl";
import { Button } from "@/app/components/ui/button";
import { Select } from "@/app/components/ui/input";
import { pickText } from "@/lib/localized-text";
import { canReencode, type ExportFormat } from "@/lib/editor-export-format";
import type { EditorResult } from "./use-editor-session";

export type ConvertExport = (mime: ExportFormat, failureMessage: string) => Promise<void>;

export function ExportFormatSettings({ result, busy, convert }: { result: EditorResult; busy: boolean; convert: ConvertExport }) {
  const locale = useLocale();
  const tr = (en: string, vi: string, de: string) => pickText(locale, { en, vi, de });
  const [format, setFormat] = useState<ExportFormat | "">("");
  const allowed = canReencode(result.dimensions.width, result.dimensions.height);
  return <section aria-label={tr("Export format", "Định dạng xuất", "Ausgabeformat")} className="min-w-0 space-y-2">
    <label className="block space-y-1 text-sm font-medium">
      {tr("Output format", "Định dạng đầu ra", "Ausgabeformat")}
      <Select disabled={busy || !allowed} value={format} onChange={event => setFormat(event.target.value as ExportFormat | "")}>
        <option value="">{tr("Keep current format", "Giữ định dạng hiện tại", "Aktuelles Format behalten")}</option>
        <option value="image/jpeg">JPG</option>
        <option value="image/png">PNG</option>
        <option value="image/webp">WebP</option>
      </Select>
    </label>
    <p className="text-xs text-muted-foreground">{allowed ? tr("Convert the current result locally. JPG uses a white background; JPG and WebP are re-encoded at 92% quality. The previous result stays in session history.", "Chuyển định dạng kết quả hiện tại ngay trên thiết bị. JPG dùng nền trắng; JPG và WebP mã hóa lại ở chất lượng 92%. Kết quả trước được giữ trong lịch sử phiên.", "Das aktuelle Ergebnis lokal konvertieren. JPG nutzt einen weißen Hintergrund; JPG und WebP werden mit 92 % Qualität neu kodiert. Das vorherige Ergebnis bleibt im Sitzungsverlauf.") : tr("Format conversion is limited to 16 Mi pixels and 8192 pixels per side. Download the current result instead.", "Chuyển định dạng giới hạn 16 Mi pixel và 8192 pixel mỗi chiều. Bạn vẫn có thể tải kết quả hiện tại.", "Die Formatkonvertierung ist auf 16 Mi Pixel und 8192 Pixel je Seite begrenzt. Lade stattdessen das aktuelle Ergebnis herunter.")}</p>
    <Button variant="secondary" size="compact" disabled={!allowed || !format || result.blob.type === format || busy}
      onClick={() => { if (format) void convert(format, tr("Could not convert the result to this format. The previous result is unchanged.", "Không chuyển được kết quả sang định dạng này. Kết quả trước không thay đổi.", "Das Ergebnis konnte nicht in dieses Format konvertiert werden. Das vorherige Ergebnis bleibt unverändert.")); }}>
      {tr("Convert result", "Chuyển định dạng kết quả", "Ergebnis konvertieren")}
    </Button>
  </section>;
}
