import { ArrowRight, BookOpen } from "lucide-react";
import { Link } from "@/i18n/navigation";
import {
  getBlogDictionary,
  getBlogPostsByCluster,
  type BlogCluster,
} from "@/app/lib/blog";

type RelatedBlogGuidesProps = {
  locale: string;
  cluster: BlogCluster;
};

export default async function RelatedBlogGuides({
  locale,
  cluster,
}: RelatedBlogGuidesProps) {
  const [dict, posts] = await Promise.all([
    getBlogDictionary(locale),
    getBlogPostsByCluster(locale, cluster),
  ]);

  if (!posts.length) {
    return null;
  }

  return (
    <section className="rounded-2xl border border-border bg-surface p-6">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
        <BookOpen aria-hidden="true" className="h-4 w-4" />
        <span>{dict.articleUi.relatedGuidesTitle}</span>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {posts.map((post) => (
          <Link
            key={post.slug}
            href={`/blog/${post.slug}`}
            className="group flex flex-col justify-between rounded-xl border border-border bg-background p-4 transition-colors hover:border-primary/50"
          >
            <div>
              <h3 className="text-base font-semibold leading-snug text-foreground group-hover:text-primary">
                {post.title}
              </h3>
              <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
                {post.excerpt}
              </p>
            </div>
            <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary">
              {dict.hub.readArticleLabel}
              <ArrowRight
                aria-hidden="true"
                className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
              />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
