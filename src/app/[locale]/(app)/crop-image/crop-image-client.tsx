"use client";

import { useDraftHistory } from "@/app/components/shared/use-draft-history";
import { useLocale } from "next-intl";
import type { PercentCrop } from "react-image-crop";
import { Button } from "@/app/components/ui/button";
import { CropCanvas, EditorDimensions, ImageEditorWorkspace } from "@/app/components/shared/image-editor-workspace";
import { centeredPercentCrop, toSourceCrop, outputExtension } from "@/app/components/shared/editor-geometry";
import { useEditorSession } from "@/app/components/shared/use-editor-session";
import { useImageWorker } from "@/hooks/use-image-worker";
import { pickText } from "@/lib/localized-text";

const RATIOS = [{ label: "Free", value: 0 }, { label: "1:1", value: 1 }, { label: "4:5", value: 4/5 }, { label: "16:9", value: 16/9 }, { label: "9:16", value: 9/16 }];
const ACCEPT = { "image/*": [".jpg", ".jpeg", ".png", ".webp"] };

export default function CropImageClient() {
  const locale = useLocale();
  const editor = useEditorSession(
    pickText(locale, { en: "This image could not be opened.", vi: "Không thể mở ảnh này.", de: "Dieses Bild konnte nicht geöffnet werden." }),
    pickText(locale, { en: "Crop failed. Try again.", vi: "Cắt ảnh thất bại. Hãy thử lại.", de: "Zuschnitt fehlgeschlagen. Versuche es erneut." }),
  );
  const { processImage } = useImageWorker();
  const edits = useDraftHistory<{ aspect: number; selection?: PercentCrop }>({ aspect: 0 });
  const { aspect, selection } = edits.value;
  const size = editor.source?.dimensions ?? null;
  const crop = selection ?? (size ? centeredPercentCrop(size, aspect) : undefined);
  const pixels = toSourceCrop(crop, size);
  return <ImageEditorWorkspace {...editor} draftControls={edits} interactive accept={ACCEPT}
    onSelect={(file) => { if (editor.select(file)) edits.reset({ aspect }); }}
    onEdit={editor.edit} onReset={() => { editor.reset(); edits.reset({ aspect: 0 }); }}
    downloadLabel={pickText(locale, { en: "Download Cropped Image", vi: "Tải ảnh đã cắt", de: "Zugeschnittenes Bild herunterladen" })}
    editLabel={pickText(locale, { en: "Adjust Crop Again", vi: "Chỉnh lại vùng cắt", de: "Zuschnitt erneut anpassen" })}
    resetLabel={pickText(locale, { en: "Crop Another", vi: "Cắt ảnh khác", de: "Weiteres Bild zuschneiden" })}
    canvas={editor.source && size ? <CropCanvas url={editor.source.url} crop={crop} onChange={selection => edits.update(current => ({ ...current, selection }), "crop")} onComplete={edits.finish} aspect={aspect} disabled={editor.busy}
      label={pickText(locale, { en: "Crop preview", vi: "Xem trước vùng cắt", de: "Zuschnittvorschau" })} /> : undefined}
    settings={<>
      <h2 className="text-base font-semibold">{pickText(locale, { en: "Crop Settings", vi: "Cài đặt cắt ảnh", de: "Zuschnitteinstellungen" })}</h2>
      <fieldset disabled={editor.busy || !size} className="space-y-2">
        <legend className="text-sm font-medium">{pickText(locale, { en: "Aspect Ratio", vi: "Tỷ lệ khung hình", de: "Seitenverhältnis" })}</legend>
        <div className="grid grid-cols-2 gap-2">
          {RATIOS.map((option) => <Button key={option.label} variant={aspect === option.value ? "primary" : "secondary"} size="compact" aria-pressed={aspect === option.value}
            onClick={() => edits.update(() => ({ aspect: option.value }))}>{option.value ? option.label : pickText(locale, { en: "Free", vi: "Tự do", de: "Frei" })}</Button>)}
        </div>
      </fieldset>
      {pixels && <EditorDimensions label={pickText(locale, { en: "Crop area", vi: "Vùng cắt", de: "Zuschnittbereich" })} size={pixels} />}
      <p className="text-xs text-muted-foreground">{pickText(locale, { en: "Drag the crop frame or use its keyboard controls to adjust the selected area.", vi: "Kéo khung cắt hoặc dùng bàn phím để điều chỉnh vùng chọn.", de: "Ziehe den Zuschnittrahmen oder passe ihn per Tastatur an." })}</p>
    </>}
    actions={<>
      <Button variant="secondary" disabled={!size || editor.busy} onClick={() => edits.update(current => ({ ...current, selection: undefined }))}>{pickText(locale, { en: "Reset Crop", vi: "Đặt lại vùng cắt", de: "Zuschnitt zurücksetzen" })}</Button>
      <Button disabled={!pixels} loading={editor.busy} onClick={() => {
        if (!pixels) return;
        void editor.run(async (file) => {
          const blob = await processImage("crop", file, { crop: pixels, mimeType: file.type || "image/png" });
          return blob ? { blob, dimensions: pixels, filename: `${file.name.replace(/\.[^/.]+$/, "")}_crop.${outputExtension(blob.type)}` } : null;
        });
      }}>{pickText(locale, { en: "Crop Image", vi: "Cắt ảnh", de: "Bild zuschneiden" })}</Button>
    </>} />;
}
