import { afterEach, describe, expect, it, vi } from "vitest";
import { normalizeWorkspace, toolPath, PRESET_SLOTS } from "./personal-workspace";

describe("personal workspace privacy and validation", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

  it("maps only bounded known tool paths, never arbitrary URLs or queries", () => {
    expect(toolPath("/convert-to-jpg/png")).toBe("/convert-to-jpg");
    expect(toolPath("/compress-image/for/gmail")).toBe("/compress-image");
    expect(toolPath("/compress-image-to/1mb")).toBe("/compress-image-to/1mb");
    for (const path of ["/workspace", "/resize-image?file=private", "https://example.com", "/unknown", "__proto__", null]) expect(toolPath(path)).toBeNull();
  });
  it("defaults tracking off and removes stored activity if disabled", () => {
    expect(normalizeWorkspace(null)).toEqual({ tracking: false, favorites: [], recent: [], history: [] });
    expect(normalizeWorkspace({ tracking: false, favorites: ["/resize-image", "/resize-image", "/unknown"], recent: ["/crop-image"], history: [{}] }))
      .toEqual({ tracking: false, favorites: ["/resize-image"], recent: [], history: [] });
  });
  it("rejects stale, future and invalid records and strips identifying fields", () => {
    const now = 1_800_000_000_000;
    const base = { kind: "local", operation: "resize", status: "completed", at: now };
    const workspace = normalizeWorkspace({ tracking: true, recent: ["/crop-image"], history: [
      { ...base, file: "private.jpg", token: "secret", url: "https://private.test" },
      { ...base, at: now - 31 * 86400000 },
      { ...base, at: now + 1 },
      { ...base, operation: "private.jpg" },
      { ...base, kind: "server" },
      { ...base, status: "running" },
    ] }, now);
    expect(workspace.history).toEqual([base]);
    expect(JSON.stringify(workspace)).not.toMatch(/private|secret|token|url/);
  });
  it("bounds terminal history to 30 records", () => {
    const now = Date.now();
    const records = Array.from({ length: 40 }, (_, i) => ({ kind: "server", operation: "server-job", status: "monitor-ended", at: now - i }));
    expect(normalizeWorkspace({ tracking: true, history: records }, now).history).toEqual(records.slice(0, 30));
  });
  it("persists explicit favorites and opt-in metadata only, and opt-out clears activity", async () => {
    vi.resetModules();
    const data = new Map<string, string>();
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
      removeItem: (key: string) => data.delete(key),
    });
    const w = await import("./personal-workspace");
    w.visitTool("/resize-image");
    w.recordOutcome({ kind: "local", operation: "resize", status: "completed" });
    expect(data.size).toBe(0);
    w.toggleFavorite("/resize-image");
    w.setTracking(true);
    w.visitTool("/crop-image");
    w.recordOutcome({ kind: "local", operation: "resize", status: "completed" });
    w.recordOutcome({ kind: "server", operation: "private-token", status: "monitor-ended" });
    expect(w.readWorkspace().history.map(item => item.operation)).toEqual(["server-job", "resize"]);
    expect(data.get(w.WORKSPACE_KEY)).not.toContain("private-token");
    w.setTracking(false);
    expect(w.readWorkspace()).toEqual({ tracking: false, favorites: ["/resize-image"], recent: [], history: [] });
    w.savePresetSlot(PRESET_SLOTS[0], [{ kind: "resize", width: 320 }]);
    w.savePresetSlot(PRESET_SLOTS[1], [{ kind: "metadata" }]);
    expect(w.readPresetSlot(PRESET_SLOTS[0])).toEqual([{ kind: "resize", width: 320 }]);
    expect(w.readPresetSlot(PRESET_SLOTS[1])).toEqual([{ kind: "metadata" }]);
    w.deletePresetSlot(PRESET_SLOTS[1]);
    expect(w.readPresetSlot(PRESET_SLOTS[1])).toBeNull();
  });
});
