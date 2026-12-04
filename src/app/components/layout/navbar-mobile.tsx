"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { IconButton } from "@/app/components/ui/button";
import { NavToolGroup } from "./nav-tool-group";
import { toolCategories, type ToolCategory } from "./tool-catalog";
import { MobileLanguageMenu } from "./language-switcher";
import { useI18n } from "@/app/lib/i18n";
import { pickText } from "@/lib/localized-text";

export function NavbarMobile({ pathname }: { pathname: string }) {
  const { t, languageCode } = useI18n();
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState<ToolCategory | null>(null);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  function close(restoreFocus = false) {
    setOpen(false);
    setGroup(null);
    if (restoreFocus) trigger.current?.focus();
  }
  useEffect(() => {
    if (!open) return;
    const onOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) {
        setOpen(false);
        setGroup(null);
      }
    };
    document.addEventListener("pointerdown", onOutside);
    const breakpoint = window.matchMedia("(min-width: 1280px)");
    const onBreakpoint = (event: MediaQueryListEvent) => {
      if (event.matches) { setOpen(false); setGroup(null); }
    };
    breakpoint.addEventListener("change", onBreakpoint);
    return () => {
      document.removeEventListener("pointerdown", onOutside);
      breakpoint.removeEventListener("change", onBreakpoint);
    };
  }, [open]);

  return <div ref={root} className="xl:hidden"
    onBlur={(event) => { if (open && !event.currentTarget.contains(event.relatedTarget)) close(); }}
    onKeyDown={(event) => { if (open && event.key === "Escape") { event.preventDefault(); close(true); } }}>
    <IconButton ref={trigger} aria-label={t("navigation.toggleMenu")} aria-expanded={open} aria-controls={id}
      onClick={() => open ? close(true) : setOpen(true)}>
      {open ? <X aria-hidden="true" className="size-6" /> : <Menu aria-hidden="true" className="size-6" />}
    </IconButton>
    <div id={id} hidden={!open} className="absolute inset-x-0 top-full max-h-[calc(100dvh-3.5rem)] overflow-y-auto overscroll-contain border-b border-border bg-surface shadow-lg">
      <nav aria-label={pickText(languageCode, { en: "Mobile navigation", vi: "Điều hướng di động", de: "Mobile Navigation" })} className="mx-auto max-w-2xl space-y-2 px-4 py-4">
        {toolCategories.map((category) => <NavToolGroup key={category} category={category} pathname={pathname} mobile
          open={group === category} onToggle={() => setGroup((current) => current === category ? null : category)}
          onClose={() => setGroup(null)} onNavigate={() => close()} />)}
        <Link href="/blog" aria-current={pathname === "/blog" ? "page" : undefined} onClick={() => close()}
          className="ui-control flex items-center rounded-ui-md px-3 text-sm font-medium text-body hover:bg-muted">{t("navItems.blog.name")}</Link>
        <Link href="/workspace" aria-current={pathname === "/workspace" ? "page" : undefined} onClick={() => close()} className="ui-control flex items-center rounded-ui-md px-3 text-sm font-medium text-body hover:bg-muted">{pickText(languageCode, { en: "Workspace", vi: "Cá nhân", de: "Arbeitsbereich" })}</Link>
        <MobileLanguageMenu onChange={() => close()} />
      </nav>
    </div>
  </div>;
}
