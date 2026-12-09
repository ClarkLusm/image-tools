import {defineRouting} from "next-intl/routing";
import {DEFAULT_LANGUAGE, type SupportedLanguage} from "@/app/lib/i18n-config";

export const routing = defineRouting({
  locales: ["en", "vi", "de"] satisfies SupportedLanguage[],
  defaultLocale: DEFAULT_LANGUAGE,
  localePrefix: "as-needed",
  // A URL without a locale prefix always represents English. Explicit /vi
  // and /de paths still select their own language.
  localeDetection: false,
});
