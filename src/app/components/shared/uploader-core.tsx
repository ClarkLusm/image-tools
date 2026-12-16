"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type ChangeEvent, type ReactNode } from "react";
import { useLocale } from "next-intl";
import { useDropzone, type FileRejection } from "react-dropzone";
import { UploadCloud, CheckCircle2, RefreshCcw, ShieldCheck } from "lucide-react";
import { formatBytes } from "@/lib/image-utils";
import { cn } from "@/lib/utils";
import { pickText } from "@/lib/localized-text";
import { Button } from "@/app/components/ui/button";
import { Card } from "@/app/components/ui/card";
import { ToolFeedback } from "./tool-feedback";
import { exceedsTotalSize, validatePastedFiles } from "./upload-validation";

export interface UploaderProps {
  onFileSelect: (file: File) => void;
  onFilesSelect?: (files: File[]) => void;
  accept?: Record<string, string[]>;
  maxSizeMB?: number;
  className?: string;
  isProcessing?: boolean;
  maxFiles?: number;
  aside?: ReactNode;
  asideClassName?: string;
  previewContent?: ReactNode;
  previewLabel?: string;
  interactivePreview?: boolean;
  maxTotal?: number;
  showSelectedPreview?: boolean;
  topRightAction?: ReactNode;
  processingLocation?: "local" | "server";
  selectButtonLabel?: string;
  compactButtonLabel?: string;
}

const DEFAULT_ACCEPT = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
  "image/gif": [".gif"],
};

// Prevent a pre-hydration click from reaching a picker without React handlers.
const subscribeHydration = () => () => undefined;
const clientReady = () => true;
const serverReady = () => false;

export function UploaderCore({
  onFileSelect, onFilesSelect, accept = DEFAULT_ACCEPT, maxSizeMB = 20,
  className, isProcessing = false, maxFiles = 1, aside, asideClassName,
  previewContent, previewLabel, interactivePreview = false, maxTotal = 0,
  showSelectedPreview = true, topRightAction, processingLocation,
  selectButtonLabel, compactButtonLabel,
}: UploaderProps) {
  const locale = useLocale();
  const helpId = useId();
  const nativeInput = useRef<HTMLInputElement>(null);
  const hydrated = useSyncExternalStore(subscribeHydration, clientReady, serverReady);
  const pickerDisabled = isProcessing || !hydrated;
  const [error, setError] = useState<string | null>(null);
  const [previews, setPreviews] = useState<{ url: string; name: string; size: number }[]>([]);
  const limit = maxFiles > 0 ? maxFiles : 0;
  const multiple = maxFiles !== 1;
  const hasPreview = showSelectedPreview && previews.length > 0;
  const hasAside = hasPreview && Boolean(aside);
  const formats = Array.from(new Set(Object.entries(accept).flatMap(([mime, extensions]) =>
    extensions.length ? extensions.map((ext) => ext.replace(/^\./, "").toUpperCase()) : [mime.toUpperCase()],
  ))).join(", ");

  useEffect(() => () => {
    previews.forEach(({ url }) => URL.revokeObjectURL(url));
  }, [previews]);

  function rejectionMessage(rejections: FileRejection[], hasAccepted: boolean) {
    const code = rejections[0]?.errors[0]?.code;
    if (code === "file-too-large") {
      return pickText(locale, {
        en: `Max ${maxSizeMB} MB per file. Choose a smaller image.`,
        vi: `Tối đa ${maxSizeMB} MB mỗi tệp. Hãy chọn ảnh nhỏ hơn.`,
        de: `Maximal ${maxSizeMB} MB pro Datei. Wähle ein kleineres Bild.`,
      });
    }
    if (code === "file-invalid-type") {
      return pickText(locale, {
        en: `Unsupported format. Use ${formats || "an image"}.`,
        vi: `Định dạng không hỗ trợ. Hãy dùng ${formats || "tệp ảnh"}.`,
        de: `Nicht unterstütztes Format. Verwende ${formats || "eine Bilddatei"}.`,
      });
    }
    if (code === "too-many-files") {
      return pickText(locale, {
        en: `Select no more than ${limit} files at once.`,
        vi: `Chỉ chọn tối đa ${limit} tệp mỗi lần.`,
        de: `Wähle höchstens ${limit} Dateien auf einmal.`,
      });
    }
    return pickText(locale, {
      en: hasAccepted ? "Some files could not be selected." : "Could not select the image. Try again.",
      vi: hasAccepted ? "Không thể chọn một số tệp." : "Không thể chọn ảnh. Hãy thử lại.",
      de: hasAccepted ? "Einige Dateien konnten nicht ausgewählt werden." : "Das Bild konnte nicht ausgewählt werden. Versuche es erneut.",
    });
  }

  function onDrop(accepted: File[], rejected: FileRejection[]) {
    if (isProcessing) return;
    if (exceedsTotalSize(accepted, maxTotal)) {
      setError(pickText(locale, {
        en: `Total size exceeds ${maxTotal} MB. Select fewer or smaller files.`,
        vi: `Tổng dung lượng vượt ${maxTotal} MB. Hãy chọn ít tệp hơn hoặc tệp nhỏ hơn.`,
        de: `Die Gesamtgröße überschreitet ${maxTotal} MB. Wähle weniger oder kleinere Dateien.`,
      }));
      return;
    }
    const rejection = rejected.length ? rejectionMessage(rejected, accepted.length > 0) : null;
    setError(rejection && accepted.length > 0 ? pickText(locale, {
      en: `Some files were skipped. ${rejection}`,
      vi: `Một số tệp đã bị bỏ qua. ${rejection}`,
      de: `Einige Dateien wurden übersprungen. ${rejection}`,
    }) : rejection);
    // Cancelled/invalid replacement must leave the current parent file and preview intact.
    if (accepted.length === 0) return;

    const selected = onFilesSelect ? accepted : accepted.slice(0, 1);
    setPreviews(showSelectedPreview ? selected.map((file) => ({
      url: URL.createObjectURL(file), name: file.name, size: file.size,
    })) : []);
    if (onFilesSelect) onFilesSelect(selected);
    else onFileSelect(selected[0]);
  }

  const { getRootProps, isDragActive, isDragReject } = useDropzone({
    onDrop, accept, maxSize: maxSizeMB * 1024 * 1024, maxFiles: limit,
    multiple, disabled: pickerDisabled, noClick: true, noKeyboard: true,
    // An interactive crop surface must not interpret dragging as a new upload.
    noDrag: interactivePreview && hasPreview,
  });

  // Own the native selection path instead of invoking the dropzone dialog
  // lifecycle (including its window-focus cancellation heuristic). Keep the
  // input mounted, and consume/reset its FileList during each change event.
  const nativeAccept = [...new Set(Object.entries(accept).flatMap(([mime, extensions]) => [mime, ...extensions]))].join(",");
  function openPicker() {
    if (pickerDisabled) return;
    // Synchronous in the trusted button activation; no delayed/synthetic retry.
    nativeInput.current?.click();
  }
  function onNativeSelection(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    // Empty selection/cancellation does not replace the existing image or error.
    if (pickerDisabled || !files.length) return;
    const { accepted, rejected } = validatePastedFiles(files, { accept, maxSizeMB, maxFiles: limit });
    onDrop(accepted, rejected);
  }

  const pasteHandlerRef = useRef<(event: globalThis.ClipboardEvent) => void>(() => undefined);

  useEffect(() => {
    pasteHandlerRef.current = (event: globalThis.ClipboardEvent) => {
      if (pickerDisabled) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.closest("input,textarea,select") || target.isContentEditable)) return;
      const clipboardData = event.clipboardData;
      if (!clipboardData) return;
      const clipboardFiles = Array.from(clipboardData.files);
      const files = clipboardFiles.length ? clipboardFiles : Array.from(clipboardData.items)
        .filter((item) => item.kind === "file").map((item) => item.getAsFile())
        .filter((file): file is File => file !== null);
      if (!files.length) return;
      event.preventDefault();
      const { accepted, rejected } = validatePastedFiles(files, { accept, maxSizeMB, maxFiles: limit });
      onDrop(accepted, rejected);
    };
  });

  useEffect(() => {
    const listener = (event: globalThis.ClipboardEvent) => pasteHandlerRef.current(event);
    window.addEventListener("paste", listener);
    return () => window.removeEventListener("paste", listener);
  }, []);

  const compactPicker = Boolean(compactButtonLabel) && !hasPreview;
  const selectLabel = compactButtonLabel ?? selectButtonLabel ?? (multiple
    ? pickText(locale, { en: "Select images", vi: "Chọn ảnh", de: "Bilder auswählen" })
    : pickText(locale, { en: "Select image", vi: "Chọn ảnh", de: "Bild auswählen" }));
  const replaceLabel = multiple
    ? pickText(locale, { en: "Select different images", vi: "Chọn các ảnh khác", de: "Andere Bilder wählen" })
    : pickText(locale, { en: "Select different image", vi: "Chọn ảnh khác", de: "Anderes Bild wählen" });

  return (
    <div className={cn("w-full", className)}>
      <div className={cn("grid min-w-0 gap-4", hasAside && "lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start lg:gap-6")}>
        <div className="min-w-0 space-y-3">
          <div {...getRootProps({
            role: "group",
            "aria-label": selectLabel,
            "aria-describedby": helpId,
          })} className={cn(
            "relative min-w-0 rounded-ui-xl border bg-surface transition-colors",
            !hasPreview && "border-2 border-dashed border-control-border",
            hasPreview && "border-border",
            isDragActive && "border-primary bg-primary-soft",
            isDragReject && "border-error bg-error/5",
          )}>
            {/* The visible native button is the sole accessible file-picker control. */}
            {/* Do not expose a server-rendered input before its change handler is ready.
                The enabled button and mounted input become interactive together. */}
            {hydrated && <input ref={nativeInput} type="file" hidden tabIndex={-1} aria-hidden="true"
              accept={nativeAccept || undefined} multiple={multiple} disabled={isProcessing} onChange={onNativeSelection} />}
            {topRightAction && <div className="flex justify-end px-3 pt-3">{topRightAction}</div>}
            {!hasPreview ? (
              <div className={cn("flex items-center justify-center text-center", compactPicker ? "gap-2 px-3 py-2" : "flex-col gap-3 px-4 py-8 sm:px-8 sm:py-12")}>
                <div className={cn("size-12 items-center justify-center rounded-ui-lg bg-primary-soft text-primary sm:size-14", compactPicker ? "hidden" : "flex")}>
                  <UploadCloud aria-hidden="true" className="size-7" />
                </div>
                <Button onClick={openPicker} disabled={pickerDisabled} aria-describedby={helpId}
                  variant={compactPicker ? "secondary" : undefined} className={compactPicker ? undefined : "w-full max-w-64 sm:w-auto"}>
                  {selectLabel}
                </Button>
                <p className={cn("text-sm text-body", compactPicker && !isDragActive && "hidden sm:block")}>
                  {isDragActive
                    ? (multiple
                      ? pickText(locale, { en: "Drop images here", vi: "Thả ảnh vào đây", de: "Bilder hier ablegen" })
                      : pickText(locale, { en: "Drop image here", vi: "Thả ảnh vào đây", de: "Bild hier ablegen" }))
                    : (multiple
                      ? pickText(locale, { en: "or drag and drop images here", vi: "hoặc kéo thả ảnh vào đây", de: "oder Bilder hierher ziehen" })
                      : pickText(locale, { en: "or drag and drop an image here", vi: "hoặc kéo thả ảnh vào đây", de: "oder ein Bild hierher ziehen" }))}
                </p>
                <p className={cn("text-xs text-muted-foreground", compactPicker && "sr-only")}>
                  {pickText(locale, { en: "Or paste an image anywhere on this page (Ctrl/⌘+V).", vi: "Hoặc dán ảnh từ bộ nhớ tạm bất cứ lúc nào (Ctrl/⌘+V).", de: "Oder füge jederzeit ein Bild aus der Zwischenablage ein (Strg/⌘+V)." })}
                </p>
              </div>
            ) : (
              <div className="space-y-3 p-3 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p role="status" className="flex items-center gap-2 text-sm font-semibold text-success">
                    <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />
                    {pickText(locale, {
                      en: `${previews.length} file${previews.length === 1 ? "" : "s"} ready`,
                      vi: `${previews.length} tệp sẵn sàng`,
                      de: `${previews.length} Datei${previews.length === 1 ? "" : "en"} bereit`,
                    })}
                  </p>
                  <Button variant="secondary" size="compact" disabled={pickerDisabled} onClick={openPicker}>
                    <RefreshCcw aria-hidden="true" className="size-4" />{replaceLabel}
                  </Button>
                </div>
                {previews.length === 1 ? (
                  <div className="min-w-0 overflow-hidden rounded-ui-lg border border-border">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold" title={previews[0].name}>{previews[0].name}</p>
                        <p className="text-xs text-muted-foreground">{formatBytes(previews[0].size)}</p>
                      </div>
                      <span className="rounded-ui-sm bg-primary-soft px-2 py-1 text-xs font-medium text-primary">
                        {previewLabel ?? pickText(locale, { en: "Upload Preview", vi: "Xem trước ảnh tải lên", de: "Upload-Vorschau" })}
                      </span>
                    </div>
                    <div className="flex min-h-36 min-w-0 items-center justify-center bg-muted p-2 sm:min-h-64 sm:p-4">
                      {previewContent ?? (
                        // eslint-disable-next-line @next/next/no-img-element -- Local blob URL.
                        <img src={previews[0].url} alt={previews[0].name} className="max-h-[min(55dvh,520px)] w-full object-contain" />
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {previews.map((preview) => (
                      <div key={preview.url} className="min-w-0 overflow-hidden rounded-ui-lg border border-border">
                        <div className="flex aspect-[4/3] items-center justify-center bg-muted p-2">
                          {/* eslint-disable-next-line @next/next/no-img-element -- Local blob URL. */}
                          <img src={preview.url} alt={preview.name} className="h-full w-full object-contain" />
                        </div>
                        <div className="border-t border-border p-3">
                          <p className="truncate text-sm font-medium" title={preview.name}>{preview.name}</p>
                          <p className="text-xs text-muted-foreground">{formatBytes(preview.size)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div id={helpId} className={cn("flex flex-wrap justify-center gap-x-3 gap-y-1 border-t border-border px-3 text-center text-xs text-muted-foreground", compactPicker ? "py-1.5" : "py-3")}>
              {formats && <span>{formats}</span>}
              <span>{pickText(locale, { en: `Max ${maxSizeMB} MB per file`, vi: `Tối đa ${maxSizeMB} MB mỗi tệp`, de: `Max. ${maxSizeMB} MB pro Datei` })}</span>
              {limit > 1 && <span>{pickText(locale, { en: `Up to ${limit} files`, vi: `Tối đa ${limit} tệp`, de: `Bis zu ${limit} Dateien` })}</span>}
              {maxTotal > 0 && <span>{pickText(locale, { en: `Max ${maxTotal} MB total`, vi: `Tổng tối đa ${maxTotal} MB`, de: `Max. ${maxTotal} MB insgesamt` })}</span>}
            </div>
          </div>
          {processingLocation && <p className="flex items-center justify-center gap-2 text-center text-xs text-body">
            <ShieldCheck aria-hidden="true" className="size-4 shrink-0 text-primary" />
            {processingLocation === "local"
              ? pickText(locale, { en: "Image processing takes place on your device.", vi: "Ảnh được xử lý trên thiết bị của bạn.", de: "Die Bildverarbeitung erfolgt auf deinem Gerät." })
              : pickText(locale, { en: "Images are uploaded to the server for processing.", vi: "Ảnh được gửi đến máy chủ để xử lý.", de: "Bilder werden zur Verarbeitung auf den Server hochgeladen." })}
          </p>}
          {isProcessing && !compactPicker && <ToolFeedback tone="processing">{pickText(locale, { en: "Processing images…", vi: "Đang xử lý ảnh…", de: "Bilder werden verarbeitet…" })}</ToolFeedback>}
          {error && <ToolFeedback tone="error">{error}</ToolFeedback>}
        </div>
        {hasAside && <Card className={cn("min-w-0", asideClassName)}>{aside}</Card>}
      </div>
    </div>
  );
}
