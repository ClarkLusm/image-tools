import { resolveSupportedLanguage } from "@/app/lib/metadata";

export const BLOG_SLUGS = [
  "webp-vs-jpg-vs-png",
  "how-to-upload-webp-wordpress-shopify",
  "what-is-exif-and-why-remove-it",
  "how-to-check-if-photo-has-gps",
] as const;

export type BlogSlug = (typeof BLOG_SLUGS)[number];
export type BlogCluster = "webp" | "exif";

export type BlogPostMeta = {
  slug: BlogSlug;
  cluster: BlogCluster;
  publishedAt: string;
  updatedAt: string;
  readingMinutes: number;
  primaryToolHref: string;
  relatedToolPaths: string[];
  relatedPostSlugs: BlogSlug[];
};

export const BLOG_POST_META: Record<BlogSlug, BlogPostMeta> = {
  "webp-vs-jpg-vs-png": {
    slug: "webp-vs-jpg-vs-png",
    cluster: "webp",
    publishedAt: "2026-12-11",
    updatedAt: "2026-12-11",
    readingMinutes: 5,
    primaryToolHref: "/convert-to-webp",
    relatedToolPaths: [
      "/convert-to-webp/png",
      "/convert-to-webp/jpg",
      "/convert-to-jpg/webp",
      "/compress-image",
    ],
    relatedPostSlugs: [
      "how-to-upload-webp-wordpress-shopify",
      "what-is-exif-and-why-remove-it",
    ],
  },
  "how-to-upload-webp-wordpress-shopify": {
    slug: "how-to-upload-webp-wordpress-shopify",
    cluster: "webp",
    publishedAt: "2026-12-11",
    updatedAt: "2026-12-11",
    readingMinutes: 6,
    primaryToolHref: "/convert-to-webp",
    relatedToolPaths: [
      "/convert-to-webp/jpg",
      "/convert-to-webp/png",
      "/resize-image",
      "/compress-image",
    ],
    relatedPostSlugs: [
      "webp-vs-jpg-vs-png",
      "what-is-exif-and-why-remove-it",
    ],
  },
  "what-is-exif-and-why-remove-it": {
    slug: "what-is-exif-and-why-remove-it",
    cluster: "exif",
    publishedAt: "2026-12-11",
    updatedAt: "2026-12-11",
    readingMinutes: 5,
    primaryToolHref: "/remove-metadata",
    relatedToolPaths: [
      "/remove-metadata",
      "/compress-image",
      "/resize-image",
      "/convert-to-webp",
    ],
    relatedPostSlugs: [
      "how-to-check-if-photo-has-gps",
      "webp-vs-jpg-vs-png",
    ],
  },
  "how-to-check-if-photo-has-gps": {
    slug: "how-to-check-if-photo-has-gps",
    cluster: "exif",
    publishedAt: "2026-12-11",
    updatedAt: "2026-12-11",
    readingMinutes: 5,
    primaryToolHref: "/remove-metadata",
    relatedToolPaths: [
      "/remove-metadata",
      "/compress-image",
      "/convert-to-jpg",
      "/convert-to-webp",
    ],
    relatedPostSlugs: [
      "what-is-exif-and-why-remove-it",
      "how-to-upload-webp-wordpress-shopify",
    ],
  },
};

export type BlogTable = {
  headers: string[];
  rows: string[][];
};

export type BlogSection = {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
};

export type BlogPostCopy = {
  metaTitle: string;
  metaDescription: string;
  title: string;
  excerpt: string;
  categoryLabel: string;
  keyTakeaways: string[];
  table?: BlogTable;
  sections: BlogSection[];
  primaryTool: {
    title: string;
    description: string;
    ctaLabel: string;
  };
  relatedToolLabels: string[];
};

export type BlogDictionary = {
  hub: {
    metaTitle: string;
    metaDescription: string;
    badge: string;
    title: string;
    description: string;
    allGuidesLabel: string;
    webpClusterTitle: string;
    exifClusterTitle: string;
    readArticleLabel: string;
    readingTimeTemplate: string;
    quickToolsTitle: string;
    quickToolsDescription: string;
  };
  articleUi: {
    backToBlog: string;
    updatedLabel: string;
    keyTakeawaysTitle: string;
    relatedToolsTitle: string;
    relatedGuidesTitle: string;
    homeBreadcrumb: string;
    blogBreadcrumb: string;
  };
  posts: Record<BlogSlug, BlogPostCopy>;
};

export type LocalizedBlogPost = BlogPostMeta & BlogPostCopy;

const loaders = {
  en: () => import("@/messages/en/blog.json"),
  vi: () => import("@/messages/vi/blog.json"),
  de: () => import("@/messages/de/blog.json"),
} satisfies Record<"en" | "vi" | "de", () => Promise<{ default: BlogDictionary }>>;

export function isBlogSlug(value: string): value is BlogSlug {
  return (BLOG_SLUGS as readonly string[]).includes(value);
}

export async function getBlogDictionary(locale: string): Promise<BlogDictionary> {
  const languageCode = resolveSupportedLanguage(locale);
  return (await loaders[languageCode]()).default;
}

export async function getAllBlogPosts(locale: string): Promise<LocalizedBlogPost[]> {
  const dict = await getBlogDictionary(locale);
  return BLOG_SLUGS.map((slug) => ({
    ...BLOG_POST_META[slug],
    ...dict.posts[slug],
  }));
}

export async function getBlogPostsByCluster(
  locale: string,
  cluster: BlogCluster,
): Promise<LocalizedBlogPost[]> {
  const posts = await getAllBlogPosts(locale);
  return posts.filter((post) => post.cluster === cluster);
}

export async function getBlogPost(
  slug: string,
  locale: string,
): Promise<LocalizedBlogPost | null> {
  if (!isBlogSlug(slug)) {
    return null;
  }
  const dict = await getBlogDictionary(locale);
  return {
    ...BLOG_POST_META[slug],
    ...dict.posts[slug],
  };
}
