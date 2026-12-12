"use client";

import { useEffect, useRef, useState } from "react";
import { BookOpen, LayoutDashboard } from "lucide-react";
import { Link, usePathname } from "@/i18n/navigation";
import { BrandLogo } from "./brand-logo";
import { DesktopLanguageMenu } from "./language-switcher";
import { NavbarMobile } from "./navbar-mobile";
import { ProcessingQueueButton } from "./processing-queue-button";
import { ThemeToggle } from "./theme-toggle";
import { NavToolGroup } from "./nav-tool-group";
import { toolCategories, type ToolCategory } from "./tool-catalog";
import { useI18n } from "@/app/lib/i18n";
import { SITE_NAME } from "@/lib/site";
import { cn } from "@/lib/utils";
import { pickText } from "@/lib/localized-text";

export function Navbar() {
  const pathname = usePathname();
  const { languageCode } = useI18n();
  return <NavbarContent key={`${languageCode}:${pathname}`} pathname={pathname} />;
}

function NavbarContent({ pathname }: { pathname: string }) {
  const { t, languageCode } = useI18n();
  const [open, setOpen] = useState<ToolCategory | null>(null);
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !navRef.current?.contains(event.target)) setOpen(null);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);
  const navLabel = pickText(languageCode, { en: "Main navigation", vi: "Điều hướng chính", de: "Hauptnavigation" });
  const isBlogActive = pathname === "/blog" || pathname.startsWith("/blog/");
  return <header className="sticky top-0 z-50 w-full border-b border-border bg-surface">
    <div className="mx-auto flex h-14 w-full max-w-[1280px] items-center justify-between gap-2 px-4 sm:px-6 xl:h-16 xl:px-5 2xl:px-8">
      <Link href="/" prefetch={false} aria-label={SITE_NAME} className="min-w-0 shrink-0 rounded-ui-md">
        <BrandLogo iconClassName="h-8 max-[400px]:h-6 max-[360px]:hidden xl:h-9" textClassName="[&>span:first-child]:text-[1.25rem] max-[400px]:[&>span:first-child]:text-base xl:[&>span:first-child]:text-[1.5rem]" />
      </Link>
      <nav ref={navRef} aria-label={navLabel} className="hidden items-center gap-0.5 xl:flex 2xl:gap-1">
        {toolCategories.map((category) => <NavToolGroup key={category} category={category} pathname={pathname}
          open={open === category} onToggle={() => setOpen((current) => current === category ? null : category)}
          onClose={() => setOpen((current) => current === category ? null : current)} onNavigate={() => setOpen(null)} />)}
        <Link href="/blog" aria-current={isBlogActive ? "page" : undefined} onClick={() => setOpen(null)}
          className={cn("ui-control flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-ui-md px-2.5 text-sm font-medium hover:bg-muted 2xl:px-3", isBlogActive ? "bg-primary-soft text-primary" : "text-body")}>
          <BookOpen aria-hidden="true" className="size-4 shrink-0" />
          <span>{t("navItems.blog.name")}</span>
        </Link>
        <Link href="/workspace" aria-current={pathname === "/workspace" ? "page" : undefined} onClick={() => setOpen(null)}
          className={cn("ui-control flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-ui-md px-2.5 text-sm font-medium hover:bg-muted 2xl:px-3", pathname === "/workspace" ? "bg-primary-soft text-primary" : "text-body")}>
          <LayoutDashboard aria-hidden="true" className="size-4 shrink-0" />
          <span>{pickText(languageCode, { en: "Workspace", vi: "Cá nhân", de: "Arbeitsbereich" })}</span>
        </Link>
      </nav>
      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        <ProcessingQueueButton />
        <ThemeToggle />
        <DesktopLanguageMenu />
        <NavbarMobile pathname={pathname} />
      </div>
    </div>
  </header>;
}
