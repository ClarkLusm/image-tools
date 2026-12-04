"use client";

import { useId, useSyncExternalStore } from "react";
import { useLocale } from "next-intl";
import { SunMoon } from "lucide-react";
import { Select } from "@/app/components/ui/input";
import { pickText } from "@/lib/localized-text";
import { normalizeTheme, readTheme, serverTheme, subscribeTheme, writeTheme } from "@/lib/theme-preference";

export function ThemeSelector() {
  const id = useId();
  const locale = useLocale();
  const value = useSyncExternalStore(subscribeTheme, readTheme, serverTheme);
  const tr = (en: string, vi: string, de: string) => pickText(locale, { en, vi, de });
  return <div className="flex min-w-0 flex-wrap items-center gap-2">
    <label htmlFor={id} className="inline-flex items-center gap-2 text-sm font-medium text-body">
      <SunMoon aria-hidden="true" className="size-4 shrink-0" />
      {tr("Appearance", "Giao diện", "Darstellung")}
    </label>
    <Select id={id} value={value} onChange={event => writeTheme(normalizeTheme(event.target.value))} className="w-auto max-w-full">
      <option value="system">{tr("System", "Hệ thống", "System")}</option>
      <option value="light">{tr("Light", "Sáng", "Hell")}</option>
      <option value="dark">{tr("Dark", "Tối", "Dunkel")}</option>
    </Select>
  </div>;
}
