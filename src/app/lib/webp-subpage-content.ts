import { resolveSupportedLanguage } from "@/app/lib/metadata";
import type { FormatConvertSubpageContent } from "@/app/components/tools/format-convert-subpage";

export type WebpSubpageKey = "png-to-webp" | "jpg-to-webp" | "webp-to-jpg";

type WebpSubpagesDictionary = Record<WebpSubpageKey, FormatConvertSubpageContent>;

const loaders = {
  en: () => import("@/messages/en/webp-subpages.json"),
  vi: () => import("@/messages/vi/webp-subpages.json"),
  de: () => import("@/messages/de/webp-subpages.json"),
} satisfies Record<"en" | "vi" | "de", () => Promise<{ default: WebpSubpagesDictionary }>>;

export async function getWebpSubpageContent(
  pageKey: WebpSubpageKey,
  locale: string,
): Promise<FormatConvertSubpageContent> {
  const languageCode = resolveSupportedLanguage(locale);
  const dict = (await loaders[languageCode]()).default;
  return dict[pageKey];
}
