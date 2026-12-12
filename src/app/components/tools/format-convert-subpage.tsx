import { ToolLayout } from "@/app/components/layout/tool-layout";
import FormatConvertClient from "@/app/components/tools/format-convert-client";
import FormatConvertNextActions from "@/app/components/tools/format-convert-next-actions";
import BreadcrumbsJsonLd from "@/app/components/seo/breadcrumbs-jsonld";
import LinkedRichText from "@/app/components/shared/linked-rich-text";
import RelatedBlogGuides from "@/app/components/blog/related-blog-guides";
import type { BlogCluster } from "@/app/lib/blog";
import { SITE_URL } from "@/lib/site";

export type FormatConvertSubpageContent = {
  metaTitle: string;
  metaDescription: string;
  title: string;
  description: string;
  breadcrumbs: {
    home: string;
    parent: string;
    current: string;
  };
  converter: {
    buttonLabel: string;
    note: string;
  };
  steps: { title: string; description: string }[];
  faqs: { q: string; a: string }[];
  relatedTools: { name: string; path: string }[];
  quickGuide: {
    title: string;
    description: string;
  };
  highlights: { title: string; description: string }[];
  sections: {
    title: string;
    paragraphs: string[];
  }[];
};

type FormatConvertSubpageProps = {
  locale: string;
  path: string;
  parentPath: string;
  task: "convert-to-png" | "convert-to-jpg" | "convert-to-webp" | "convert-to-svg";
  accept: Record<string, string[]>;
  outputExt: string;
  outputMime: string;
  qualityDefault?: number;
  showQuality?: boolean;
  content: FormatConvertSubpageContent;
  blogCluster?: BlogCluster;
};

export default function FormatConvertSubpage({
  locale,
  path,
  parentPath,
  task,
  accept,
  outputExt,
  outputMime,
  qualityDefault = 0.9,
  showQuality = true,
  content,
  blogCluster,
}: FormatConvertSubpageProps) {
  return (
    <ToolLayout
      locale={locale}
      schemaPath={path}
      title={content.title}
      description={content.description}
      steps={content.steps}
      faqs={content.faqs}
      relatedTools={content.relatedTools}
    >
      <div className="space-y-10">
        <BreadcrumbsJsonLd
          locale={locale}
          scriptId={`breadcrumbs-${path.replace(/\//g, "-").replace(/^-/, "")}`}
          items={[
            { name: content.breadcrumbs.home, url: `${SITE_URL}/` },
            { name: content.breadcrumbs.parent, url: `${SITE_URL}${parentPath}` },
            { name: content.breadcrumbs.current, url: `${SITE_URL}${path}` },
          ]}
        />

        <FormatConvertClient
          task={task}
          accept={accept}
          outputExt={outputExt}
          outputMime={outputMime}
          qualityDefault={qualityDefault}
          showQuality={showQuality}
          buttonLabel={content.converter.buttonLabel}
          note={content.converter.note}
          autoProcessOnSelect
        />

        <FormatConvertNextActions
          locale={locale}
          task={task}
          className="mt-10"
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

          {blogCluster && (
            <RelatedBlogGuides locale={locale} cluster={blogCluster} />
          )}
        </section>
      </div>
    </ToolLayout>
  );
}
