import Script from "next/script";
import { buildLocaleUrl, resolveSupportedLanguage } from "@/app/lib/metadata";
import { SITE_URL } from "@/lib/site";

type BreadcrumbItem = {
  name: string;
  url: string;
};

type BreadcrumbsJsonLdProps = {
  items: BreadcrumbItem[];
  scriptId: string;
  locale: string;
};

/** Existing breadcrumb inputs are canonical, unprefixed site URLs. Keep external
 * destinations unchanged and avoid duplicating a locale prefix on localized URLs. */
export function localizeBreadcrumbUrl(value: string, locale: string) {
  const url = new URL(value, SITE_URL);
  if (url.origin !== new URL(SITE_URL).origin) return value;
  const path = url.pathname.replace(/^\/(?:en|vi|de)(?=\/|$)/, "") || "/";
  return buildLocaleUrl(resolveSupportedLanguage(locale), path) + url.search + url.hash;
}

export default function BreadcrumbsJsonLd({
  items,
  scriptId,
  locale,
}: BreadcrumbsJsonLdProps) {
  const payload = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: localizeBreadcrumbUrl(item.url, locale),
    })),
  };

  return (
    <Script
      id={scriptId}
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(payload) }}
    />
  );
}
