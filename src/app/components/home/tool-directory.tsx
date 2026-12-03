"use client";

import { useState } from "react";
import { useLocale } from "next-intl";
import { ArrowRight, Search, X } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Input } from "@/app/components/ui/input";
import { Button, IconButton } from "@/app/components/ui/button";
import { catalogTools, categoryLabel, normalizeToolQuery, targetIcon, toolCategories, type ToolCategory } from "@/app/components/layout/tool-catalog";
import { pickText } from "@/lib/localized-text";

export type DirectoryEntry = {
  path: string; title: string; description: string; category: ToolCategory; keywords?: string;
  popular?: boolean; target?: boolean;
};

export function ToolDirectory({ entries, title, description }: { entries: DirectoryEntry[]; title: string; description: string }) {
  const locale = useLocale();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<ToolCategory | "all">("all");
  const normalized = normalizeToolQuery(query);
  const results = entries.filter((entry) => {
    const searchable = normalizeToolQuery([entry.title, entry.description, entry.keywords, entry.path, categoryLabel(locale, entry.category)].join(" "));
    return (category === "all" || category === entry.category) && normalized.split(/\s+/).every((word) => searchable.includes(word));
  });
  const searchLabel = pickText(locale, { en: "Search tools", vi: "Tìm công cụ", de: "Tools suchen" });
  const allLabel = pickText(locale, { en: "All tools", vi: "Tất cả công cụ", de: "Alle Tools" });
  const resetLabel = pickText(locale, { en: "Clear filters", vi: "Xóa bộ lọc", de: "Filter zurücksetzen" });
  return (
    <section id="tools" aria-labelledby="directory-title" className="scroll-mt-24 space-y-4">
      <div>
        <h2 id="directory-title" className="text-2xl font-semibold tracking-tight">{title}</h2>
        <p className="mt-1 text-sm leading-relaxed text-body">{description}</p>
      </div>
      <div className="relative max-w-2xl">
        <label htmlFor="tool-search" className="sr-only">{searchLabel}</label>
        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
        <Input id="tool-search" type="search" value={query} placeholder={searchLabel} className="min-h-12 pl-10 pr-12 [&::-webkit-search-cancel-button]:hidden" onChange={(event) => setQuery(event.target.value)} />
        {query && <IconButton aria-label={pickText(locale, { en: "Clear search", vi: "Xóa tìm kiếm", de: "Suche löschen" })} className="absolute right-0.5 top-1/2 -translate-y-1/2" onClick={() => setQuery("")}><X aria-hidden="true" className="size-4" /></IconButton>}
      </div>
      <div role="group" aria-label={pickText(locale, { en: "Filter by category", vi: "Lọc theo danh mục", de: "Nach Kategorie filtern" })} className="flex flex-wrap gap-2">
        {(["all", ...toolCategories] as const).map((item) => (
          <Button key={item} size="compact" variant={category === item ? "primary" : "secondary"} aria-pressed={category === item}
            onClick={() => setCategory(item)}>{item === "all" ? allLabel : categoryLabel(locale, item)}</Button>
        ))}
      </div>
      {category === "all" && !normalized && <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-body">{pickText(locale, { en: "Popular tools", vi: "Công cụ phổ biến", de: "Beliebte Tools" })}</span>
        {entries.filter((entry) => entry.popular).map((entry) => <Link key={entry.path} href={entry.path} prefetch={false} className="ui-control inline-flex items-center rounded-ui-md border border-border bg-surface px-3 text-sm font-medium text-primary hover:border-primary hover:bg-primary-soft">{entry.title}</Link>)}
      </div>}
      <p role="status" className="text-sm text-muted-foreground">{pickText(locale, { en: `${results.length} tools`, vi: `${results.length} công cụ`, de: `${results.length} Tools` })}</p>
      {results.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {results.map((entry) => {
            const Icon = entry.target ? targetIcon : catalogTools.find((tool) => tool.path === entry.path)?.icon ?? targetIcon;
            return <Link key={entry.path} href={entry.path} prefetch={false}
              className="group flex min-w-0 flex-col gap-3 rounded-ui-lg border border-border bg-surface p-4 transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
              <div className="flex items-center justify-between gap-2">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-ui-md bg-primary-soft text-primary"><Icon aria-hidden="true" className="size-5" /></span>
                <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground group-hover:text-primary" />
              </div>
              <div className="min-w-0">
                <h3 className="break-words text-base font-semibold text-foreground group-hover:text-primary">{entry.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-body">{entry.description}</p>
              </div>
            </Link>;
          })}
        </div>
      ) : <div className="rounded-ui-lg border border-border bg-surface p-6 text-center">
        <h3 className="font-semibold">{pickText(locale, { en: "No matching tools", vi: "Không tìm thấy công cụ", de: "Keine passenden Tools" })}</h3>
        <p className="mt-2 text-sm text-body">{pickText(locale, { en: "Try another keyword or category.", vi: "Thử từ khóa hoặc danh mục khác.", de: "Versuche einen anderen Suchbegriff oder eine andere Kategorie." })}</p>
        <Button variant="secondary" className="mt-4" onClick={() => { setQuery(""); setCategory("all"); }}>{resetLabel}</Button>
      </div>}
    </section>
  );
}
