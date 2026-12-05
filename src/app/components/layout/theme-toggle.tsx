"use client";

import { useSyncExternalStore } from "react";
import { useLocale } from "next-intl";
import { Moon, Sun } from "lucide-react";
import { IconButton } from "@/app/components/ui/button";
import { pickText } from "@/lib/localized-text";
import { readEffectiveTheme, serverEffectiveTheme, subscribeEffectiveTheme, writeTheme } from "@/lib/theme-preference";

export function ThemeToggle() {
  const locale = useLocale();
  const dark = useSyncExternalStore(subscribeEffectiveTheme, readEffectiveTheme, serverEffectiveTheme) === "dark";
  const label = pickText(locale, { en: "Dark mode", vi: "Chế độ tối", de: "Dunkelmodus" });
  const title = dark
    ? pickText(locale, { en: "Switch to light mode", vi: "Chuyển sang chế độ sáng", de: "Zum hellen Modus wechseln" })
    : pickText(locale, { en: "Switch to dark mode", vi: "Chuyển sang chế độ tối", de: "Zum dunklen Modus wechseln" });
  return (
    <IconButton aria-label={label} aria-pressed={dark} title={title}
      onClick={() => writeTheme(readEffectiveTheme() === "dark" ? "light" : "dark")}>
      {dark ? <Sun aria-hidden="true" className="size-5" /> : <Moon aria-hidden="true" className="size-5" />}
    </IconButton>
  );
}
