import type { Metadata } from "next";
import Script from "next/script";
import { ArrowRight, BookOpen, Clock, ShieldCheck, Sparkles } from "lucide-react";
import { Link } from "@/i18n/navigation";
import BreadcrumbsJsonLd from "@/app/components/seo/breadcrumbs-jsonld";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import {
  buildLocaleUrl,
  createPageMetadata,
  resolveSupportedLanguage,
} from "@/app/lib/metadata";
import { getAllBlogPosts, getBlogDictionary } from "@/app/lib/blog";
import { pickText } from "@/lib/localized-text";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const dict = await getBlogDictionary(locale);

  return createPageMetadata({
    locale,
    path: "/blog",
    title: dict.hub.metaTitle,
    description: dict.hub.metaDescription,
    openGraphTitle: dict.hub.metaTitle,
    openGraphDescription: dict.hub.metaDescription,
  });
}

export default async function BlogPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const languageCode = resolveSupportedLanguage(locale);
  const dict = await getBlogDictionary(locale);
  const posts = await getAllBlogPosts(locale);
  const webpPosts = posts.filter((post) => post.cluster === "webp");
  const exifPosts = posts.filter((post) => post.cluster === "exif");

  const itemListSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `${SITE_NAME} Blog`,
    itemListElement: posts.map((post, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: post.title,
      url: buildLocaleUrl(languageCode, `/blog/${post.slug}`),
    })),
  };

  const quickTools = [
    {
      href: "/convert-to-webp",
      label: pickText(locale, { en: "Convert to WebP", vi: "Chuyển sang WebP", de: "In WebP konvertieren" }),
    },
    {
      href: "/convert-to-webp/png",
      label: pickText(locale, { en: "PNG to WebP", vi: "PNG sang WebP", de: "PNG in WebP" }),
    },
    {
      href: "/convert-to-jpg/webp",
      label: pickText(locale, { en: "WebP to JPG", vi: "WebP sang JPG", de: "WebP in JPG" }),
    },
    {
      href: "/remove-metadata",
      label: pickText(locale, { en: "Remove EXIF", vi: "Xóa dữ liệu EXIF", de: "EXIF entfernen" }),
    },
    {
      href: "/convert-to-svg",
      label: pickText(locale, { en: "Convert to SVG", vi: "Chuyển sang SVG", de: "In SVG konvertieren" }),
    },
  ];

  const clusters = [
    {
      id: "webp-guides",
      title: dict.hub.webpClusterTitle,
      icon: Sparkles,
      posts: webpPosts,
    },
    {
      id: "exif-guides",
      title: dict.hub.exifClusterTitle,
      icon: ShieldCheck,
      posts: exifPosts,
    },
  ];

  return (
    <main className="min-h-screen bg-background py-10 lg:py-16">
      <BreadcrumbsJsonLd
        locale={locale}
        scriptId="breadcrumbs-blog"
        items={[
          { name: dict.articleUi.homeBreadcrumb, url: `${SITE_URL}/` },
          { name: dict.articleUi.blogBreadcrumb, url: `${SITE_URL}/blog` },
        ]}
      />
      <Script
        id="blog-item-list"
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListSchema) }}
      />

      <div className="mx-auto w-full max-w-5xl px-4 sm:px-6">
        <section className="rounded-3xl border border-border bg-surface px-6 py-9 shadow-sm md:px-10 md:py-12">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-sm font-semibold text-primary">
              <BookOpen aria-hidden="true" className="h-4 w-4" />
              {dict.hub.badge}
            </div>
            <h1 className="page-title-gradient mt-4 text-3xl font-display font-extrabold tracking-tight md:text-5xl">
              {dict.hub.title}
            </h1>
            <p className="mt-4 text-base leading-7 text-muted-foreground md:text-lg">
              {dict.hub.description}
            </p>
          </div>
        </section>

        <div className="mt-12 space-y-12">
          {clusters.map((cluster) => {
            const ClusterIcon = cluster.icon;
            return (
              <section key={cluster.id} aria-labelledby={cluster.id}>
                <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.14em] text-primary">
                  <ClusterIcon aria-hidden="true" className="h-4 w-4" />
                  <h2 id={cluster.id}>{cluster.title}</h2>
                </div>
                <div className="mt-5 grid gap-5 md:grid-cols-2">
                  {cluster.posts.map((post) => (
                    <article
                      key={post.slug}
                      className="group flex flex-col justify-between rounded-2xl border border-border bg-card p-6 transition-colors hover:border-primary/50"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-muted-foreground">
                          <span className="rounded-full bg-primary/10 px-2.5 py-0.5 font-semibold text-primary">
                            {post.categoryLabel}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                            {dict.hub.readingTimeTemplate.replace(
                              "{minutes}",
                              String(post.readingMinutes),
                            )}
                          </span>
                        </div>
                        <h3 className="mt-4 text-xl font-display font-bold leading-snug text-foreground group-hover:text-primary">
                          <Link
                            href={`/blog/${post.slug}`}
                            className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                          >
                            {post.title}
                          </Link>
                        </h3>
                        <p className="mt-3 text-sm leading-6 text-muted-foreground">
                          {post.excerpt}
                        </p>
                      </div>

                      <div className="mt-6 flex items-center justify-between border-t border-border/60 pt-4">
                        <Link
                          href={`/blog/${post.slug}`}
                          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
                        >
                          {dict.hub.readArticleLabel}
                          <ArrowRight
                            aria-hidden="true"
                            className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                          />
                        </Link>
                        <Link
                          href={post.primaryToolHref}
                          prefetch={false}
                          className="text-xs font-medium text-muted-foreground hover:text-primary hover:underline"
                        >
                          {post.primaryTool.ctaLabel}
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            );
          })}
        </div>

        <section className="mt-14 rounded-2xl border border-border bg-surface p-6 md:p-8">
          <h2 className="text-xl font-display font-bold text-foreground">
            {dict.hub.quickToolsTitle}
          </h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {dict.hub.quickToolsDescription}
          </p>
          <div className="mt-5 flex flex-wrap gap-2.5">
            {quickTools.map((tool) => (
              <Link
                key={tool.href}
                href={tool.href}
                prefetch={false}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:border-primary hover:bg-primary-soft hover:text-primary"
              >
                {tool.label}
                <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
              </Link>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
