"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, Languages } from "lucide-react";
import { LANGUAGE_OPTIONS, useI18n } from "@/app/lib/i18n";
import type { SupportedLanguage } from "@/app/lib/i18n-config";
import { cn } from "@/lib/utils";

const flags: Record<SupportedLanguage, string> = {
  en: "/images/en.svg",
  vi: "/images/vi.svg",
  de: "/images/de.svg",
};

function LanguageFlag({ code }: { code: SupportedLanguage }) {
  return <Image src={flags[code]} alt="" width={20} height={20}
    className="size-5 shrink-0 rounded-full object-cover ring-1 ring-border" />;
}

function LanguageSelect({ onChange, compact = false }: { onChange?: () => void; compact?: boolean }) {
  const { languageCode, setLanguageCode, t } = useI18n();
  const active = LANGUAGE_OPTIONS.find(option => option.code === languageCode) ?? LANGUAGE_OPTIONS[0];
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    const breakpoint = window.matchMedia("(min-width: 1280px)");
    const closeOnResize = () => setOpen(false);
    document.addEventListener("pointerdown", outside);
    breakpoint.addEventListener("change", closeOnResize);
    return () => {
      document.removeEventListener("pointerdown", outside);
      breakpoint.removeEventListener("change", closeOnResize);
    };
  }, [open]);

  return <div ref={root} className={compact ? "relative" : "space-y-2 border-t border-border pt-3"}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={event => {
      if (open && event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
    {!compact && <div className="flex items-center gap-2 text-sm font-medium text-body">
      <Languages aria-hidden="true" className="size-4" />{t("language.label")}
    </div>}
    <button ref={trigger} type="button" aria-label={t("language.label")} aria-expanded={open} aria-controls={id}
      title={active.nativeLabel}
      onClick={() => setOpen(current => !current)}
      className={cn("ui-control flex items-center justify-center gap-1.5 rounded-ui-md bg-surface px-2 text-sm font-medium text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary", !compact && "w-full justify-start border border-control-border px-3")}>
      <LanguageFlag code={active.code} />
      <span>{compact ? active.code.toUpperCase() : active.nativeLabel}</span>
      <ChevronDown aria-hidden="true" className={cn("size-4 shrink-0 text-muted-foreground", !compact && "ml-auto", open && "rotate-180")} />
    </button>
    <div id={id} hidden={!open} className={cn("rounded-ui-lg border border-border bg-surface p-1 shadow-ui-popover",
      compact && "absolute right-0 top-full z-50 mt-1 w-48 max-h-[calc(100dvh-5rem)] overflow-y-auto")}>
      {LANGUAGE_OPTIONS.map(option => {
        const selected = option.code === languageCode;
        return <button key={option.code} type="button" aria-pressed={selected}
          onClick={() => {
            setOpen(false);
            if (selected) trigger.current?.focus();
            else setLanguageCode(option.code);
            onChange?.();
          }}
          className={cn("ui-control flex w-full items-center gap-2 rounded-ui-md px-3 text-left text-sm font-medium",
            selected ? "bg-primary-soft text-primary" : "text-foreground hover:bg-muted")}>
          <LanguageFlag code={option.code} />
          <span>{option.nativeLabel}</span>
          {selected && <Check aria-hidden="true" className="ml-auto size-4 shrink-0" />}
        </button>;
      })}
    </div>
  </div>;
}

export function DesktopLanguageMenu() {
  return <div className="hidden xl:block"><LanguageSelect compact /></div>;
}
export function MobileLanguageMenu({ onChange }: { onChange?: () => void }) {
  return <LanguageSelect onChange={onChange} />;
}
