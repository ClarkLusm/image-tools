"use client";

import { useDraftHistory } from "@/app/components/shared/use-draft-history";
import { useLocale } from "next-intl";
import { Lock, Unlock } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { Input } from "@/app/components/ui/input";
import { ImageEditorWorkspace, EditorDimensions } from "@/app/components/shared/image-editor-workspace";
import { useEditorSession } from "@/app/components/shared/use-editor-session";
import { validDimensions, outputExtension } from "@/app/components/shared/editor-geometry";
import { useImageWorker } from "@/hooks/use-image-worker";
import { pickText } from "@/lib/localized-text";

export default function ResizeImageClient() {
  const locale = useLocale();
  const editor = useEditorSession(
    pickText(locale, { en: "This image could not be opened. Select another image.", vi: "Không thể mở ảnh này. Hãy chọn ảnh khác.", de: "Dieses Bild konnte nicht geöffnet werden. Wähle ein anderes Bild." }),
    pickText(locale, { en: "Resize failed. Try smaller dimensions.", vi: "Đổi kích thước thất bại. Hãy thử kích thước nhỏ hơn.", de: "Größenänderung fehlgeschlagen. Versuche kleinere Abmessungen." }),
  );
  const { processImage } = useImageWorker();
  const edits = useDraftHistory<{ draft: { width: string; height: string } | null; locked: boolean }>({ draft: null, locked: true });
  const { draft, locked } = edits.value;
  const original = editor.source?.dimensions;
  const width = draft?.width ?? (original ? String(original.width) : "");
  const height = draft?.height ?? (original ? String(original.height) : "");
  const valid = validDimensions(Number(width), Number(height));
  const ratio = original ? original.width / original.height : 1;
  const change = (axis: "width" | "height", value: string) => {
    const next = { width, height, [axis]: value };
    if (locked && Number.isSafeInteger(Number(value)) && Number(value) > 0) {
      if (axis === "width") next.height = String(Math.max(1, Math.round(Number(value) / ratio)));
      else next.width = String(Math.max(1, Math.round(Number(value) * ratio)));
    }
    edits.update(current => ({ ...current, draft: next }), axis);
  };
  const widthLabel = pickText(locale, { en: "Width", vi: "Chiều rộng", de: "Breite" });
  const heightLabel = pickText(locale, { en: "Height", vi: "Chiều cao", de: "Höhe" });
  const lockLabel = pickText(locale, { en: "Lock aspect ratio", vi: "Khóa tỷ lệ", de: "Seitenverhältnis sperren" });
  return <ImageEditorWorkspace {...editor} draftControls={edits}
    onSelect={(file) => { if (editor.select(file)) edits.reset({ draft: null, locked: true }) }}
    onEdit={editor.edit} onReset={() => { editor.reset(); edits.reset({ draft: null, locked: true }); }}
    resetLabel={pickText(locale, { en: "Resize Another", vi: "Đổi ảnh khác", de: "Weiteres Bild anpassen" })}
    settings={<>
      <h2 className="text-base font-semibold">{pickText(locale, { en: "Dimensions (Pixels)", vi: "Kích thước (pixel)", de: "Abmessungen (Pixel)" })}</h2>
      <div className="grid grid-cols-2 gap-3">
        <label className="min-w-0 space-y-1 text-sm font-medium">{widthLabel}<Input type="number" min={1} step={1} value={width} disabled={editor.busy || !original} aria-invalid={Boolean(original) && !validDimensions(Number(width), 1)} onBlur={edits.finish} onChange={(e) => change("width", e.target.value)} /></label>
        <label className="min-w-0 space-y-1 text-sm font-medium">{heightLabel}<Input type="number" min={1} step={1} value={height} disabled={editor.busy || !original} aria-invalid={Boolean(original) && !validDimensions(1, Number(height))} onBlur={edits.finish} onChange={(e) => change("height", e.target.value)} /></label>
      </div>
      <Button variant="secondary" className="w-full" aria-pressed={locked} disabled={editor.busy || !original} onClick={() => {
        edits.update(current => ({ locked: !locked, draft: !locked && valid ? { width, height: String(Math.max(1, Math.round(Number(width) / ratio))) } : current.draft }));
      }}>{locked ? <Lock aria-hidden="true" className="size-4" /> : <Unlock aria-hidden="true" className="size-4" />}{lockLabel}</Button>
      <fieldset disabled={editor.busy || !original} className="space-y-2">
        <legend className="text-sm font-medium">{pickText(locale, { en: "Scale from original", vi: "Tỷ lệ so với ảnh gốc", de: "Skalierung vom Original" })}</legend>
        <div className="grid grid-cols-4 gap-1">
          {[25, 50, 75, 100].map((percent) => <Button key={percent} variant="secondary" size="compact" className="px-1" onClick={() => original && edits.update(current => ({ ...current, draft: { width: String(Math.max(1, Math.round(original.width * percent / 100))), height: String(Math.max(1, Math.round(original.height * percent / 100))) } }))}>{percent}%</Button>)}
        </div>
      </fieldset>
      {valid && <EditorDimensions label={pickText(locale, { en: "Output size", vi: "Kích thước đầu ra", de: "Ausgabegröße" })} size={{ width: Number(width), height: Number(height) }} />}
    </>}
    actions={<>
      <Button variant="secondary" disabled={!original || editor.busy} onClick={() => edits.update(() => ({ draft: null, locked: true }))}>{pickText(locale, { en: "Reset dimensions", vi: "Đặt lại kích thước", de: "Abmessungen zurücksetzen" })}</Button>
      <Button disabled={!valid || !original} loading={editor.busy} onClick={() => void editor.run(async (file) => {
        const dimensions = { width: Number(width), height: Number(height) };
        const blob = await processImage("resize", file, { ...dimensions, mimeType: file.type || "image/jpeg" });
        return blob ? { blob, dimensions, filename: `${file.name.replace(/\.[^/.]+$/, "")}_${dimensions.width}x${dimensions.height}.${outputExtension(blob.type)}` } : null;
      })}>{pickText(locale, { en: "Resize Image", vi: "Đổi kích thước ảnh", de: "Größe ändern" })}</Button>
    </>} />;
}
