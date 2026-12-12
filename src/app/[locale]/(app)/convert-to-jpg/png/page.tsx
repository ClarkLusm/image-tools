import { ToolLayout } from "@/app/components/layout/tool-layout";
import { Link } from "@/i18n/navigation";
import { pickText } from "@/lib/localized-text";
import FormatConvertClient from "@/app/components/tools/format-convert-client";
import FormatConvertNextActions from "@/app/components/tools/format-convert-next-actions";
import { SITE_URL } from "@/lib/site";
import BreadcrumbsJsonLd from "@/app/components/seo/breadcrumbs-jsonld";
import { createPageMetadata } from "@/app/lib/metadata";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  return createPageMetadata({
    locale,
    path: "/convert-to-jpg/png",
    title: {
      en: "PNG to JPG Converter Online (Free) – PNG Files Only",
      vi: "PNG sang JPG - Công cụ online miễn phí",
      de: "PNG in JPG umwandeln – Kostenloses Online-Tool",
    },
    description: {
      en: "Convert PNG files specifically to JPG with adjustable quality. Transparent areas turn white; for WebP, GIF or SVG use the general JPG converter.",
      vi: "Chuyển riêng ảnh PNG sang JPG, tùy chỉnh chất lượng; vùng trong suốt sẽ có nền trắng.",
      de: "PNG-Bilder gezielt in JPG umwandeln, Qualität einstellen; transparente Bereiche werden weiß.",
    },
  });
}

export default async function Page({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const siteUrl = SITE_URL;
  return (
    <ToolLayout
      locale={locale}
      schemaPath="/convert-to-jpg/png"
      title="PNG to JPG"
      description="Convert transparent PNGs to JPG with a white background and customizable quality."
      steps={[
        { title: "Upload PNG", description: "Select the PNG file you want to convert." },
        { title: "Adjust Quality", description: "Pick the JPEG quality level." },
        { title: "Download", description: "Save your converted JPG instantly." }
      ]}
      faqs={[
        { q: "What happens to transparency?", a: "JPG does not support transparency, so transparent areas turn white." },
        { q: "Is my file uploaded?", a: "No. Everything runs locally in your browser." }
      ]}
      relatedTools={[
        { name: "WebP to JPG", path: "/convert-to-jpg/webp" },
        { name: "Convert to PNG", path: "/convert-to-png" }
      ]}
    >
      <BreadcrumbsJsonLd locale={locale}
        scriptId="breadcrumbs-convert-to-jpg-png"
        items={[
          { name: "Home", url: `${siteUrl}/` },
          { name: "Convert to JPG", url: `${siteUrl}/convert-to-jpg` },
          { name: "PNG to JPG", url: `${siteUrl}/convert-to-jpg/png` },
        ]}
      />
      <FormatConvertClient
        task="convert-to-jpg"
        accept={{ "image/png": [".png"] }}
        outputExt=".jpg"
        outputMime="image/jpeg"
        qualityDefault={0.92}
        buttonLabel="Convert PNG to JPG"
        note="Higher quality means larger file size."
        autoProcessOnSelect
      />
      <nav aria-label={pickText(locale, {
        en: "More JPG conversion options",
        vi: "Các lựa chọn chuyển sang JPG khác",
        de: "Weitere JPG-Konvertierungsoptionen",
      })} className="mt-8 rounded-xl border border-border bg-card p-5">
        <p className="mb-3 text-sm leading-7 text-muted-foreground">
          {pickText(locale, {
            en: "Have a WebP, GIF or SVG instead of PNG? Use the general converter for multiple source formats.",
            vi: "Bạn có ảnh WebP, GIF hoặc SVG thay vì PNG? Hãy dùng công cụ tổng quát hỗ trợ nhiều định dạng đầu vào.",
            de: "Hast du statt PNG ein WebP-, GIF- oder SVG-Bild? Nutze den allgemeinen Konverter für mehrere Quellformate.",
          })}
        </p>
        <Link href="/convert-to-jpg" className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline">
          {pickText(locale, {
            en: "Convert other images to JPG",
            vi: "Chuyển định dạng khác sang JPG",
            de: "Andere Bilder in JPG umwandeln",
          })}
        </Link>
      </nav>
      <FormatConvertNextActions
        locale={locale}
        task="convert-to-jpg"
        className="mt-10"
      />
    </ToolLayout>
  );
}
