"use client";

import { useEffect, useState } from "react";
import { useLocale } from "next-intl";
import { Button } from "@/app/components/ui/button";
import { ImageEditorWorkspace } from "@/app/components/shared/image-editor-workspace";
import { useEditorSession } from "@/app/components/shared/use-editor-session";
import { outputExtension } from "@/app/components/shared/editor-geometry";
import { useImageWorker } from "@/hooks/use-image-worker";
import { loadImage } from "@/lib/image-utils";
import { pickText } from "@/lib/localized-text";
import {
  inspectImageMetadata,
  type ExifInspectionResult,
} from "@/app/lib/exif-inspector";
import { ExifInspectionPanel } from "./exif-inspection-panel";

const ACCEPT = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
};

export default function RemoveMetadataClient() {
  const locale = useLocale();
  const { processImage } = useImageWorker();
  const editor = useEditorSession(
    pickText(locale, {
      en: "This image could not be opened.",
      vi: "Không thể mở ảnh này.",
      de: "Dieses Bild konnte nicht geöffnet werden.",
    }),
    pickText(locale, {
      en: "Metadata removal failed. Try again.",
      vi: "Xóa metadata thất bại. Hãy thử lại.",
      de: "Metadaten konnten nicht entfernt werden. Versuche es erneut.",
    }),
  );

  const [scanState, setScanState] = useState<{
    file: File;
    result: ExifInspectionResult | null;
  } | null>(null);

  const activeFile = editor.source?.dimensions ? editor.source.file : null;

  useEffect(() => {
    if (!activeFile) return;
    let cancelled = false;
    void activeFile
      .arrayBuffer()
      .then((buffer) => {
        if (cancelled) return;
        setScanState({ file: activeFile, result: inspectImageMetadata(buffer) });
      })
      .catch(() => {
        if (cancelled) return;
        setScanState({ file: activeFile, result: null });
      });
    return () => {
      cancelled = true;
    };
  }, [activeFile]);

  const scanning = Boolean(activeFile && scanState?.file !== activeFile);
  const inspection =
    activeFile && scanState?.file === activeFile ? scanState.result : null;

  const explanation = pickText(locale, {
    en: "The browser re-encodes the pixels into a new image, stripping embedded metadata such as EXIF and GPS. The original file is unchanged.",
    vi: "Trình duyệt mã hóa lại pixel thành ảnh mới, loại bỏ metadata nhúng như EXIF và GPS. Tệp gốc không thay đổi.",
    de: "Der Browser kodiert die Pixel in ein neues Bild und entfernt eingebettete Metadaten wie EXIF und GPS. Die Originaldatei bleibt unverändert.",
  });
  const limitation = pickText(locale, {
    en: "The exported image may still contain information visible in its pixels. Re-encoding can change file size and quality.",
    vi: "Ảnh xuất vẫn có thể chứa thông tin nhìn thấy trong pixel. Việc mã hóa lại có thể thay đổi dung lượng và chất lượng.",
    de: "Das exportierte Bild kann weiterhin sichtbare Informationen in den Pixeln enthalten. Die erneute Kodierung kann Dateigröße und Qualität verändern.",
  });

  function buildVerificationNote(
    before: ExifInspectionResult | null,
    after: ExifInspectionResult,
  ): string {
    if (!after.hasMetadata) {
      if (before?.gps) {
        return pickText(locale, {
          en: "Verified clean: GPS coordinates and EXIF metadata were stripped from the exported copy.",
          vi: "Đã xác minh sạch: Tọa độ GPS và toàn bộ metadata EXIF đã được xóa khỏi bản xuất.",
          de: "Geprüft sauber: GPS-Koordinaten und EXIF-Metadaten wurden aus der Exportdatei entfernt.",
        });
      }
      if (before?.hasMetadata) {
        return pickText(locale, {
          en: "Verified clean: 0 embedded metadata tags remain in the exported image.",
          vi: "Đã xác minh sạch: Không còn thẻ metadata nhúng nào trong ảnh xuất ra.",
          de: "Geprüft sauber: Keine eingebetteten Metadaten-Tags mehr in der Exportdatei.",
        });
      }
    }
    return limitation;
  }

  return (
    <ImageEditorWorkspace
      {...editor}
      accept={ACCEPT}
      onSelect={editor.select}
      onEdit={editor.edit}
      onReset={editor.reset}
      downloadLabel={pickText(locale, {
        en: "Download cleaned image",
        vi: "Tải ảnh đã làm sạch",
        de: "Bereinigtes Bild herunterladen",
      })}
      resetLabel={pickText(locale, {
        en: "Clean Another",
        vi: "Làm sạch ảnh khác",
        de: "Weiteres Bild bereinigen",
      })}
      settings={
        <ExifInspectionPanel
          locale={locale}
          inspection={inspection}
          scanning={scanning}
          explanation={explanation}
          limitation={limitation}
        />
      }
      actions={
        <Button
          disabled={!editor.source?.dimensions}
          loading={editor.busy}
          onClick={() =>
            void editor.run(async (file) => {
              const blob = await processImage("remove-metadata", file, {
                mimeType: file.type || "image/jpeg",
              });
              if (!blob) return null;
              const [image, outputBuffer] = await Promise.all([
                loadImage(blob),
                blob.arrayBuffer(),
              ]);
              const afterInspection = inspectImageMetadata(outputBuffer);
              return {
                blob,
                dimensions: {
                  width: image.naturalWidth,
                  height: image.naturalHeight,
                },
                filename: `${file.name.replace(/\.[^/.]+$/, "")}_clean.${outputExtension(blob.type)}`,
                note: buildVerificationNote(inspection, afterInspection),
              };
            })
          }
        >
          {pickText(locale, {
            en: "Remove All Metadata",
            vi: "Xóa toàn bộ metadata",
            de: "Alle Metadaten entfernen",
          })}
        </Button>
      }
    />
  );
}
