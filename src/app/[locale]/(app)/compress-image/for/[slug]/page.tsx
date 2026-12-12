import { Link } from "@/i18n/navigation";
import { notFound } from "next/navigation";
import { ToolLayout } from "@/app/components/layout/tool-layout";
import TargetCompressClient from "@/app/components/tools/target-compress-client";
import BreadcrumbsJsonLd from "@/app/components/seo/breadcrumbs-jsonld";
import { COMPRESS_USE_CASE_ENTRIES } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";
import {
  createPageMetadata,
  resolveSupportedLanguage,
} from "@/app/lib/metadata";
import ToolNextActions from "@/app/components/tools/tool-next-actions";
import { getToolNextActions } from "@/app/lib/tool-next-actions";

const useCaseMetadataVi: Record<
  string,
  { title: string; description: string }
> = {
  "email-attachments": {
    title: "Nén ảnh cho tệp đính kèm email",
    description: "Giảm dung lượng ảnh để đính kèm và gửi email nhanh hơn mà không bị trả lại.",
  },
  gmail: {
    title: "Nén ảnh cho Gmail",
    description: "Tối ưu ảnh cho tệp đính kèm Gmail và tốc độ tải nhanh hơn trong các cuộc hội thoại.",
  },
  whatsapp: {
    title: "Nén ảnh cho WhatsApp",
    description: "Giảm dung lượng ảnh để gửi nhanh hơn và hạn chế lỗi upload trong WhatsApp.",
  },
  telegram: {
    title: "Nén ảnh cho Telegram",
    description: "Tối ưu ảnh để gửi nhanh và giữ cuộc trò chuyện nhẹ hơn trong Telegram.",
  },
  "shopify-product": {
    title: "Nén ảnh cho trang sản phẩm Shopify",
    description: "Tăng tốc trang sản phẩm Shopify với kích thước ảnh đã được tối ưu.",
  },
  "etsy-listing": {
    title: "Nén ảnh cho listing Etsy",
    description: "Tối ưu ảnh listing để Etsy tải nhanh hơn và hiển thị preview rõ hơn.",
  },
  wordpress: {
    title: "Nén ảnh cho upload WordPress",
    description: "Giảm dung lượng ảnh để upload WordPress nhanh hơn và trang nhẹ hơn.",
  },
  "linkedin-banner": {
    title: "Nén ảnh cho banner LinkedIn",
    description: "Tối ưu banner LinkedIn để hiển thị sắc nét và tải nhanh hơn.",
  },
  "shopee-product": {
    title: "Nén ảnh cho sản phẩm Shopee",
    description: "Tối ưu ảnh sản phẩm và banner Shopee để tải nhanh trên di động mà vẫn nét khi phóng to.",
  },
  "tiktok-shop": {
    title: "Nén ảnh cho sản phẩm TikTok Shop",
    description: "Giảm dung lượng ảnh sản phẩm TikTok Shop để đăng tải nhanh và hiển thị mượt trên app.",
  },
  "passport-photo": {
    title: "Nén ảnh thẻ hộ chiếu & CCCD",
    description: "Giảm dung lượng ảnh thẻ, hộ chiếu xuống 30 KB, 50 KB hoặc 100 KB đúng chuẩn cổng nộp hồ sơ.",
  },
  "visa-application": {
    title: "Nén ảnh nộp hồ sơ Visa & kỳ thi",
    description: "Nén ảnh chân dung và giấy tờ đáp ứng giới hạn KB khắt khe trên cổng visa, học bổng và thi cử.",
  },
  "cv-resume": {
    title: "Nén ảnh cho CV & hồ sơ xin việc",
    description: "Thu gọn ảnh đại diện và tài liệu để file CV nhẹ, dễ qua cổng tuyển dụng trực tuyến.",
  },
};

const useCaseMetadataDe: Record<
  string,
  { title: string; description: string }
> = {
  "shopee-product": {
    title: "Bilder für Shopee-Produktseiten komprimieren",
    description: "Shopee-Produktfotos für schnelle mobile Ladezeiten und scharfe Zoom-Ansichten optimieren.",
  },
  "tiktok-shop": {
    title: "Bilder für TikTok-Shop-Angebote komprimieren",
    description: "Produktbilder für TikTok Shop verkleinern, damit Kataloge schnell hochladen und mobil flüssig laden.",
  },
  "passport-photo": {
    title: "Passbilder & Ausweisfotos komprimieren",
    description: "Pass- und Bewerbungsfotos gezielt auf strenge 30-KB-, 50-KB- oder 100-KB-Limits verkleinern.",
  },
  "visa-application": {
    title: "Bilder für Visa- & Prüfungsportale komprimieren",
    description: "Strenge KB-Obergrenzen bei Visa-, Stipendien- und Behördenportalen sicher einhalten.",
  },
  "cv-resume": {
    title: "Fotos für Lebenslauf & Bewerbung komprimieren",
    description: "Bewerbungsfotos verkleinern, damit dein Lebenslauf leicht bleibt und Jobportale ihn problemlos akzeptieren.",
  },
};

export function generateStaticParams() {
  return COMPRESS_USE_CASE_ENTRIES.map((entry) => ({ slug: entry.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  const entry = COMPRESS_USE_CASE_ENTRIES.find((item) => item.slug === slug);
  if (!entry) return {};
  return createPageMetadata({
    locale,
    path: `/compress-image/for/${entry.slug}`,
    title: {
      en: `${entry.title} (Free Online Tool)`,
      vi: `${useCaseMetadataVi[entry.slug]?.title ?? entry.title} - Công cụ online miễn phí`,
      de: useCaseMetadataDe[entry.slug]
        ? `${useCaseMetadataDe[entry.slug].title} (Kostenloses Online-Tool)`
        : undefined,
    },
    description: {
      en: entry.description,
      vi:
        useCaseMetadataVi[entry.slug]?.description ??
        "Tối ưu ảnh cho đúng ngữ cảnh sử dụng với workflow nén ảnh thực tế hơn.",
      de: useCaseMetadataDe[entry.slug]?.description,
    },
  });
}

export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  const entry = COMPRESS_USE_CASE_ENTRIES.find((item) => item.slug === slug);
  if (!entry) notFound();

  const otherEntries = COMPRESS_USE_CASE_ENTRIES.filter(
    (item) => item.slug !== entry.slug
  );
  const languageCode = resolveSupportedLanguage(locale);
  const nextActions = getToolNextActions("target-compress", languageCode);

  return (
    <ToolLayout
      locale={locale}
      schemaPath={`/compress-image/for/${entry.slug}`}
      title={entry.title}
      description={entry.description}
      steps={[
        { title: "Upload Image", description: "Choose the image to optimize." },
        {
          title: "Compress",
          description: `Target a size suitable for ${entry.purpose}.`,
        },
        { title: "Download", description: "Save the optimized file instantly." },
      ]}
      faqs={[...entry.faqs]}
      relatedTools={[
        { name: "Compress Image", path: "/compress-image" },
        { name: "Resize Image", path: "/resize-image" },
      ]}
    >
      <div className="space-y-12">
        <BreadcrumbsJsonLd locale={locale}
          scriptId={`breadcrumbs-compress-${entry.slug}`}
          items={[
            { name: "Home", url: `${SITE_URL}/` },
            { name: "Compress Image", url: `${SITE_URL}/compress-image` },
            {
              name: entry.title,
              url: `${SITE_URL}/compress-image/for/${entry.slug}`,
            },
          ]}
        />

        <TargetCompressClient
          targetSizeKB={
            entry.recommendedSizes[0]?.slug === "1mb"
              ? 1024
              : entry.recommendedSizes[0]?.slug === "2mb"
                ? 2048
                : Number(entry.recommendedSizes[0]?.slug.replace("kb", "")) ||
                  300
          }
          targetLabel={entry.recommendedSizes[0]?.label ?? "300 KB"}
        />

        <ToolNextActions
          title={nextActions.title}
          description={nextActions.description}
          items={nextActions.items}
        />

        <section className="rounded-2xl border border-border bg-card p-6">
          <h3 className="text-lg font-semibold mb-3">
            {`How to optimize for ${entry.purpose}`}
          </h3>
          <div className="space-y-2 text-sm text-muted-foreground">
            {entry.howTo.map((tip) => (
              <p key={tip}>{tip}</p>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card p-6">
          <h3 className="text-lg font-semibold mb-3">
            Recommended target sizes
          </h3>
          <div className="flex flex-wrap gap-3">
            {entry.recommendedSizes.map((size) => (
              <Link
                key={size.slug}
                href={`/compress-image-to/${size.slug}`}
                className="px-4 py-2 rounded-full border border-border bg-secondary/40 text-sm font-medium text-foreground hover:bg-secondary transition-colors"
              >
                {size.label}
              </Link>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card p-6">
          <h3 className="text-lg font-semibold mb-3">Other use cases</h3>
          <div className="flex flex-wrap gap-3">
            {otherEntries.map((item) => (
              <Link
                key={item.slug}
                href={`/compress-image/for/${item.slug}`}
                className="px-4 py-2 rounded-full border border-border bg-secondary/40 text-sm font-medium text-foreground hover:bg-secondary transition-colors"
              >
                {item.title}
              </Link>
            ))}
          </div>
        </section>
      </div>
    </ToolLayout>
  );
}
