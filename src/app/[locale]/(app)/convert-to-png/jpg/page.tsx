import FormatConvertSubpage from "@/app/components/tools/format-convert-subpage";
import { createPageMetadata } from "@/app/lib/metadata";
import { getConvertSubpageContent } from "@/app/lib/convert-subpage-content";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const content = await getConvertSubpageContent("jpg-to-png", locale);

  return createPageMetadata({
    locale,
    path: "/convert-to-png/jpg",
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
  const content = await getConvertSubpageContent("jpg-to-png", locale);

  return (
    <FormatConvertSubpage
      locale={locale}
      path="/convert-to-png/jpg"
      parentPath="/convert-to-png"
      task="convert-to-png"
      accept={{ "image/jpeg": [".jpg", ".jpeg"] }}
      outputExt=".png"
      outputMime="image/png"
      showQuality={false}
      content={content}
    />
  );
}
