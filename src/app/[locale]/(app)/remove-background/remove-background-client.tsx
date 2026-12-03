"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale } from "next-intl";
import { Loader2, Scissors } from "lucide-react";
import { motion } from "framer-motion";
import { Uploader } from "@/app/components/shared/uploader";
import { useImageWorker } from "@/hooks/use-image-worker";
import { downloadBlob, formatBytes } from "@/lib/image-utils";
import BeforeAfterSlider from "@/app/components/home/before-after-slider";
import { pickText } from "@/lib/localized-text";

export default function RemoveBackgroundClient() {
  const locale = useLocale();
  const [file, setFile] = useState<File | null>(null);
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [threshold, setThreshold] = useState(44);
  const [softness, setSoftness] = useState(18);
  const { processImage, isProcessing, error } = useImageWorker();

  const beforeUrl = useMemo(() => {
    if (!file) return null;
    return URL.createObjectURL(file);
  }, [file]);

  const afterUrl = useMemo(() => {
    if (!resultBlob) return null;
    return URL.createObjectURL(resultBlob);
  }, [resultBlob]);

  useEffect(() => {
    return () => {
      if (beforeUrl) URL.revokeObjectURL(beforeUrl);
    };
  }, [beforeUrl]);

  useEffect(() => {
    return () => {
      if (afterUrl) URL.revokeObjectURL(afterUrl);
    };
  }, [afterUrl]);

  const handleProcess = async () => {
    if (!file) return;
    setResultBlob(null);
    const blob = await processImage("remove-background", file, {
      background: { threshold, softness },
    });
    if (blob) setResultBlob(blob);
  };

  const handleDownload = () => {
    if (!resultBlob || !file) return;
    const filename = file.name.replace(/\.[^/.]+$/, "") + "_no-bg.png";
    downloadBlob(resultBlob, filename);
  };

  return (
    <div
      className="space-y-8"
      data-tool-active-image={file ? "true" : undefined}
    >
      {!resultBlob && (
        <Uploader
          processingLocation="local"
          onFileSelect={(nextFile) => {
            setFile(nextFile);
            setResultBlob(null);
          }}
          accept={{
            "image/jpeg": [".jpg", ".jpeg"],
            "image/png": [".png"],
            "image/webp": [".webp"],
          }}
          isProcessing={isProcessing}
          aside={
            file ? (
              <div>
                <h3 className="mb-5 text-lg font-semibold">
                  {pickText(locale, {
                    en: "Background Detection",
                    vi: "Nhận diện nền",
                    de: "Hintergrunderkennung",
                  })}
                </h3>

                <div className="space-y-5">
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <label className="font-medium">
                        {pickText(locale, {
                          en: "Threshold",
                          vi: "Ngưỡng nhận diện",
                          de: "Schwellenwert",
                        })}
                      </label>
                      <span className="text-muted-foreground">{threshold}</span>
                    </div>
                    <input
                      type="range"
                      min={8}
                      max={120}
                      step={1}
                      value={threshold}
                      disabled={isProcessing}
                      onChange={(event) => setThreshold(Number(event.target.value))}
                      className="w-full accent-primary"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <label className="font-medium">
                        {pickText(locale, {
                          en: "Edge Softness",
                          vi: "Độ mềm viền",
                          de: "Kantenweichheit",
                        })}
                      </label>
                      <span className="text-muted-foreground">{softness}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={60}
                      step={1}
                      value={softness}
                      disabled={isProcessing}
                      onChange={(event) => setSoftness(Number(event.target.value))}
                      className="w-full accent-primary"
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
                      <Loader2 className="h-5 w-5 animate-spin" />
                      {pickText(locale, {
                        en: "Removing background...",
                        vi: "Đang xóa nền...",
                        de: "Hintergrund wird entfernt...",
                      })}
                    </>
                  ) : (
                    <>
                      <Scissors className="h-5 w-5" />
                      {pickText(locale, {
                        en: "Remove Background",
                        vi: "Xóa nền",
                        de: "Hintergrund entfernen",
                      })}
                    </>
                  )}
                </button>
              </div>
            ) : undefined
          }
        />
      )}

      {error && <p className="text-sm text-red-500 text-center">{error}</p>}

      {resultBlob && (
        <motion.section
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="rounded-2xl p-8 text-center bg-gray-100"
        >
          <h3 className="text-2xl font-bold mb-2">
            {pickText(locale, {
              en: "Background Removed",
              vi: "Đã xóa nền",
              de: "Hintergrund entfernt",
            })}
          </h3>
          <p className="text-muted-foreground mb-6">
            {pickText(locale, {
              en: "Output file size",
              vi: "Dung lượng tệp đầu ra",
              de: "Größe der Ausgabedatei",
            })}:{" "}
            <span className="font-semibold">{formatBytes(resultBlob.size)}</span>
          </p>

          {beforeUrl && afterUrl && (
            <div className="mx-auto mb-8 max-w-4xl">
              <BeforeAfterSlider
                beforeSrc={beforeUrl}
                afterSrc={afterUrl}
                alt={
                  pickText(locale, {
                    en: "Before and after background removal comparison",
                    vi: "So sánh trước và sau khi xóa nền",
                    de: "Vorher-nachher-Vergleich der Hintergrundentfernung",
                  })
                }
                imageFit="contain"
                className="aspect-[16/10] bg-white"
              />
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <button
              onClick={handleDownload}
              className="px-8 py-4 bg-primary text-white font-bold rounded-xl shadow-lg hover:shadow-xl hover:-translate-y-0.5 transition-all"
            >
              {pickText(locale, {
                en: "Download PNG",
                vi: "Tải PNG xuống",
                de: "PNG herunterladen",
              })}
            </button>
            <button
              onClick={() => {
                setFile(null);
                setResultBlob(null);
              }}
              className="px-8 py-4 bg-white text-foreground border border-border font-bold rounded-xl shadow-sm hover:bg-secondary transition-all"
            >
              {pickText(locale, {
                en: "Process Another",
                vi: "Xử lý ảnh khác",
                de: "Weiteres Bild bearbeiten",
              })}
            </button>
          </div>
        </motion.section>
      )}
    </div>
  );
}
