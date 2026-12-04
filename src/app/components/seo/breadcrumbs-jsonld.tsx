import Script from "next/script";
import { localizeBreadcrumbUrl } from "@/app/lib/metadata";

type BreadcrumbItem = {
  name: string;
  url: string;
};

type BreadcrumbsJsonLdProps = {
  items: BreadcrumbItem[];
  scriptId: string;
  locale: string;
};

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
