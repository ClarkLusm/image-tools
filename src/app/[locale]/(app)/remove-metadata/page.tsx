import { Laptop, Monitor, Smartphone } from "lucide-react";
import { ToolLayout } from "@/app/components/layout/tool-layout";
import RemoveMetadataClient from "./remove-metadata-client";
import BreadcrumbsJsonLd from "@/app/components/seo/breadcrumbs-jsonld";
import LinkedRichText from "@/app/components/shared/linked-rich-text";
import { SITE_URL } from "@/lib/site";
import {
  createPageMetadata,
  resolveSupportedLanguage,
} from "@/app/lib/metadata";
import ToolNextActions from "@/app/components/tools/tool-next-actions";
import { getToolNextActions } from "@/app/lib/tool-next-actions";
import RelatedBlogGuides from "@/app/components/blog/related-blog-guides";
import { getRemoveMetadataContent } from "./content";

const platformIcons = [Smartphone, Monitor, Laptop] as const;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const content = await getRemoveMetadataContent(locale);

  return createPageMetadata({
    locale,
    path: "/remove-metadata",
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
  const content = await getRemoveMetadataContent(locale);
  const languageCode = resolveSupportedLanguage(locale);
  const nextActions = getToolNextActions("remove-metadata", languageCode);

  return (
    <ToolLayout
      locale={locale}
      schemaPath="/remove-metadata"
      title={content.title}
      description={content.description}
      steps={content.steps}
      faqs={content.faqs}
      relatedTools={content.relatedTools}
    >
      <div className="space-y-10">
        <BreadcrumbsJsonLd
          locale={locale}
          scriptId="breadcrumbs-remove-metadata"
          items={[
            { name: content.breadcrumbs.home, url: `${SITE_URL}/` },
            {
              name: content.breadcrumbs.current,
              url: `${SITE_URL}/remove-metadata`,
            },
          ]}
        />

        <RemoveMetadataClient />

        <ToolNextActions
          title={nextActions.title}
          description={nextActions.description}
          items={nextActions.items}
        />

        <section className="mt-16 space-y-12">
          <div className="max-w-3xl">
            <h2 className="text-2xl font-display font-bold text-foreground">
              {content.quickGuide.title}
            </h2>
            <p className="mt-2 leading-7 text-muted-foreground">
              {content.quickGuide.description}
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
            {content.highlights.map((item) => (
              <article
                key={item.title}
                className="rounded-2xl border border-border/80 bg-card p-5"
              >
                <h3 className="text-lg font-semibold text-foreground">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-7 text-muted-foreground">
                  {item.description}
                </p>
              </article>
            ))}
          </div>

          <section className="space-y-5 rounded-2xl border border-border bg-surface p-6 md:p-8">
            <div className="max-w-3xl">
              <h2 className="text-2xl font-display font-bold text-foreground">
                {content.deviceGuide.title}
              </h2>
              <p className="mt-2 leading-7 text-muted-foreground">
                {content.deviceGuide.description}
              </p>
            </div>
            <div className="grid gap-5 lg:grid-cols-3">
              {content.deviceGuide.platforms.map((platform, index) => {
                const Icon = platformIcons[index % platformIcons.length];
                return (
                  <article
                    key={platform.name}
                    className="rounded-2xl border border-border/80 bg-background p-5"
                  >
                    <div className="mb-3 flex items-center gap-2.5">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <Icon aria-hidden="true" className="h-4 w-4" />
                      </span>
                      <h3 className="text-lg font-semibold text-foreground">
                        {platform.name}
                      </h3>
                    </div>
                    <p className="text-sm leading-7 text-muted-foreground">
                      {platform.steps}
                    </p>
                  </article>
                );
              })}
            </div>
          </section>

          <div className="grid gap-8 lg:grid-cols-2">
            {content.sections.map((section) => (
              <article
                key={section.title}
                className="rounded-2xl border border-border bg-background p-6"
              >
                <h2 className="text-2xl font-display font-bold text-foreground">
                  {section.title}
                </h2>
                {section.paragraphs.map((paragraph) => (
                  <LinkedRichText
                    key={paragraph}
                    text={paragraph}
                    className="mt-3 leading-7 text-muted-foreground"
                  />
                ))}
              </article>
            ))}
          </div>

          <RelatedBlogGuides locale={locale} cluster="exif" />
        </section>
      </div>
    </ToolLayout>
  );
}
