import FormatConvertSubpage from "@/app/components/tools/format-convert-subpage";
import { createPageMetadata } from "@/app/lib/metadata";
import { getWebpSubpageContent } from "@/app/lib/webp-subpage-content";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const content = await getWebpSubpageContent("webp-to-jpg", locale);

  return createPageMetadata({
    locale,
    path: "/convert-to-jpg/webp",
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
  const content = await getWebpSubpageContent("webp-to-jpg", locale);

  return (
    <FormatConvertSubpage
      locale={locale}
      path="/convert-to-jpg/webp"
      parentPath="/convert-to-jpg"
      task="convert-to-jpg"
      accept={{ "image/webp": [".webp"] }}
      outputExt=".jpg"
      outputMime="image/jpeg"
      qualityDefault={0.92}
      showQuality
      content={content}
      blogCluster="webp"
    />
  );
}
