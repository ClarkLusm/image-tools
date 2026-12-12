import type { Metadata } from "next";
import Script from "next/script";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2, Clock } from "lucide-react";
import { Link } from "@/i18n/navigation";
import BreadcrumbsJsonLd from "@/app/components/seo/breadcrumbs-jsonld";
import LinkedRichText from "@/app/components/shared/linked-rich-text";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import {
  buildLocaleUrl,
  createPageMetadata,
  resolveSupportedLanguage,
} from "@/app/lib/metadata";
import {
  BLOG_SLUGS,
  getBlogDictionary,
  getBlogPost,
} from "@/app/lib/blog";

export function generateStaticParams() {
  return BLOG_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const post = await getBlogPost(slug, locale);

  if (!post) {
    return {};
  }

  const base = await createPageMetadata({
    locale,
    path: `/blog/${post.slug}`,
    title: post.metaTitle,
    description: post.metaDescription,
    openGraphTitle: post.metaTitle,
    openGraphDescription: post.metaDescription,
  });

  return {
    ...base,
    openGraph: {
      ...base.openGraph,
      type: "article",
      publishedTime: post.publishedAt,
      modifiedTime: post.updatedAt,
    },
  };
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  const post = await getBlogPost(slug, locale);

  if (!post) {
    notFound();
  }

  const languageCode = resolveSupportedLanguage(locale);
  const dict = await getBlogDictionary(locale);
  const canonicalUrl = buildLocaleUrl(languageCode, `/blog/${post.slug}`);

  const relatedPosts = (
    await Promise.all(
      post.relatedPostSlugs.map((relatedSlug) =>
        getBlogPost(relatedSlug, locale),
      ),
    )
  ).filter((item): item is NonNullable<typeof item> => item !== null);

  const articleSchema = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.metaDescription,
    datePublished: post.publishedAt,
    dateModified: post.updatedAt,
    inLanguage: languageCode,
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": canonicalUrl,
    },
    author: {
      "@type": "Organization",
      name: SITE_NAME,
      url: SITE_URL,
    },
    publisher: {
      "@type": "Organization",
      name: SITE_NAME,
      url: SITE_URL,
    },
  };

  return (
    <main className="min-h-screen bg-background py-10 lg:py-16">
      <BreadcrumbsJsonLd
        locale={locale}
        scriptId={`breadcrumbs-blog-${post.slug}`}
        items={[
          { name: dict.articleUi.homeBreadcrumb, url: `${SITE_URL}/` },
          { name: dict.articleUi.blogBreadcrumb, url: `${SITE_URL}/blog` },
          { name: post.title, url: `${SITE_URL}/blog/${post.slug}` },
        ]}
      />
      <Script
        id={`article-jsonld-${post.slug}`}
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema) }}
      />

      <article className="mx-auto w-full max-w-[992px] px-4 sm:px-6">
        <Link
          href="/blog"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-primary"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          {dict.articleUi.backToBlog}
        </Link>

        <header className="mt-6 border-b border-border pb-8">
          <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-muted-foreground">
            <span className="rounded-full bg-primary/10 px-3 py-1 font-semibold text-primary">
              {post.categoryLabel}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock aria-hidden="true" className="h-3.5 w-3.5" />
              {dict.hub.readingTimeTemplate.replace(
                "{minutes}",
                String(post.readingMinutes),
              )}
            </span>
            <span>
              {dict.articleUi.updatedLabel}: {post.updatedAt}
            </span>
          </div>

          <h1 className="page-title-gradient mt-4 text-3xl font-display font-extrabold tracking-tight md:text-4xl">
            {post.title}
          </h1>
          <p className="mt-4 text-base leading-7 text-muted-foreground md:text-lg">
            {post.excerpt}
          </p>
        </header>

        <section
          aria-labelledby="key-takeaways"
          className="mt-8 rounded-2xl border border-primary/20 bg-primary/[0.05] p-6"
        >
          <h2
            id="key-takeaways"
            className="text-base font-display font-bold text-foreground"
          >
            {dict.articleUi.keyTakeawaysTitle}
          </h2>
          <ul className="mt-3 space-y-2.5">
            {post.keyTakeaways.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2.5 text-sm leading-6 text-foreground/90"
              >
                <CheckCircle2
                  aria-hidden="true"
                  className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>

        {post.table && (
          <div className="mt-8 overflow-x-auto rounded-2xl border border-border bg-surface">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-secondary/40">
                  {post.table.headers.map((header) => (
                    <th
                      key={header}
                      scope="col"
                      className="px-4 py-3 font-semibold text-foreground"
                    >
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {post.table.rows.map((row) => (
                  <tr key={row[0]}>
                    {row.map((cell, index) => (
                      <td
                        key={`${row[0]}-${index}`}
                        className={`px-4 py-3 align-top leading-6 ${
                          index === 0
                            ? "font-semibold text-foreground"
                            : "text-muted-foreground"
                        }`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-10 space-y-10">
          {post.sections.map((section) => (
            <section key={section.heading} className="space-y-4">
              <h2 className="text-2xl font-display font-bold text-foreground">
                {section.heading}
              </h2>
              {section.paragraphs.map((paragraph) => (
                <LinkedRichText
                  key={paragraph}
                  text={paragraph}
                  className="text-base leading-7 text-body"
                />
              ))}
              {section.bullets && section.bullets.length > 0 && (
                <ul className="space-y-2 pl-1">
                  {section.bullets.map((bullet) => (
                    <li
                      key={bullet}
                      className="flex items-start gap-2.5 text-sm leading-6 text-muted-foreground"
                    >
                      <CheckCircle2
                        aria-hidden="true"
                        className="mt-1 h-4 w-4 shrink-0 text-primary"
                      />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>

        <section className="mt-12 rounded-2xl border border-primary/25 bg-gradient-to-r from-primary/[0.08] via-surface to-surface p-6 md:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-2xl">
              <h2 className="text-xl font-display font-bold text-foreground">
                {post.primaryTool.title}
              </h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {post.primaryTool.description}
              </p>
            </div>
            <Link
              href={post.primaryToolHref}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95"
            >
              {post.primaryTool.ctaLabel}
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </div>
        </section>

        <section className="mt-10 border-t border-border pt-8">
          <h2 className="text-lg font-display font-bold text-foreground">
            {dict.articleUi.relatedToolsTitle}
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {post.relatedToolPaths.map((toolPath, index) => (
              <Link
                key={toolPath}
                href={toolPath}
                prefetch={false}
                className="group flex items-center justify-between gap-2 rounded-xl border border-border bg-surface px-4 py-3 text-sm font-medium text-foreground transition-colors hover:border-primary hover:bg-primary-soft hover:text-primary"
              >
                <span>{post.relatedToolLabels[index] ?? toolPath}</span>
                <ArrowRight
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary"
                />
              </Link>
            ))}
          </div>
        </section>

        {relatedPosts.length > 0 && (
          <section className="mt-10 border-t border-border pt-8">
            <h2 className="text-lg font-display font-bold text-foreground">
              {dict.articleUi.relatedGuidesTitle}
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {relatedPosts.map((related) => (
                <Link
                  key={related.slug}
                  href={`/blog/${related.slug}`}
                  className="group rounded-2xl border border-border bg-card p-5 transition-colors hover:border-primary/50"
                >
                  <span className="text-xs font-semibold text-primary">
                    {related.categoryLabel}
                  </span>
                  <h3 className="mt-2 text-base font-semibold leading-snug text-foreground group-hover:text-primary">
                    {related.title}
                  </h3>
                  <p className="mt-2 line-clamp-2 text-xs leading-5 text-muted-foreground">
                    {related.excerpt}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}
      </article>
    </main>
  );
}
