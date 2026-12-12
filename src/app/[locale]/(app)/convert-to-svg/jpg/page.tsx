import FormatConvertSubpage from "@/app/components/tools/format-convert-subpage";
import { createPageMetadata } from "@/app/lib/metadata";
import { getConvertSubpageContent } from "@/app/lib/convert-subpage-content";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const content = await getConvertSubpageContent("jpg-to-svg", locale);

  return createPageMetadata({
    locale,
    path: "/convert-to-svg/jpg",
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
  const content = await getConvertSubpageContent("jpg-to-svg", locale);

  return (
    <FormatConvertSubpage
      locale={locale}
      path="/convert-to-svg/jpg"
      parentPath="/convert-to-svg"
      task="convert-to-svg"
      accept={{ "image/jpeg": [".jpg", ".jpeg"] }}
      outputExt=".svg"
      outputMime="image/svg+xml"
      showQuality={false}
      content={content}
    />
  );
}
