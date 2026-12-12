import { primaryTools, convertTools, socialResizeTools, type NavItem } from "./navbar-data";
import { Gauge } from "lucide-react";
import { pickText } from "@/lib/localized-text";

export type ToolCategory = "optimize" | "convert" | "enhance" | "social";
export type CatalogTool = NavItem & { category: ToolCategory; popular?: boolean; homeCopy?: boolean };

const primaryCategory = (key: string): ToolCategory =>
  ["removeMetadata", "removeBackground", "upscaleImage"].includes(key) ? "enhance" : "optimize";

export const catalogTools: CatalogTool[] = [
  ...primaryTools.map((tool) => ({ ...tool, category: primaryCategory(tool.translationKey), homeCopy: true, popular: ["compressImage", "resizeImage", "cropImage", "removeBackground"].includes(tool.translationKey) })),
  ...convertTools.map((tool) => ({ ...tool, category: "convert" as const, homeCopy: ["convertToPng", "convertToWebp", "convertToSvg"].includes(tool.translationKey), popular: tool.translationKey === "convertToJpg" })),
  ...socialResizeTools.map((tool) => ({ ...tool, category: "social" as const })),
];

export const toolCategories: ToolCategory[] = ["optimize", "convert", "enhance", "social"];

export const targetSizes = ["50kb", "100kb", "200kb", "500kb"] as const;
export const targetLinks = targetSizes.map((slug) => ({
  path: `/compress-image-to/${slug}`, label: slug.replace("kb", " KB"),
}));

export function categoryLabel(locale: string, category: ToolCategory) {
  switch (category) {
    case "optimize": return pickText(locale, { en: "Optimize", vi: "Tối ưu", de: "Optimieren" });
    case "convert": return pickText(locale, { en: "Convert", vi: "Chuyển đổi", de: "Konvertieren" });
    case "enhance": return pickText(locale, { en: "Enhance & Privacy", vi: "Nâng cấp & Riêng tư", de: "Optimierung & Datenschutz" });
    case "social": return pickText(locale, { en: "Social", vi: "Mạng xã hội", de: "Social Media" });
  }
}

export function targetLabel(locale: string) {
  return pickText(locale, { en: "Compress by size", vi: "Nén theo dung lượng", de: "Nach Dateigröße komprimieren" });
}

export const targetIcon = Gauge;

export function toolPathMatches(pathname: string, item: NavItem) {
  return (item.activePaths ?? [item.path]).some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

/** Accent-insensitive search, including Vietnamese đ. */
export function normalizeToolQuery(value: string) {
  return value.toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").trim();
}
