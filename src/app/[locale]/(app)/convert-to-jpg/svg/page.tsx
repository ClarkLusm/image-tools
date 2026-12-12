import FormatConvertSubpage from "@/app/components/tools/format-convert-subpage";
import { createPageMetadata } from "@/app/lib/metadata";
import { getConvertSubpageContent } from "@/app/lib/convert-subpage-content";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const content = await getConvertSubpageContent("svg-to-jpg", locale);

  return createPageMetadata({
    locale,
    path: "/convert-to-jpg/svg",
    title: content.metaTitle,
    description: content.metaDescription,
  });
}

export default async function Page({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const content = await getConvertSubpageContent("svg-to-jpg", locale);

  return (
    <FormatConvertSubpage
      locale={locale}
      path="/convert-to-jpg/svg"
      parentPath="/convert-to-jpg"
      task="convert-to-jpg"
      accept={{ "image/svg+xml": [".svg"] }}
      outputExt=".jpg"
      outputMime="image/jpeg"
      qualityDefault={0.92}
      showQuality
      content={content}
    />
  );
}
