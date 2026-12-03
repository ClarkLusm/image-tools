"use client";

import { useLocale } from "next-intl";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { ImageEditorWorkspace } from "@/app/components/shared/image-editor-workspace";
import { useEditorSession } from "@/app/components/shared/use-editor-session";
import { outputExtension } from "@/app/components/shared/editor-geometry";
import { useImageWorker } from "@/hooks/use-image-worker";
import { loadImage } from "@/lib/image-utils";
import { pickText } from "@/lib/localized-text";

const ACCEPT = { "image/jpeg": [".jpg", ".jpeg"], "image/png": [".png"], "image/webp": [".webp"] };

export default function RemoveMetadataClient() {
  const locale = useLocale();
  const { processImage } = useImageWorker();
  const editor = useEditorSession(
    pickText(locale, { en: "This image could not be opened.", vi: "Không thể mở ảnh này.", de: "Dieses Bild konnte nicht geöffnet werden." }),
    pickText(locale, { en: "Metadata removal failed. Try again.", vi: "Xóa metadata thất bại. Hãy thử lại.", de: "Metadaten konnten nicht entfernt werden. Versuche es erneut." }),
  );
  const explanation = pickText(locale, {
    en: "The browser re-encodes the pixels into a new image, stripping embedded metadata such as EXIF. The original file is unchanged.",
    vi: "Trình duyệt mã hóa lại pixel thành ảnh mới, loại bỏ metadata nhúng như EXIF. Tệp gốc không thay đổi.",
    de: "Der Browser kodiert die Pixel in ein neues Bild und entfernt eingebettete Metadaten wie EXIF. Die Originaldatei bleibt unverändert.",
  });
  const limitation = pickText(locale, {
    en: "The exported image may still contain information visible in its pixels. Re-encoding can change file size and quality.",
    vi: "Ảnh xuất vẫn có thể chứa thông tin nhìn thấy trong pixel. Việc mã hóa lại có thể thay đổi dung lượng và chất lượng.",
    de: "Das exportierte Bild kann weiterhin sichtbare Informationen in den Pixeln enthalten. Die erneute Kodierung kann Dateigröße und Qualität verändern.",
  });
  return <ImageEditorWorkspace {...editor} accept={ACCEPT}
    onSelect={editor.select} onEdit={editor.edit} onReset={editor.reset}
    downloadLabel={pickText(locale, { en: "Download cleaned image", vi: "Tải ảnh đã làm sạch", de: "Bereinigtes Bild herunterladen" })}
    resetLabel={pickText(locale, { en: "Clean Another", vi: "Làm sạch ảnh khác", de: "Weiteres Bild bereinigen" })}
    settings={<>
      <h2 className="flex items-center gap-2 text-base font-semibold"><ShieldCheck aria-hidden="true" className="size-5 shrink-0 text-primary" />
        {pickText(locale, { en: "Ready to Clean", vi: "Sẵn sàng làm sạch", de: "Bereit zur Bereinigung" })}
      </h2>
      <p className="text-sm leading-relaxed text-body">{explanation}</p>
      <p className="text-xs leading-relaxed text-muted-foreground">{limitation}</p>
    </>}
    actions={<Button disabled={!editor.source?.dimensions} loading={editor.busy} onClick={() => void editor.run(async (file) => {
      const blob = await processImage("remove-metadata", file, { mimeType: file.type || "image/jpeg" });
      if (!blob) return null;
      const image = await loadImage(blob);
      return { blob, dimensions: { width: image.naturalWidth, height: image.naturalHeight },
        filename: `${file.name.replace(/\.[^/.]+$/, "")}_clean.${outputExtension(blob.type)}`, note: limitation };
    })}>{pickText(locale, { en: "Remove All Metadata", vi: "Xóa toàn bộ metadata", de: "Alle Metadaten entfernen" })}</Button>} />;
}
