import { describe, expect, it, vi } from "vitest";
import { runInNewContext } from "node:vm";
import { normalizeTheme, resolveEffectiveTheme, THEME_BOOTSTRAP, THEME_KEY } from "./theme-preference";

describe("theme preference", () => {
  it("accepts only explicit light/dark and defaults everything else to system", () => {
    expect(["light", "dark", "system", null, "Dark", "", {}, "unknown"].map(normalizeTheme))
      .toEqual(["light", "dark", "system", "system", "system", "system", "system", "system"]);
  });
  it("resolves explicit preferences independently of system scheme", () => {
    for (const prefersDark of [false, true]) {
      expect(resolveEffectiveTheme("light", prefersDark)).toBe("light");
      expect(resolveEffectiveTheme("dark", prefersDark)).toBe("dark");
      expect(resolveEffectiveTheme("system", prefersDark)).toBe(prefersDark ? "dark" : "light");
    }
  });
  it("applies validated stored preference synchronously before hydration", () => {
    const setAttribute = vi.fn();
    const getItem = vi.fn().mockReturnValue("dark");
    runInNewContext(THEME_BOOTSTRAP, { localStorage: { getItem }, document: { documentElement: { setAttribute } } });
    expect(getItem).toHaveBeenCalledWith(THEME_KEY);
    expect(setAttribute).toHaveBeenCalledWith("data-theme", "dark");
    getItem.mockReturnValue("invalid");
    runInNewContext(THEME_BOOTSTRAP, { localStorage: { getItem }, document: { documentElement: { setAttribute } } });
    expect(setAttribute).toHaveBeenLastCalledWith("data-theme", "system");
  });
  it("falls back to system when storage access is blocked", () => {
    const setAttribute = vi.fn();
    runInNewContext(THEME_BOOTSTRAP, { localStorage: { getItem: () => { throw new Error("denied"); } }, document: { documentElement: { setAttribute } } });
    expect(setAttribute).toHaveBeenCalledWith("data-theme", "system");
  });
});
