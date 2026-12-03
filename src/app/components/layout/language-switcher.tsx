"use client";

import { useId } from "react";
import { Languages } from "lucide-react";
import { LANGUAGE_OPTIONS, useI18n } from "@/app/lib/i18n";
import { Select } from "@/app/components/ui/input";
import type { SupportedLanguage } from "@/app/lib/i18n-config";

function LanguageSelect({ onChange, compact = false }: { onChange?: () => void; compact?: boolean }) {
  const { languageCode, setLanguageCode, t } = useI18n();
  const id = useId();
  return <div className={compact ? "flex items-center gap-2" : "space-y-2 border-t border-border pt-3"}>
    <label htmlFor={id} className={compact ? "sr-only" : "flex items-center gap-2 text-sm font-medium text-body"}><Languages aria-hidden="true" className="size-4" />{t("language.label")}</label>
    <Select id={id} value={languageCode} className={compact ? "w-auto max-w-24" : "w-full"} onChange={(event) => {
      const next = event.target.value as SupportedLanguage;
      if (LANGUAGE_OPTIONS.some((option) => option.code === next)) {
        setLanguageCode(next);
        onChange?.();
      }
    }}>
      {LANGUAGE_OPTIONS.map((option) => <option key={option.code} value={option.code}>{compact ? option.code.toUpperCase() : option.nativeLabel}</option>)}
    </Select>
  </div>;
}

export function DesktopLanguageMenu() {
  return <div className="hidden xl:block"><LanguageSelect compact /></div>;
}
export function MobileLanguageMenu({ onChange }: { onChange?: () => void }) {
  return <LanguageSelect onChange={onChange} />;
}
