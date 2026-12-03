"use client";

import { useEffect, useState } from "react";
import { useLocale } from "next-intl";
import { Download, Loader2, Settings, Lock, Unlock } from "lucide-react";
import { Uploader } from "@/app/components/shared/uploader";
import { ToolActionBar } from "@/app/components/shared/tool-action-bar";
import { ToolFeedback } from "@/app/components/shared/tool-feedback";
import { Button } from "@/app/components/ui/button";
import { downloadBlob, formatBytes, loadImage } from "@/lib/image-utils";
import { useImageWorker } from "@/hooks/use-image-worker";
import { motion } from "framer-motion";
import { pickText } from "@/lib/localized-text";

export default function ResizeImageClient() {
  const locale = useLocale();
  const [file, setFile] = useState<File | null>(null);
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);

  const [width, setWidth] = useState<number>(0);
  const [height, setHeight] = useState<number>(0);
  const [decodeError, setDecodeError] = useState(false);
  const [maintainRatio, setMaintainRatio] = useState(true);
  const [originalRatio, setOriginalRatio] = useState(1);

  const { processImage, isProcessing, error } = useImageWorker();

  useEffect(() => {
    let active = true;
    if (file) {
      loadImage(file).then((img) => {
        if (!active) return;
        setWidth(img.width);
        setHeight(img.height);
        setOriginalRatio(img.width / img.height);
      }).catch(() => {
        if (!active) return;
        setWidth(0);
        setHeight(0);
        setDecodeError(true);
      });
    }
    return () => { active = false; };
  }, [file]);

  const handleWidthChange = (val: string) => {
    const w = parseInt(val) || 0;
    setWidth(w);
    if (maintainRatio && w > 0) {
      setHeight(Math.round(w / originalRatio));
    }
  };

  const handleHeightChange = (val: string) => {
    const h = parseInt(val) || 0;
    setHeight(h);
    if (maintainRatio && h > 0) {
      setWidth(Math.round(h * originalRatio));
    }
  };

  const handleProcess = async () => {
    if (!file || width <= 0 || height <= 0) return;
    setResultBlob(null);
    const blob = await processImage("resize", file, {
      width,
      height,
      mimeType: file.type || "image/jpeg",
    });
    if (blob) setResultBlob(blob);
  };

  const handleDownload = () => {
    if (!resultBlob || !file) return;
    const parts = file.name.split(".");
    const ext = parts.pop();
    const base = parts.join(".");
    downloadBlob(resultBlob, `${base}_${width}x${height}.${ext}`);
  };

  return (
    <div
      className="space-y-8"
      data-tool-active-image={file ? "true" : undefined}
    >
      {!resultBlob && (
        <Uploader
          processingLocation="local"
          onFileSelect={(f) => {
            setWidth(0);
            setHeight(0);
            setDecodeError(false);
            setFile(f);
            setResultBlob(null);
          }}
          isProcessing={isProcessing}
          aside={
            file && width > 0 ? (
              <div>
                <div className="mb-6 flex items-center gap-4">
                  <Settings className="h-5 w-5 text-primary" />
                  <h3 className="text-lg font-semibold">
                    {pickText(locale, {
                      en: "Dimensions (Pixels)",
                      vi: "Kích thước (pixel)",
                      de: "Abmessungen (Pixel)",
                    })}
                  </h3>
                </div>

                <div className="flex flex-col items-center gap-6">
                  <div className="w-full space-y-2">
                    <label className="text-sm font-medium text-muted-foreground">
                      {pickText(locale, {
                        en: "Width",
                        vi: "Chiều rộng",
                        de: "Breite",
                      })}
                    </label>
                    <input
                      type="number"
                      value={width || ""}
                      onChange={(e) => handleWidthChange(e.target.value)}
                      className="w-full rounded-xl border border-border bg-background p-3 outline-none transition-all focus:ring-2 focus:ring-primary/50"
                    />
                  </div>

                  <div className="flex flex-col items-center gap-2">
                    <button
                      onClick={() => setMaintainRatio(!maintainRatio)}
                      className={`rounded-full p-2 transition-colors ${maintainRatio ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}
                      title={
                        maintainRatio
                          ? pickText(locale, {
                            en: "Unlock aspect ratio",
                            vi: "Mở khóa tỷ lệ",
                            de: "Seitenverhältnis entsperren",
                          })
                          : pickText(locale, {
                            en: "Lock aspect ratio",
                            vi: "Khóa tỷ lệ",
                            de: "Seitenverhältnis sperren",
                          })
                      }
                    >
                      {maintainRatio ? (
                        <Lock className="h-4 w-4" />
                      ) : (
                        <Unlock className="h-4 w-4" />
                      )}
                    </button>
                    <span className="text-xs text-muted-foreground">
                      {maintainRatio
                        ? pickText(locale, {
                          en: "Ratio locked",
                          vi: "Đã khóa tỷ lệ",
                          de: "Seitenverhältnis gesperrt",
                        })
                        : pickText(locale, {
                          en: "Ratio unlocked",
                          vi: "Đã mở khóa tỷ lệ",
                          de: "Seitenverhältnis frei",
                        })}
                    </span>
                  </div>

                  <div className="w-full space-y-2">
                    <label className="text-sm font-medium text-muted-foreground">
                      {pickText(locale, {
                        en: "Height",
                        vi: "Chiều cao",
                        de: "Höhe",
                      })}
                    </label>
                    <input
                      type="number"
                      value={height || ""}
                      onChange={(e) => handleHeightChange(e.target.value)}
                      className="w-full rounded-xl border border-border bg-background p-3 outline-none transition-all focus:ring-2 focus:ring-primary/50"
                    />
                  </div>
                </div>

                <button
                  onClick={handleProcess}
                  disabled={isProcessing}
                  className="mt-8 flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-4 font-bold text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:-translate-y-0.5 hover:shadow-xl disabled:opacity-50 disabled:transform-none"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" />{" "}
                      {pickText(locale, {
                        en: "Resizing in background...",
                        vi: "Đang đổi kích thước trong nền...",
                        de: "Größe wird im Hintergrund geändert...",
                      })}
                    </>
                  ) : (
                    pickText(locale, {
                      en: "Resize Image",
                      vi: "Đổi kích thước ảnh",
                      de: "Größe ändern",
                    })
                  )}
                </button>
              </div>
            ) : undefined
          }
        />
      )}

      {decodeError && <ToolFeedback tone="error">{pickText(locale, {
        en: "This image could not be opened. Select another image.",
        vi: "Không thể mở ảnh này. Hãy chọn ảnh khác.",
        de: "Dieses Bild konnte nicht geöffnet werden. Wähle ein anderes Bild.",
      })}</ToolFeedback>}
      {error && <ToolFeedback tone="error">{error}</ToolFeedback>}

      {resultBlob && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center p-8 bg-green-50/50 dark:bg-green-900/10 border border-green-200 dark:border-green-900/50 rounded-2xl"
        >
          <div className="w-16 h-16 bg-green-100 dark:bg-green-900/50 text-green-600 dark:text-green-400 rounded-full flex items-center justify-center mx-auto mb-6">
            <Download className="w-8 h-8" />
          </div>
          <h3 role="status" className="text-2xl font-bold mb-2">
            {pickText(locale, {
              en: "Image Resized Successfully!",
              vi: "Đã đổi kích thước ảnh thành công!",
              de: "Bildgröße erfolgreich geändert!",
            })}
          </h3>
          <p className="text-muted-foreground mb-8">
            {pickText(locale, {
              en: `Your image is ready at ${width}x${height}px. Size: `,
              vi: `Ảnh của bạn đã sẵn sàng ở kích thước ${width}x${height}px. Dung lượng: `,
              de: `Dein Bild ist bereit mit ${width}x${height} px. Größe: `,
            })}
            <span className="font-semibold">
              {formatBytes(resultBlob.size)}
            </span>
          </p>

          <ToolActionBar className="lg:justify-center">
            <Button onClick={handleDownload}>
              {pickText(locale, {
                en: "Download Image",
                vi: "Tải ảnh xuống",
                de: "Bild herunterladen",
              })}
            </Button>
            <Button variant="secondary" onClick={() => {
              setFile(null);
              setResultBlob(null);
            }}>
              {pickText(locale, {
                en: "Resize Another",
                vi: "Đổi ảnh khác",
                de: "Weiteres Bild anpassen",
              })}
            </Button>
          </ToolActionBar>
        </motion.div>
      )}
    </div>
  );
}
