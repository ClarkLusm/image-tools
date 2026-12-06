"use client";

import { useDraftHistory } from "@/app/components/shared/use-draft-history";
import { useLocale } from "next-intl";
import { Button } from "@/app/components/ui/button";
import { Slider } from "@/app/components/ui/slider";
import { ImageComparisonWorkspace } from "@/app/components/shared/image-comparison-workspace";
import { useEditorSession } from "@/app/components/shared/use-editor-session";
import { useImageWorker } from "@/hooks/use-image-worker";
import { loadImage } from "@/lib/image-utils";
import { pickText } from "@/lib/localized-text";

export default function RemoveBackgroundClient() {
  const locale = useLocale();
  const edits = useDraftHistory({ threshold: 44, softness: 18 });
  const { threshold, softness } = edits.value;
  const { processImage } = useImageWorker();
  const editor = useEditorSession(
    pickText(locale, { en: "This image could not be opened.", vi: "Không thể mở ảnh này.", de: "Dieses Bild konnte nicht geöffnet werden." }),
    pickText(locale, { en: "Background removal failed. Try again.", vi: "Xóa nền thất bại. Hãy thử lại.", de: "Hintergrundentfernung fehlgeschlagen. Versuche es erneut." }),
  );
  const thresholdLabel = pickText(locale, { en: "Threshold", vi: "Ngưỡng nhận diện", de: "Schwellenwert" });
  const softnessLabel = pickText(locale, { en: "Edge Softness", vi: "Độ mềm viền", de: "Kantenweichheit" });
  return <ImageComparisonWorkspace {...editor} draftControls={edits} processingLocation="local"
    onSelect={file => { if (editor.select(file)) edits.reset({ threshold, softness }); }} onReset={() => { editor.reset(); edits.reset({ threshold: 44, softness: 18 }); }}
    downloadLabel={pickText(locale, { en: "Download PNG", vi: "Tải PNG xuống", de: "PNG herunterladen" })}
    settings={<>
      <h2 className="text-base font-semibold">{pickText(locale, { en: "Background Detection", vi: "Nhận diện nền", de: "Hintergrunderkennung" })}</h2>
      <p className="text-xs text-muted-foreground">{pickText(locale, {
        en: "Color-based removal works best with simple backgrounds. All processing stays on your device.",
        vi: "Xóa nền theo màu phù hợp nhất với nền đơn giản. Mọi xử lý diễn ra trên thiết bị của bạn.",
        de: "Die farbbasierte Entfernung funktioniert am besten bei einfachen Hintergründen. Die Verarbeitung bleibt auf deinem Gerät.",
      })}</p>
      <div>
        <label htmlFor="background-threshold" className="text-sm font-medium">{thresholdLabel}</label>
        <span aria-hidden="true" className="float-right text-sm tabular-nums text-primary">{threshold}</span>
        <Slider id="background-threshold" min={8} max={120} step={1} value={threshold} disabled={editor.busy} onBlur={edits.finish} onPointerUp={edits.finish} onKeyUp={edits.finish} onChange={(event) => { const threshold = Number(event.target.value); edits.update(current => ({ ...current, threshold }), "threshold"); }} />
      </div>
      <div>
        <label htmlFor="background-softness" className="text-sm font-medium">{softnessLabel}</label>
        <span aria-hidden="true" className="float-right text-sm tabular-nums text-primary">{softness}</span>
        <Slider id="background-softness" min={0} max={60} step={1} value={softness} disabled={editor.busy} onBlur={edits.finish} onPointerUp={edits.finish} onKeyUp={edits.finish} onChange={(event) => { const softness = Number(event.target.value); edits.update(current => ({ ...current, softness }), "softness"); }} />
      </div>
      <Button variant="secondary" className="w-full" disabled={editor.busy} onClick={() => edits.update(() => ({ threshold: 44, softness: 18 }))}>{pickText(locale, { en: "Reset settings", vi: "Đặt lại thiết lập", de: "Einstellungen zurücksetzen" })}</Button>
    </>}
    actions={<Button variant={editor.result ? "secondary" : "primary"} disabled={!editor.source?.dimensions} loading={editor.busy} onClick={() => void editor.run(async (file) => {
      const blob = await processImage("remove-background", file, { background: { threshold, softness } });
      if (!blob) return null;
      const image = await loadImage(blob);
      return { blob, dimensions: { width: image.naturalWidth, height: image.naturalHeight },
        filename: file.name.replace(/\.[^/.]+$/, "") + "_no-bg.png",
        note: `${thresholdLabel}: ${threshold} · ${softnessLabel}: ${softness}` };
    })}>{editor.result ? pickText(locale, { en: "Apply settings", vi: "Áp dụng thiết lập", de: "Einstellungen anwenden" }) : pickText(locale, { en: "Remove Background", vi: "Xóa nền", de: "Hintergrund entfernen" })}</Button>} />;
}
