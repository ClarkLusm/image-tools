export const THEME_KEY = "optimges.theme.v1";
export type ThemePreference = "light" | "dark" | "system";

export function normalizeTheme(value: unknown): ThemePreference {
  return value === "light" || value === "dark" ? value : "system";
}

// A static, synchronous script before the body avoids applying a saved explicit
// theme only after hydration. No user-supplied string is interpolated as code.
export const THEME_BOOTSTRAP = 'try{var t=localStorage.getItem("optimges.theme.v1");document.documentElement.setAttribute("data-theme",t==="light"||t==="dark"?t:"system")}catch{document.documentElement.setAttribute("data-theme","system")}';

const CHANGE_EVENT = "optimges-theme-change";

export function readTheme(): ThemePreference {
  if (typeof document === "undefined") return "system";
  return normalizeTheme(document.documentElement.getAttribute("data-theme"));
}
export function serverTheme(): ThemePreference { return "system"; }

export function writeTheme(value: ThemePreference) {
  const theme = normalizeTheme(value);
  document.documentElement.setAttribute("data-theme", theme);
  try { localStorage.setItem(THEME_KEY, theme); } catch { /* Session-only when blocked. */ }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function subscribeTheme(listener: () => void) {
  function sync(event: StorageEvent) {
    if (event.key !== THEME_KEY && event.key !== null) return;
    document.documentElement.setAttribute("data-theme", normalizeTheme(event.newValue));
    listener();
  }
  window.addEventListener(CHANGE_EVENT, listener);
  window.addEventListener("storage", sync);
  return () => {
    window.removeEventListener(CHANGE_EVENT, listener);
    window.removeEventListener("storage", sync);
  };
}


export type EffectiveTheme = Exclude<ThemePreference, "system">;

export function resolveEffectiveTheme(preference: ThemePreference, prefersDark: boolean): EffectiveTheme {
  return preference === "system" ? (prefersDark ? "dark" : "light") : preference;
}

const DARK_QUERY = "(prefers-color-scheme: dark)";

export function readEffectiveTheme(): EffectiveTheme {
  if (typeof window === "undefined") return "light";
  return resolveEffectiveTheme(readTheme(), window.matchMedia(DARK_QUERY).matches);
}

export function serverEffectiveTheme(): EffectiveTheme { return "light"; }

export function subscribeEffectiveTheme(listener: () => void) {
  const unsubscribe = subscribeTheme(listener);
  const media = window.matchMedia(DARK_QUERY);
  media.addEventListener("change", listener);
  return () => {
    unsubscribe();
    media.removeEventListener("change", listener);
  };
}
