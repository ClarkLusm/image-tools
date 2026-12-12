import { resolveSupportedLanguage } from "@/app/lib/metadata";

export type RemoveMetadataContent = {
  metaTitle: string;
  metaDescription: string;
  title: string;
  description: string;
  breadcrumbs: {
    home: string;
    current: string;
  };
  steps: { title: string; description: string }[];
  faqs: { q: string; a: string }[];
  relatedTools: { name: string; path: string }[];
  quickGuide: {
    title: string;
    description: string;
  };
  highlights: { title: string; description: string }[];
  deviceGuide: {
    title: string;
    description: string;
    platforms: {
      name: string;
      steps: string;
    }[];
  };
  sections: {
    title: string;
    paragraphs: string[];
  }[];
};

const loaders = {
  en: () => import("@/messages/en/remove-metadata.json"),
  vi: () => import("@/messages/vi/remove-metadata.json"),
  de: () => import("@/messages/de/remove-metadata.json"),
} satisfies Record<"en" | "vi" | "de", () => Promise<{ default: RemoveMetadataContent }>>;

export async function getRemoveMetadataContent(
  locale: string,
): Promise<RemoveMetadataContent> {
  const languageCode = resolveSupportedLanguage(locale);
  return (await loaders[languageCode]()).default;
}
