"use client";

import { ExternalLink, MapPin, ShieldAlert, ShieldCheck, Tags } from "lucide-react";
import { formatBytes } from "@/lib/image-utils";
import { pickText } from "@/lib/localized-text";
import type { ExifInspectionResult } from "@/app/lib/exif-inspector";

type ExifInspectionPanelProps = {
  locale: string;
  inspection: ExifInspectionResult | null;
  scanning: boolean;
  explanation: string;
  limitation: string;
};

export function ExifInspectionPanel({
  locale,
  inspection,
  scanning,
  explanation,
  limitation,
}: ExifInspectionPanelProps) {
  const hasGps = Boolean(inspection?.gps);
  const hasMetadata = Boolean(inspection?.hasMetadata);

  const cameraLabel = [inspection?.camera.make, inspection?.camera.model]
    .filter(Boolean)
    .join(" ");
  const rows = inspection
    ? [
        inspection.gps
          ? {
              label: pickText(locale, {
                en: "GPS Location",
                vi: "Vị trí GPS",
                de: "GPS-Standort",
              }),
              value:
                inspection.gps.altitudeMeters !== undefined
                  ? `${inspection.gps.formatted} (${inspection.gps.altitudeMeters}m)`
                  : inspection.gps.formatted,
              highlight: true,
            }
          : null,
        cameraLabel
          ? {
              label: pickText(locale, {
                en: "Device / Camera",
                vi: "Thiết bị / Máy ảnh",
                de: "Gerät / Kamera",
              }),
              value: cameraLabel,
            }
          : null,
        inspection.camera.lens
          ? {
              label: pickText(locale, {
                en: "Lens",
                vi: "Ống kính",
                de: "Objektiv",
              }),
              value: inspection.camera.lens,
            }
          : null,
        inspection.camera.exposure
          ? {
              label: pickText(locale, {
                en: "Capture settings",
                vi: "Thông số chụp",
                de: "Aufnahmewerte",
              }),
              value: inspection.camera.exposure,
            }
          : null,
        inspection.timestamps.takenAt || inspection.timestamps.modifiedAt
          ? {
              label: pickText(locale, {
                en: "Timestamp",
                vi: "Thời gian",
                de: "Zeitstempel",
              }),
              value:
                inspection.timestamps.takenAt ??
                inspection.timestamps.modifiedAt ??
                "",
            }
          : null,
        inspection.camera.software
          ? {
              label: pickText(locale, {
                en: "Software",
                vi: "Phần mềm",
                de: "Software",
              }),
              value: inspection.camera.software,
            }
          : null,
        inspection.authoring.artist || inspection.authoring.copyright
          ? {
              label: pickText(locale, {
                en: "Author / Copyright",
                vi: "Tác giả / Bản quyền",
                de: "Autor / Copyright",
              }),
              value: [
                inspection.authoring.artist,
                inspection.authoring.copyright,
              ]
                .filter(Boolean)
                .join(" · "),
            }
          : null,
        ...inspection.textEntries.slice(0, 3).map((entry) => ({
          label: entry.key,
          value: entry.value,
        })),
      ].filter((row): row is NonNullable<typeof row> => Boolean(row && row.value))
    : [];

  return (
    <div className="space-y-3">
      {scanning ? (
        <div className="rounded-ui-md border border-border bg-muted/50 px-3 py-2.5 text-sm text-body">
          {pickText(locale, {
            en: "Inspecting embedded EXIF & GPS tags…",
            vi: "Đang kiểm tra thẻ EXIF & GPS ẩn…",
            de: "Eingebettete EXIF- & GPS-Tags werden geprüft…",
          })}
        </div>
      ) : inspection ? (
        <div
          className={`space-y-3 rounded-ui-md border p-3.5 ${
            hasGps
              ? "border-warning/40 bg-warning/10"
              : hasMetadata
                ? "border-primary/25 bg-primary-soft/60"
                : "border-success/30 bg-success/10"
          }`}
        >
          <div className="flex items-start gap-2.5">
            {hasGps ? (
              <MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
            ) : hasMetadata ? (
              <ShieldAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
            ) : (
              <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
            )}
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-sm font-semibold text-foreground">
                {hasGps
                  ? pickText(locale, {
                      en: "GPS Location Detected",
                      vi: "Phát hiện tọa độ GPS ẩn",
                      de: "GPS-Standort erkannt",
                    })
                  : hasMetadata
                    ? pickText(locale, {
                        en: "Hidden Metadata Detected",
                        vi: "Phát hiện metadata ẩn",
                        de: "Versteckte Metadaten erkannt",
                      })
                    : pickText(locale, {
                        en: "No EXIF or GPS Found",
                        vi: "Không thấy thẻ EXIF hay GPS",
                        de: "Keine EXIF- oder GPS-Daten gefunden",
                      })}
              </p>
              <p className="text-xs leading-relaxed text-body">
                {hasGps
                  ? pickText(locale, {
                      en: "This photo embeds exact location coordinates. Remove metadata before sharing publicly.",
                      vi: "Ảnh này chứa tọa độ vị trí chính xác. Nên xóa metadata trước khi đăng công khai.",
                      de: "Dieses Foto enthält exakte Standortkoordinaten. Entferne Metadaten vor dem Teilen.",
                    })
                  : hasMetadata
                    ? pickText(locale, {
                        en: "Embedded file tags were found. Clean this photo to strip hidden metadata.",
                        vi: "File có chứa thẻ dữ liệu ẩn. Hãy làm sạch ảnh để gỡ toàn bộ metadata.",
                        de: "Eingebettete Datei-Tags gefunden. Bereinige das Bild, um sie zu entfernen.",
                      })
                    : inspection.hasColorProfile
                      ? pickText(locale, {
                          en: "No private metadata found (only an ICC color profile is present). You can still re-encode a fresh copy.",
                          vi: "Không có metadata riêng tư (chỉ có hồ sơ màu ICC). Bạn vẫn có thể xuất lại một bản sao mới hoàn toàn.",
                          de: "Keine privaten Metadaten gefunden (nur ein ICC-Farbprofil ist vorhanden). Du kannst dennoch eine frische Kopie exportieren.",
                        })
                      : pickText(locale, {
                          en: "This image already looks clean, or you can re-encode a fresh copy anyway.",
                          vi: "Ảnh này khá sạch, hoặc bạn vẫn có thể xuất lại một bản sao mới hoàn toàn.",
                          de: "Dieses Bild wirkt bereits sauber, du kannst dennoch eine frische Kopie exportieren.",
                        })}
              </p>
            </div>
          </div>

          {inspection.sections.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Tags aria-hidden="true" className="size-3.5 text-muted-foreground" />
              {inspection.sections.map((section) => (
                <span
                  key={section}
                  className={
                    section === "ICC"
                      ? "rounded-full border border-border/70 bg-muted/60 px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
                      : "rounded-full border border-border bg-surface px-2 py-0.5 text-[11px] font-medium text-foreground"
                  }
                >
                  {section === "ICC"
                    ? pickText(locale, {
                        en: "ICC (Color profile)",
                        vi: "ICC (Hồ sơ màu)",
                        de: "ICC (Farbprofil)",
                      })
                    : section}
                </span>
              ))}
              {hasMetadata && inspection.estimatedMetadataBytes > 0 && (
                <span className="text-[11px] text-muted-foreground">
                  · ~{formatBytes(inspection.estimatedMetadataBytes)}
                </span>
              )}
            </div>
          )}

          {rows.length > 0 && (
            <dl className="divide-y divide-border/60 rounded-ui-md border border-border/70 bg-surface px-3 text-xs">
              {rows.map((row) => (
                <div key={`${row.label}:${row.value}`} className="py-2">
                  <dt className="text-muted-foreground">{row.label}</dt>
                  <dd className="mt-0.5 break-words font-medium text-foreground">
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}

          {inspection.gps && (
            <a
              href={`https://www.openstreetmap.org/?mlat=${inspection.gps.latitude.toFixed(6)}&mlon=${inspection.gps.longitude.toFixed(6)}#map=15/${inspection.gps.latitude.toFixed(6)}/${inspection.gps.longitude.toFixed(6)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              {pickText(locale, {
                en: "Preview GPS location on OpenStreetMap",
                vi: "Xem vị trí GPS trên OpenStreetMap",
                de: "GPS-Standort auf OpenStreetMap prüfen",
              })}
              <ExternalLink aria-hidden="true" className="size-3.5" />
            </a>
          )}
        </div>
      ) : (
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <ShieldCheck aria-hidden="true" className="size-5 shrink-0 text-primary" />
          {pickText(locale, {
            en: "Ready to Clean",
            vi: "Sẵn sàng làm sạch",
            de: "Bereit zur Bereinigung",
          })}
        </h2>
      )}

      <p className="text-xs leading-relaxed text-body">{explanation}</p>
      <p className="text-xs leading-relaxed text-muted-foreground">{limitation}</p>
    </div>
  );
}
