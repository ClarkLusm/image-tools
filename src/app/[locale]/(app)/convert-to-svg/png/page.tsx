import FormatConvertSubpage from "@/app/components/tools/format-convert-subpage";
import { createPageMetadata } from "@/app/lib/metadata";
import { getConvertSubpageContent } from "@/app/lib/convert-subpage-content";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const content = await getConvertSubpageContent("png-to-svg", locale);

  return createPageMetadata({
    locale,
    path: "/convert-to-svg/png",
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
  const content = await getConvertSubpageContent("png-to-svg", locale);

  return (
    <FormatConvertSubpage
      locale={locale}
      path="/convert-to-svg/png"
      parentPath="/convert-to-svg"
      task="convert-to-svg"
      accept={{ "image/png": [".png"] }}
      outputExt=".svg"
      outputMime="image/svg+xml"
      showQuality={false}
      content={content}
    />
  );
}
