"use client";

import { useDraftHistory } from "@/app/components/shared/use-draft-history";
import { useLocale } from "next-intl";
import type { PercentCrop } from "react-image-crop";
import { Button } from "@/app/components/ui/button";
import { Select } from "@/app/components/ui/input";
import { CropCanvas, EditorDimensions, ImageEditorWorkspace } from "@/app/components/shared/image-editor-workspace";
import { centeredPercentCrop, toSourceCrop, outputExtension } from "@/app/components/shared/editor-geometry";
import { useEditorSession } from "@/app/components/shared/use-editor-session";
import { useImageWorker } from "@/hooks/use-image-worker";
import { pickText } from "@/lib/localized-text";

export type ResizePreset = { label: string; width: number; height: number; description?: string };
type SocialResizeClientProps = {
  presets: ResizePreset[]; defaultPresetIndex?: number; outputFormat?: "original" | "jpeg" | "png";
  instagramOptimization?: boolean; presetPicker?: "select" | "cards";
};
const ACCEPT = { "image/*": [".jpg", ".jpeg", ".png", ".webp"] };

export default function SocialResizeClient({ presets, defaultPresetIndex = 0, outputFormat = "original",
  instagramOptimization = false, presetPicker = "cards" }: SocialResizeClientProps) {
  const locale = useLocale();
  const editor = useEditorSession(
    pickText(locale, { en: "This image could not be opened.", vi: "Không thể mở ảnh này.", de: "Dieses Bild konnte nicht geöffnet werden." }),
    pickText(locale, { en: "Resize failed. Try again.", vi: "Đổi kích thước thất bại. Hãy thử lại.", de: "Größenänderung fehlgeschlagen. Versuche es erneut." }),
  );
  const { processImage } = useImageWorker();
  const edits = useDraftHistory<{ index: number; autoOptimize: boolean; selection?: PercentCrop }>({ index: defaultPresetIndex, autoOptimize: instagramOptimization });
  const { index, autoOptimize, selection } = edits.value;
  const preset = presets[Math.max(0, Math.min(index, presets.length - 1))];
  const aspect = preset ? preset.width / preset.height : 1;
  const size = editor.source?.dimensions ?? null;
  const crop = selection ?? (size ? centeredPercentCrop(size, aspect) : undefined);
  const pixels = toSourceCrop(crop, size);
  const changePreset = (value: number) => edits.update(current => ({ ...current, index: value, selection: undefined }));
  const presetLabel = pickText(locale, { en: "Choose Format", vi: "Chọn định dạng", de: "Format wählen" });
  return <ImageEditorWorkspace {...editor} draftControls={edits} interactive accept={ACCEPT}
    onSelect={(file) => { if (editor.select(file)) edits.reset({ index, autoOptimize }); }}
    onEdit={editor.edit} onReset={() => { editor.reset(); edits.reset({ index, autoOptimize }); }}
    resetLabel={pickText(locale, { en: "Resize Another", vi: "Đổi ảnh khác", de: "Weiteres Bild anpassen" })}
    canvas={editor.source && size && preset ? <CropCanvas url={editor.source.url} crop={crop} onChange={selection => edits.update(current => ({ ...current, selection }), "crop")} onComplete={edits.finish} aspect={aspect} disabled={editor.busy}
      label={pickText(locale, { en: "Crop preview", vi: "Xem trước vùng cắt", de: "Zuschnittvorschau" })} /> : undefined}
    settings={<>
      <h2 className="text-base font-semibold">{presetLabel}</h2>
      {presetPicker === "select" ? (
        <Select aria-label={presetLabel} value={index} disabled={editor.busy} onChange={(event) => changePreset(Number(event.target.value))}>
          {presets.map((item, i) => <option key={i} value={i}>{item.label} — {item.width} × {item.height}</option>)}
        </Select>
      ) : <div className="grid grid-cols-2 gap-2">
        {presets.map((item, i) => <Button key={i} variant={i === index ? "primary" : "secondary"} aria-pressed={i === index} disabled={editor.busy}
          onClick={() => changePreset(i)} className="h-auto min-w-0 flex-col gap-1 px-2 py-3 text-center">
          <span aria-hidden="true" className="block max-w-10 max-h-10 rounded-sm border border-current" style={{ width: Math.min(36, 36 * item.width/item.height), height: Math.min(36, 36 * item.height/item.width) }} />
          <span className="break-words">{item.label}</span><span className="text-xs font-normal">{item.width} × {item.height}</span>
        </Button>)}
      </div>}
      {preset?.description && <p className="text-xs text-muted-foreground">{preset.description}</p>}
      {preset && <EditorDimensions label={pickText(locale, { en: "Output size", vi: "Kích thước đầu ra", de: "Ausgabegröße" })} size={preset} />}
      {pixels && <EditorDimensions label={pickText(locale, { en: "Crop area", vi: "Vùng cắt", de: "Zuschnittbereich" })} size={pixels} />}
      {instagramOptimization && <label className="flex min-h-11 items-start gap-3 rounded-ui-md border border-border p-3 text-sm">
        <input type="checkbox" checked={autoOptimize} disabled={editor.busy} onChange={(event) => { const autoOptimize = event.target.checked; edits.update(current => ({ ...current, autoOptimize })); }} className="mt-1 size-4 shrink-0 accent-primary" />
        <span><span className="font-medium">{pickText(locale, { en: "Instagram Optimization Engine", vi: "Bộ tối ưu Instagram", de: "Instagram-Optimierung" })}</span>
        <span className="mt-1 block text-xs text-muted-foreground">{pickText(locale, { en: "Export JPEG with quality tuning after crop and resize.", vi: "Xuất JPEG với tinh chỉnh chất lượng sau khi cắt và đổi kích thước.", de: "JPEG nach Zuschnitt und Skalierung mit angepasster Qualität exportieren." })}</span></span>
      </label>}
    </>}
    actions={<>
      <Button variant="secondary" disabled={!size || editor.busy} onClick={() => edits.update(current => ({ ...current, selection: undefined }))}>{pickText(locale, { en: "Reset Crop", vi: "Đặt lại vùng cắt", de: "Zuschnitt zurücksetzen" })}</Button>
      <Button disabled={!pixels || !preset} loading={editor.busy} onClick={() => {
        if (!pixels || !preset) return;
        void editor.run(async (file) => {
          const mimeType = outputFormat === "jpeg" ? "image/jpeg" : outputFormat === "png" ? "image/png" : file.type || "image/jpeg";
          const cropped = await processImage("crop", file, { crop: pixels, mimeType: file.type || "image/png", fillWhite: file.type === "image/jpeg" });
          if (!cropped) return null;
          const resized = await processImage("resize", new File([cropped], file.name, { type: cropped.type || file.type || "image/png" }), {
            width: preset.width, height: preset.height, mimeType, fillWhite: mimeType === "image/jpeg",
          });
          if (!resized) return null;
          let blob = resized;
          let note: string | undefined;
          if (instagramOptimization && autoOptimize) {
            const optimized = await processImage("convert-to-jpg", new File([resized], file.name, { type: resized.type || mimeType }), { quality: 0.88, fillWhite: true });
            if (optimized) {
              blob = optimized;
              if (optimized.size > 1200 * 1024) {
                const second = await processImage("convert-to-jpg", new File([optimized], file.name, { type: "image/jpeg" }), { quality: 0.82, fillWhite: true });
                if (second) blob = second;
              }
              note = pickText(locale, { en: "Instagram JPEG optimization applied.", vi: "Đã áp dụng tối ưu JPEG cho Instagram.", de: "Instagram-JPEG-Optimierung angewendet." });
            } else {
              note = pickText(locale, { en: "Resize complete; optional JPEG optimization failed. The resized output is available.", vi: "Đã đổi kích thước; tối ưu JPEG tùy chọn thất bại. Có thể tải ảnh đã đổi kích thước.", de: "Skalierung fertig; optionale JPEG-Optimierung fehlgeschlagen. Die skalierte Ausgabe ist verfügbar." });
            }
          }
          return { blob, dimensions: { width: preset.width, height: preset.height }, note, filename: `${file.name.replace(/\.[^/.]+$/, "")}_${preset.width}x${preset.height}.${outputExtension(blob.type)}` };
        });
      }}>{pickText(locale, { en: "Resize Image", vi: "Đổi kích thước ảnh", de: "Größe ändern" })}</Button>
    </>} />;
}
