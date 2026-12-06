"use client";

import { RefreshCcw, Settings } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { Card } from "@/app/components/ui/card";
import { Slider } from "@/app/components/ui/slider";
import { pickText } from "@/lib/localized-text";
import {
  COMPRESSION_PROFILES,
  type CompressionProfile,
} from "./compress-image-utils";

interface CompressionSettingsPanelProps {
  locale: string;
  isPending: boolean;
  compressionProfile: CompressionProfile | "custom";
  quality: number;
  changedCount: number;
  retryableCount: number;
  retryLabel: string;
  recompressLabel: string;
  onSelectProfile: (profile: CompressionProfile, quality: number) => void;
  onQualityChange: (nextQuality: number) => void;
  onRecompressAll: () => void;
  onRetryAll: () => void;
}

export function CompressionSettingsPanel({
  locale,
  isPending,
  compressionProfile,
  quality,
  changedCount,
  retryableCount,
  retryLabel,
  recompressLabel,
  onSelectProfile,
  onQualityChange,
  onRecompressAll,
  onRetryAll,
}: CompressionSettingsPanelProps) {
  return (
    <Card className="space-y-5">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <Settings aria-hidden="true" className="size-5 text-primary" />
        {pickText(locale, {
          en: "Compression Settings",
          vi: "Cài đặt nén",
          de: "Komprimierungseinstellungen",
        })}
      </h2>
      <fieldset disabled={isPending} className="space-y-3 disabled:opacity-60">
        <legend className="text-sm font-medium text-body">
          {pickText(locale, { en: "Method", vi: "Chế độ", de: "Methode" })}
        </legend>
        {COMPRESSION_PROFILES.map((profile) => (
          <button
            key={profile.id}
            type="button"
            aria-pressed={compressionProfile === profile.id}
            onClick={() => onSelectProfile(profile.id, profile.quality)}
            className={`ui-control flex w-full items-center justify-between rounded-ui-md border px-3 text-left text-sm font-medium transition-colors ${compressionProfile === profile.id ? "border-primary bg-primary-soft text-primary" : "border-control-border bg-surface hover:bg-muted"}`}
          >
            {pickText(locale, {
              en: profile.label,
              vi: profile.id === "balanced" ? "Cân bằng" : "Tệp nhỏ hơn",
              de: profile.id === "balanced" ? "Ausgewogen" : "Kleinere Datei",
            })}
            <span>{profile.quality}%</span>
          </button>
        ))}
      </fieldset>
      <div>
        <label
          htmlFor="compression-quality"
          className="flex items-center justify-between gap-2 text-sm font-medium"
        >
          {pickText(locale, {
            en: "Compression quality",
            vi: "Chất lượng nén",
            de: "Komprimierungsqualität",
          })}
          <span className="font-semibold tabular-nums text-primary">
            {quality}%
          </span>
        </label>
        <Slider
          id="compression-quality"
          min={45}
          max={95}
          step={1}
          value={quality}
          disabled={isPending}
          onChange={(event) => onQualityChange(Number(event.target.value))}
        />
        <p className="text-xs text-muted-foreground">
          {pickText(locale, {
            en: "New uploads use this setting automatically. Existing results keep their applied quality until recompressed.",
            vi: "Ảnh mới tự động dùng thiết lập này. Kết quả hiện có giữ chất lượng đã áp dụng cho đến khi nén lại.",
            de: "Neue Bilder verwenden diese Einstellung automatisch. Vorhandene Ergebnisse behalten ihre Qualität bis zur erneuten Komprimierung.",
          })}
        </p>
      </div>
      {changedCount > 0 && (
        <Button
          variant="secondary"
          className="w-full"
          disabled={isPending}
          onClick={onRecompressAll}
        >
          <RefreshCcw aria-hidden="true" className="size-4" />
          {recompressLabel} ({changedCount})
        </Button>
      )}
      {retryableCount > 0 && (
        <Button
          variant="secondary"
          className="w-full"
          disabled={isPending}
          onClick={onRetryAll}
        >
          {retryLabel} ({retryableCount})
        </Button>
      )}
      <p className="text-xs text-muted-foreground">
        {pickText(locale, {
          en: "Retry and recompress upload the selected originals again.",
          vi: "Thử lại và nén lại sẽ tải ảnh gốc đã chọn lên máy chủ lần nữa.",
          de: "Beim erneuten Versuch oder Komprimieren werden die ausgewählten Originale erneut hochgeladen.",
        })}
      </p>
    </Card>
  );
}
