import FormatConvertSubpage from "@/app/components/tools/format-convert-subpage";
import { createPageMetadata } from "@/app/lib/metadata";
import { getConvertSubpageContent } from "@/app/lib/convert-subpage-content";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const content = await getConvertSubpageContent("webp-to-png", locale);

  return createPageMetadata({
    locale,
    path: "/convert-to-png/webp",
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
  const content = await getConvertSubpageContent("webp-to-png", locale);

  return (
    <FormatConvertSubpage
      locale={locale}
      path="/convert-to-png/webp"
      parentPath="/convert-to-png"
      task="convert-to-png"
      accept={{ "image/webp": [".webp"] }}
      outputExt=".png"
      outputMime="image/png"
      showQuality={false}
      content={content}
      blogCluster="webp"
    />
  );
}
