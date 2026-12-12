import FormatConvertSubpage from "@/app/components/tools/format-convert-subpage";
import { createPageMetadata } from "@/app/lib/metadata";
import { getWebpSubpageContent } from "@/app/lib/webp-subpage-content";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const content = await getWebpSubpageContent("png-to-webp", locale);

  return createPageMetadata({
    locale,
    path: "/convert-to-webp/png",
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
  const content = await getWebpSubpageContent("png-to-webp", locale);

  return (
    <FormatConvertSubpage
      locale={locale}
      path="/convert-to-webp/png"
      parentPath="/convert-to-webp"
      task="convert-to-webp"
      accept={{ "image/png": [".png"] }}
      outputExt=".webp"
      outputMime="image/webp"
      qualityDefault={0.92}
      showQuality
      content={content}
      blogCluster="webp"
    />
  );
}
