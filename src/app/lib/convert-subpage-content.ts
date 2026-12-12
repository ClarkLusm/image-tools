import { resolveSupportedLanguage } from "@/app/lib/metadata";
import type { FormatConvertSubpageContent } from "@/app/components/tools/format-convert-subpage";

export type ConvertSubpageKey =
  | "webp-to-png"
  | "jpg-to-png"
  | "svg-to-png"
  | "svg-to-jpg"
  | "svg-to-webp"
  | "png-to-svg"
  | "jpg-to-svg";

type ConvertSubpagesDictionary = Record<
  ConvertSubpageKey,
  FormatConvertSubpageContent
>;

const loaders = {
  en: () => import("@/messages/en/convert-subpages.json"),
  vi: () => import("@/messages/vi/convert-subpages.json"),
  de: () => import("@/messages/de/convert-subpages.json"),
} satisfies Record<
  "en" | "vi" | "de",
  () => Promise<{ default: ConvertSubpagesDictionary }>
>;

export async function getConvertSubpageContent(
  pageKey: ConvertSubpageKey,
  locale: string,
): Promise<FormatConvertSubpageContent> {
  const languageCode = resolveSupportedLanguage(locale);
  const dict = (await loaders[languageCode]()).default;
  return dict[pageKey];
}
