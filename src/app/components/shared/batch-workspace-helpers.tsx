import { Image as ImageIcon } from "lucide-react";
import { pickText } from "@/lib/localized-text";
import type { BatchStatus } from "./batch-file-row";

export function batchStatusLabel(locale: string, status: BatchStatus) {
  switch (status) {
    case "pending": return pickText(locale, { en: "Waiting", vi: "Đang chờ", de: "Wartet" });
    case "processing": return pickText(locale, { en: "Processing", vi: "Đang xử lý", de: "Wird verarbeitet" });
    case "done": return pickText(locale, { en: "Ready", vi: "Sẵn sàng", de: "Bereit" });
    case "failed": return pickText(locale, { en: "Failed", vi: "Thất bại", de: "Fehlgeschlagen" });
  }
}

export function BatchThumbnail({ url }: { url: string }) {
  if (!url) return <ImageIcon aria-hidden="true" className="size-5 text-muted-foreground" />;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- Local blob preview.
    <img src={url} alt="" className="size-full object-cover" onError={(event) => {
      if (!event.currentTarget.src.endsWith("/no-image.svg")) event.currentTarget.src = "/no-image.svg";
    }} />
  );
}
