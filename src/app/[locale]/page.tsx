import type { Metadata } from "next";
import Script from "next/script";
import { ArrowRight, CheckCircle2, ShieldCheck, Zap, Layers, SlidersHorizontal, Maximize, ArrowLeftRight, Crop, Sparkles } from "lucide-react";
import CompressImageClient from "./(app)/compress-image/compress-image-client";
import { Link } from "@/i18n/navigation";
import { buttonVariants } from "@/app/components/ui/button";
import { ToolDirectory, type DirectoryEntry } from "@/app/components/home/tool-directory";
import { catalogTools, targetLinks, targetLabel } from "@/app/components/layout/tool-catalog";
import BreadcrumbsJsonLd from "@/app/components/seo/breadcrumbs-jsonld";
import { FAQAccordion } from "@/app/components/shared/faq-accordion";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { createPageMetadata, resolveSupportedLanguage } from "@/app/lib/metadata";
import { createMessageTranslator, getNamespaceMessages } from "@/app/lib/namespace-messages";
import { pickText } from "@/lib/localized-text";

const quickTools = [
  { path: "/compress-image", icon: SlidersHorizontal, label: { en: "Advanced Compress", vi: "Nén nâng cao", de: "Erweitert komprimieren" } },
  { path: "/resize-image", icon: Maximize, label: { en: "Resize", vi: "Đổi kích thước", de: "Skalieren" } },
  { path: "#convert-tools", icon: ArrowLeftRight, label: { en: "Convert", vi: "Chuyển đổi", de: "Konvertieren" } },
  { path: "/crop-image", icon: Crop, label: { en: "Crop", vi: "Cắt ảnh", de: "Zuschneiden" } },
  { path: "/upscale-image", icon: Sparkles, label: { en: "Upscale", vi: "Tăng độ nét", de: "Hochskalieren" } },
] as const;

const featuredConvertLinks = [
  { path: "/convert-to-webp/png", label: { en: "PNG to WebP", vi: "PNG sang WebP", de: "PNG in WebP" } },
  { path: "/convert-to-webp/jpg", label: { en: "JPG to WebP", vi: "JPG sang WebP", de: "JPG in WebP" } },
  { path: "/convert-to-jpg/webp", label: { en: "WebP to JPG", vi: "WebP sang JPG", de: "WebP in JPG" } },
] as const;

const faqKeys = ["free", "websiteSpeed", "socialMedia", "specificFileSize"] as const;
const features = [{ key: "lightningFast", icon: Zap }, { key: "privacyFirst", icon: ShieldCheck }, { key: "highQuality", icon: Layers }] as const;
const seoSections = [
  { key: "compressionConversion", href: "/compress-image", bullets: ["websitesAndEmail", "speedOrCompatibility", "realPublishing"] },
  { key: "socialResize", href: "/resize-instagram", bullets: ["skipCanvas", "consistentGraphics", "commonFormats"] },
  { key: "privacyCleanup", href: "/remove-background", bullets: ["removeExif", "cropFocalArea", "cleanerCutouts"] },
  { key: "qualityBoost", href: "/upscale-image", bullets: ["improveClarity", "prepareSmallFiles", "combineWorkflow"] },
] as const;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;

  return createPageMetadata({
    locale,
    path: "/",
    title: {
      en: `${SITE_NAME}: Free Image Compressor, Resizer, Converter, and Crop Tool`,
      vi: `${SITE_NAME}: Công cụ nén, resize, chuyển đổi và crop ảnh miễn phí`,
      de: `${SITE_NAME}: Kostenloses Bildtool für Komprimierung, Größenänderung, Konvertierung und Zuschnitt`,
    },
    description: {
      en: "Free online image tools to compress images, convert JPG, PNG, WebP, and SVG files, remove EXIF metadata, resize photos, crop pictures, remove backgrounds, and upscale images.",
      vi: "Bộ công cụ ảnh online miễn phí để nén ảnh, chuyển đổi JPG, PNG, WebP và SVG, xóa dữ liệu EXIF, đổi kích thước, cắt ảnh, xóa nền và tăng độ nét ảnh.",
      de: "Kostenlose Online-Bildtools zum Komprimieren, Konvertieren von JPG, PNG, WebP und SVG, Entfernen von EXIF-Daten, Skalieren, Zuschneiden, Hintergrundentfernen und Hochskalieren.",
    },
    openGraphDescription: {
      en: "Use one toolkit for image compression, format conversion, resizing, cropping, background removal, and AI upscale workflows.",
      vi: "Dùng một bộ công cụ duy nhất cho nén ảnh, chuyển đổi định dạng, resize, crop, xóa nền và workflow upscale bằng AI.",
      de: "Nutze ein Toolkit für Bildkomprimierung, Formatkonvertierung, Größenänderung, Zuschnitt, Hintergrundentfernung und KI-Upscaling.",
    },
  });
}


export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const languageCode = resolveSupportedLanguage(locale);
  const tHome = createMessageTranslator(await getNamespaceMessages(languageCode, "home"));
  const tCommon = createMessageTranslator(await getNamespaceMessages(languageCode, "common"));
  const withSiteName = { siteName: SITE_NAME };

  const entries: DirectoryEntry[] = catalogTools.map((tool) => {
    const name = tCommon(`navItems.${tool.translationKey}.name`);
    const title = tool.homeCopy ? tHome(`toolCards.${tool.translationKey}.title`) : tool.category === "social" ?
      pickText(locale, { en: `Resize for ${name}`, vi: `Đổi kích thước cho ${name}`, de: `Für ${name} skalieren` }) : name;
    const description = tool.homeCopy ? tHome(`toolCards.${tool.translationKey}.description`) :
      tool.category === "social" ? pickText(locale, { en: "Crop and resize using platform-specific presets.", vi: "Cắt và đổi kích thước theo preset của nền tảng.", de: "Mit plattformspezifischen Vorlagen zuschneiden und skalieren." }) :
      tool.translationKey === "convertToSvg" ? pickText(locale, { en: "Convert images to SVG using server processing.", vi: "Chuyển ảnh sang SVG bằng xử lý máy chủ.", de: "Bilder serverseitig in SVG konvertieren." }) :
      pickText(locale, { en: "Convert images to JPG for broad compatibility.", vi: "Chuyển ảnh sang JPG để tương thích rộng rãi.", de: "Bilder für hohe Kompatibilität in JPG konvertieren." });
    return { path: tool.path, title, description, category: tool.category, popular: tool.popular, keywords: name };
  });
  for (const target of targetLinks) entries.push({
    path: target.path, title: pickText(locale, { en: `Compress to ${target.label}`, vi: `Nén ảnh về ${target.label}`, de: `Auf ${target.label} komprimieren` }),
    description: pickText(locale, { en: "Aim for a specific file size per image.", vi: "Nén từng ảnh theo dung lượng mục tiêu.", de: "Eine bestimmte Dateigröße pro Bild anstreben." }),
    category: "optimize", target: true, keywords: target.label,
  });
  const faqItems = faqKeys.map((key) => ({ q: tHome(`faq.items.${key}.question`), a: tHome(`faq.items.${key}.answer`, withSiteName) }));
  const itemListSchema = { "@context": "https://schema.org", "@type": "ItemList", name: `${SITE_NAME} Tool List`, itemListElement: entries.map((tool, index) => ({
    "@type": "ListItem", position: index + 1, name: tool.title, url: `${SITE_URL}${languageCode === "en" ? "" : "/" + languageCode}${tool.path}`,
  })) };
  const faqSchema = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faqItems.map((item) => ({
    "@type": "Question", name: item.q, acceptedAnswer: { "@type": "Answer", text: item.a },
  })) };

  return (
    <main id="main-content" className="mx-auto w-full max-w-[1280px] space-y-12 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <BreadcrumbsJsonLd locale={locale} scriptId="breadcrumbs-home" items={[{ name: tCommon("breadcrumbs.home"), url: `${SITE_URL}/` }]} />
      <Script id="home-tool-item-list" type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListSchema) }} />
      <Script id="home-faq" type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />

      <section id="quick-compress" aria-labelledby="home-heading" className="mx-auto max-w-5xl scroll-mt-24 space-y-5">
        <div className="space-y-2 text-center">
          <h1 id="home-heading" className="page-title-gradient text-3xl font-semibold tracking-tight sm:text-4xl lg:text-5xl">
            {pickText(locale, { en: "Free Online Image Tools", vi: "Bộ công cụ ảnh trực tuyến miễn phí", de: "Kostenlose Online-Bildtools" })}
          </h1>
          <p className="text-base leading-relaxed text-body">
            {pickText(locale, { en: "Compress, convert, resize, crop and optimize images in one toolkit. Start with quick compression below or choose a dedicated tool.", vi: "Nén, chuyển đổi, thay đổi kích thước, cắt và tối ưu ảnh trong một bộ công cụ. Nén nhanh bên dưới hoặc chọn công cụ chuyên dụng.", de: "Bilder mit einem Toolkit komprimieren, konvertieren, skalieren, zuschneiden und optimieren. Starte unten mit der Schnellkomprimierung oder wähle ein Spezialtool." })}
          </p>
        </div>
        <CompressImageClient compact />
        <nav aria-label={pickText(locale, { en: "Quick image tools", vi: "Công cụ ảnh nhanh", de: "Schnelle Bildtools" })} className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {quickTools.map(({ path, icon: Icon, label }) => {
            const className = "flex min-w-0 flex-col items-center justify-center gap-2 rounded-ui-lg border border-border bg-surface p-3 text-center text-sm font-semibold text-foreground transition-colors hover:border-primary hover:bg-primary-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:p-4 last:col-span-2 md:last:col-span-1";
            const content = <><Icon aria-hidden="true" className="size-6 shrink-0 text-primary" /><span className="max-w-full break-words">{pickText(locale, label)}</span></>;
            return path === "#convert-tools"
              ? <a key={path} href={path} className={className}>{content}</a>
              : <Link key={path} href={path} prefetch={false} className={className}>{content}</Link>;
          })}
        </nav>
        <div className="flex flex-wrap justify-center gap-2">
          <a href="#tools" className={buttonVariants({ variant: "secondary" })}>{pickText(locale, { en: "Browse tools", vi: "Khám phá công cụ", de: "Tools entdecken" })}</a>
        </div>
      </section>
      <ToolDirectory entries={entries} title={pickText(locale, { en: "All image tools", vi: "Tất cả công cụ ảnh", de: "Alle Bildtools" })} description={tHome("toolGrid.description")} />
      <section aria-labelledby="home-toolkit-heading" className="max-w-4xl space-y-2">
        <h2 id="home-toolkit-heading" className="text-2xl font-semibold tracking-tight">
          {pickText(locale, { en: "Free image tools for everyday work", vi: "Bộ công cụ ảnh miễn phí mỗi ngày", de: "Kostenlose Bildtools für jeden Tag" })}
        </h2>
        <p className="text-base leading-relaxed text-body">{tHome("hero.introLead")}{" "}
          <Link href="/compress-image" className="font-medium text-primary hover:underline">{tHome("hero.compressImages")}</Link>{" "}{tHome("hero.forPerformance")}{" "}
          <Link href="/convert-to-webp" className="font-medium text-primary hover:underline">{tHome("hero.convertFormats")}</Link>{", "}
          <Link href="/resize-image" className="font-medium text-primary hover:underline">{tHome("hero.resizePhotos")}</Link>{" "}{tHome("hero.forSocialMediaOr")}{" "}
          <Link href="/crop-image" className="font-medium text-primary hover:underline">{tHome("hero.cropPictures")}</Link>{" "}{tHome("hero.introTail")}
        </p>
      </section>
      <section aria-label={targetLabel(locale)} className="grid gap-3 md:grid-cols-3">
        <article className="rounded-ui-lg border border-border bg-surface p-4 space-y-3">
          <h2 className="text-lg font-semibold">{tHome("popular.compressBySizeTitle")}</h2>
          <p className="text-sm text-body">{tHome("popular.compressBySizeDescription")}</p>
          <div className="flex flex-wrap gap-2">{targetLinks.map((item) => <Link key={item.path} href={item.path} className={buttonVariants({ variant: "secondary", size: "compact" })}>{item.label}</Link>)}</div>
        </article>
        {(["convert", "social"] as const).map((category) => <article key={category} id={category === "convert" ? "convert-tools" : undefined} tabIndex={category === "convert" ? -1 : undefined} className="scroll-mt-24 rounded-ui-lg border border-border bg-surface p-4 space-y-3">
          <h2 className="text-lg font-semibold">{tHome(category === "convert" ? "popular.convertFormatsTitle" : "popular.socialPresetsTitle")}</h2>
          <p className="text-sm text-body">{tHome(category === "convert" ? "popular.convertFormatsDescription" : "popular.socialPresetsDescription")}</p>
          <div className="flex flex-wrap gap-2">
            {entries.filter((entry) => entry.category === category).map((entry) => <Link key={entry.path} href={entry.path} className={buttonVariants({ variant: "secondary", size: "compact" })}>{entry.title}</Link>)}
            {category === "convert" && featuredConvertLinks.map((item) => <Link key={item.path} href={item.path} className={buttonVariants({ variant: "secondary", size: "compact" })}>{pickText(locale, item.label)}</Link>)}
          </div>
        </article>)}
      </section>
      <section className="space-y-4 border-t border-border pt-8">
        <h2 className="text-2xl font-semibold">{tHome("features.title", withSiteName)}</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {features.map(({ key, icon: Icon }) => <article key={key} className="rounded-ui-lg border border-border bg-surface p-4">
            <Icon aria-hidden="true" className="mb-3 size-6 text-primary" />
            <h3 className="font-semibold">{tHome(`features.items.${key}.title`)}</h3>
            <p className="mt-2 text-sm text-body">{tHome(`features.items.${key}.description`)}</p>
          </article>)}
        </div>
        <p className="text-sm text-muted-foreground">{pickText(locale, { en: "Most editing tools run locally. Compression, SVG conversion and AI upscale use server processing.", vi: "Phần lớn công cụ chỉnh sửa chạy trên thiết bị. Nén ảnh, chuyển SVG và tăng độ phân giải AI xử lý trên máy chủ.", de: "Die meisten Bearbeitungstools laufen lokal. Komprimierung, SVG-Konvertierung und KI-Upscaling werden serverseitig verarbeitet." })}</p>
      </section>
      <section className="space-y-4 border-t border-border pt-8">
        <h2 className="text-2xl font-semibold">{tHome("spotlight.title")}</h2>
        <p className="max-w-4xl text-sm leading-7 text-body">{tHome("spotlight.from")}{" "}<Link href="/compress-image" className="text-primary hover:underline">{tHome("spotlight.imageCompression")}</Link>{" "}{tHome("spotlight.and")}{" "}<Link href="/convert-to-webp" className="text-primary hover:underline">{tHome("spotlight.formatConversion")}</Link>{" "}{tHome("spotlight.to")}{" "}<Link href="/remove-background" className="text-primary hover:underline">{tHome("spotlight.backgroundRemoval")}</Link>{tHome("spotlight.descriptionTail", withSiteName)}</p>
        <p className="max-w-4xl text-sm leading-7 text-body">{tHome("spotlight.description")}</p>
        <ul className="grid gap-2 sm:grid-cols-3">{["pageSpeed", "batchProcessing", "realTasks"].map((key) => <li key={key} className="flex items-start gap-2 text-sm text-body"><CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />{tHome(`spotlight.bullets.${key}`)}</li>)}</ul>
      </section>
      <section className="space-y-4 border-t border-border pt-8">
        <h2 className="text-2xl font-semibold">{tHome("overview.title")}</h2>
        <p className="max-w-4xl text-sm leading-7 text-body">{tHome("overview.subtitlePrefix", withSiteName)}{" "}<Link href="/compress-image" className="text-primary hover:underline">{tHome("overview.freeImageCompressor")}</Link>{" "}{tHome("overview.toAn")}{" "}<Link href="/upscale-image" className="text-primary hover:underline">{tHome("overview.aiImageUpscaler")}</Link>.</p>
        <p className="max-w-4xl text-sm leading-7 text-body">{tHome("overview.description")}</p>
        <div className="grid gap-4 md:grid-cols-2">
          {seoSections.map((section) => <article key={section.key} className="space-y-3 rounded-ui-lg border border-border bg-surface p-4 sm:p-6">
            <p className="text-xs font-medium text-primary">{tHome(`seoSections.${section.key}.eyebrow`)}</p>
            <h3 className="text-lg font-semibold">{tHome(`seoSections.${section.key}.title`)}</h3>
            <p className="text-sm leading-relaxed text-body">{tHome(`seoSections.${section.key}.description`, withSiteName)}</p>
            <ul className="space-y-2">{section.bullets.map((bullet) => <li key={bullet} className="flex gap-2 text-sm text-body"><CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />{tHome(`seoSections.${section.key}.bullets.${bullet}`)}</li>)}</ul>
            <Link href={section.href} className={buttonVariants({ variant: "ghost", size: "compact", className: "px-0" })}>{tHome(`seoSections.${section.key}.cta`)}<ArrowRight aria-hidden="true" className="size-4" /></Link>
          </article>)}
        </div>
      </section>
      <section className="space-y-4 border-t border-border pt-8">
        <h2 className="text-2xl font-semibold">{tHome("faq.title")}</h2>
        <FAQAccordion items={faqItems} />
      </section>
    </main>
  );
}
