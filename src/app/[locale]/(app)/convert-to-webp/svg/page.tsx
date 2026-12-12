import FormatConvertSubpage from "@/app/components/tools/format-convert-subpage";
import { createPageMetadata } from "@/app/lib/metadata";
import { getConvertSubpageContent } from "@/app/lib/convert-subpage-content";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const content = await getConvertSubpageContent("svg-to-webp", locale);

  return createPageMetadata({
    locale,
    path: "/convert-to-webp/svg",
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
  const content = await getConvertSubpageContent("svg-to-webp", locale);

  return (
    <FormatConvertSubpage
      locale={locale}
      path="/convert-to-webp/svg"
      parentPath="/convert-to-webp"
      task="convert-to-webp"
      accept={{ "image/svg+xml": [".svg"] }}
      outputExt=".webp"
      outputMime="image/webp"
      qualityDefault={0.9}
      showQuality
      content={content}
      blogCluster="webp"
    />
  );
}
