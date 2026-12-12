import { describe, expect, it } from "vitest";
import {
  BLOG_SLUGS,
  getAllBlogPosts,
  getBlogPost,
  getBlogPostsByCluster,
  isBlogSlug,
} from "./blog";

const locales = ["en", "vi", "de"] as const;

describe("blog content registry", () => {
  it("loads all 4 cluster posts across en, vi, and de with valid tool links", async () => {
    for (const locale of locales) {
      const posts = await getAllBlogPosts(locale);
      expect(posts).toHaveLength(BLOG_SLUGS.length);

      for (const post of posts) {
        expect(post.metaTitle.length).toBeGreaterThan(20);
        expect(post.metaDescription.length).toBeGreaterThan(60);
        expect(post.keyTakeaways.length).toBeGreaterThanOrEqual(3);
        expect(post.sections.length).toBeGreaterThanOrEqual(4);
        expect(post.primaryToolHref.startsWith("/")).toBe(true);
        expect(post.relatedToolLabels).toHaveLength(post.relatedToolPaths.length);

        for (const relatedSlug of post.relatedPostSlugs) {
          expect(isBlogSlug(relatedSlug)).toBe(true);
          expect(relatedSlug).not.toBe(post.slug);
        }
      }
    }
  });

  it("groups posts cleanly into webp and exif clusters and rejects unknown slugs", async () => {
    const webp = await getBlogPostsByCluster("vi", "webp");
    const exif = await getBlogPostsByCluster("vi", "exif");

    expect(webp.map((post) => post.slug)).toEqual([
      "webp-vs-jpg-vs-png",
      "how-to-upload-webp-wordpress-shopify",
    ]);
    expect(exif.map((post) => post.slug)).toEqual([
      "what-is-exif-and-why-remove-it",
      "how-to-check-if-photo-has-gps",
    ]);
    expect(await getBlogPost("non-existent-post", "en")).toBeNull();
  });
});
