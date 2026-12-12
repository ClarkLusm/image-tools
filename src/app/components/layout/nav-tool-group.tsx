"use client";

import { ChevronDown } from "lucide-react";
import { useId, useRef } from "react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { catalogTools, categoryLabel, targetLabel, targetLinks, toolPathMatches, type ToolCategory } from "./tool-catalog";
import { localizeNavItem, useI18n } from "@/app/lib/i18n";

export function NavToolGroup({ category, open, onToggle, onClose, onNavigate, pathname, mobile = false }: {
  category: ToolCategory; open: boolean; onToggle: () => void; onClose: () => void;
  onNavigate: () => void; pathname: string; mobile?: boolean;
}) {
  const { languageCode, t } = useI18n();
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const items = catalogTools.filter((tool) => tool.category === category);
  const active = items.some((item) => toolPathMatches(pathname, item));
  return <div className={cn("relative min-w-0", mobile ? "w-full" : "shrink-0")}
    onBlur={(event) => {
      if (!mobile && !event.currentTarget.contains(event.relatedTarget)) onClose();
    }}
    onKeyDown={(event) => {
      if (open && event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
        trigger.current?.focus();
      }
    }}>
    <button ref={trigger} type="button" aria-expanded={open} aria-controls={id} onClick={onToggle}
      className={cn("ui-control flex items-center gap-1.5 rounded-ui-md px-2.5 py-2 text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary 2xl:px-3", mobile ? "w-full justify-between text-left" : "whitespace-nowrap", (active || open) ? "bg-primary-soft text-primary" : "text-body")}>
      {categoryLabel(languageCode, category)}
      <ChevronDown aria-hidden="true" className={cn("size-4 shrink-0 transition-transform motion-reduce:transition-none", open && "rotate-180")} />
    </button>
    <div id={id} hidden={!open} className={cn(mobile ? "mt-1 space-y-1 pl-2" : "absolute top-full z-50 mt-2 max-h-[calc(100dvh-5rem)] w-72 max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain rounded-ui-lg border border-border bg-surface p-2 shadow-lg", !mobile && (category === "enhance" || category === "social" ? "right-0" : "left-0"))}>
      {items.map((item) => {
        const { name } = localizeNavItem(item, t);
        const Icon = item.icon;
        const selected = toolPathMatches(pathname, item);
        return <Link key={item.path} href={item.path} onClick={onNavigate} aria-current={pathname === item.path ? "page" : undefined}
          className={cn("ui-control flex items-center gap-3 rounded-ui-md px-3 py-2 text-sm font-medium hover:bg-muted", selected ? "bg-primary-soft text-primary" : "text-body")}>
          <Icon aria-hidden="true" className="size-4 shrink-0 text-primary" />{name}
        </Link>;
      })}
      {category === "optimize" && <div className="mt-2 border-t border-border p-2">
        <p className="mb-2 text-xs font-medium text-muted-foreground">{targetLabel(languageCode)}</p>
        <div className="grid grid-cols-2 gap-1">
          {targetLinks.map((item) => <Link key={item.path} href={item.path} onClick={onNavigate} aria-current={pathname === item.path ? "page" : undefined}
            className={cn("ui-control flex items-center justify-center rounded-ui-md px-2 py-2 text-sm hover:bg-muted", pathname === item.path ? "bg-primary-soft text-primary" : "text-body")}>{item.label}</Link>)}
        </div>
      </div>}
    </div>
  </div>;
}
