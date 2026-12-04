import type { MetadataRoute } from "next";
import { buildLocaleUrl } from "@/app/lib/metadata";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
    },
    sitemap: buildLocaleUrl("en", "/sitemap.xml"),
  };
}
