import { afterEach, describe, expect, it, vi } from "vitest";
import { normalizeWorkspace, toolPath } from "./personal-workspace";
import { PRESET_SLOTS } from "./workflow-preset-storage";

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
    const presets = await import("./workflow-preset-storage");
    presets.savePresetSlot(PRESET_SLOTS[0], [{ kind: "resize", width: 320 }]);
    presets.savePresetSlot(PRESET_SLOTS[1], [{ kind: "metadata" }]);
    expect(presets.readPresetSlot(PRESET_SLOTS[0])).toEqual([{ kind: "resize", width: 320 }]);
    expect(presets.readPresetSlot(PRESET_SLOTS[1])).toEqual([{ kind: "metadata" }]);
    presets.deletePresetSlot(PRESET_SLOTS[1]);
    expect(presets.readPresetSlot(PRESET_SLOTS[1])).toBeNull();
  });
});

describe("workspace storage failure safeguards", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });
  async function setup() {
    vi.resetModules();
    const w = await import("./personal-workspace");
    const original = JSON.stringify({ tracking: true, favorites: ["/resize-image"], recent: ["/crop-image"], history: [{ kind: "local", operation: "crop", status: "completed", at: Date.now() }] });
    const data = new Map([[w.WORKSPACE_KEY, original], [PRESET_SLOTS[0], '[{"kind":"metadata"}]'], ["optimges.theme.v1", "dark"]]);
    const policy = { read: true, write: true, remove: true };
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => { if (!policy.read) throw new Error("read denied"); return data.get(key) ?? null; },
      setItem: (key: string, value: string) => { if (!policy.write) throw new Error("write denied"); data.set(key, value); },
      removeItem: (key: string) => { if (!policy.remove) throw new Error("remove denied"); data.delete(key); },
    });
    return { w, data, policy, original };
  }
  it("fails closed and warns if opt-out cannot overwrite or remove persisted data; retry clears it", async () => {
    const { w, data, policy, original } = await setup();
    expect(w.readWorkspace().tracking).toBe(true);
    policy.write = false; policy.remove = false;
    w.setTracking(false);
    expect(w.readWorkspace()).toEqual({ tracking: false, favorites: ["/resize-image"], recent: [], history: [] });
    expect(w.readWorkspaceStorageIssue()).toBe("privacy-removal-failed");
    expect(data.get(w.WORKSPACE_KEY)).toBe(original);
    w.visitTool("/crop-image");
    w.recordOutcome({ kind: "local", operation: "resize", status: "completed" });
    expect(w.readWorkspace().history).toEqual([]);
    expect(data.get(w.WORKSPACE_KEY)).toBe(original);
    policy.write = true;
    w.clearActivity();
    expect(w.readWorkspaceStorageIssue()).toBeNull();
    expect(JSON.parse(data.get(w.WORKSPACE_KEY)!)).toEqual({ tracking: false, favorites: ["/resize-image"], recent: [], history: [] });
    w.setTracking(true);
    expect(w.readWorkspace().tracking).toBe(true);
  });
  it("falls back to verified removal of only the workspace key", async () => {
    const { w, data, policy } = await setup();
    policy.write = false;
    w.clearActivity();
    expect(w.readWorkspaceStorageIssue()).toBe("privacy-removed");
    expect(w.readWorkspace()).toEqual({ tracking: false, favorites: ["/resize-image"], recent: [], history: [] });
    expect(data.has(w.WORKSPACE_KEY)).toBe(false);
    expect(data.get(PRESET_SLOTS[0])).toBe('[{"kind":"metadata"}]');
    expect(data.get("optimges.theme.v1")).toBe("dark");
    vi.resetModules();
    const fresh = await import("./personal-workspace");
    expect(fresh.readWorkspace()).toEqual({ tracking: false, favorites: [], recent: [], history: [] });
  });
  it("does not enable tracking if an opt-in write is denied", async () => {
    const { w, data, policy } = await setup();
    w.setTracking(false);
    policy.write = false;
    w.setTracking(true);
    expect(w.readWorkspace().tracking).toBe(false);
    expect(w.readWorkspaceStorageIssue()).toBe("session-only");
    expect(JSON.parse(data.get(w.WORKSPACE_KEY)!).tracking).toBe(false);
  });
  it("fails closed when reads become unavailable without losing in-session favorites", async () => {
    const { w, policy } = await setup();
    expect(w.readWorkspace().tracking).toBe(true);
    policy.read = false;
    expect(w.readWorkspace()).toEqual({ tracking: false, favorites: ["/resize-image"], recent: [], history: [] });
    expect(w.readWorkspaceStorageIssue()).toBe("session-only");
    policy.read = true;
    expect(w.readWorkspace().tracking).toBe(false);
    w.clearActivity();
    expect(w.readWorkspaceStorageIssue()).toBeNull();
  });
});


describe("automatic expiry cleanup", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });
  it("physically removes expired activity only when needed, preserving favorites and other keys", async () => {
    vi.resetModules();
    const w = await import("./personal-workspace");
    const now = Date.now();
    const fresh = { kind: "local", operation: "resize", status: "completed", at: now };
    const original = { tracking: true, favorites: ["/resize-image"], recent: ["/crop-image"], history: [{ ...fresh, at: now - 31 * 86400000 }, fresh] };
    const data = new Map([[w.WORKSPACE_KEY, JSON.stringify(original)], ["optimges.theme.v1", "dark"], [PRESET_SLOTS[0], "preset"]]);
    const setItem = vi.fn((key: string, value: string) => { data.set(key, value); });
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("localStorage", { getItem: (key: string) => data.get(key) ?? null, setItem });
    w.pruneExpiredActivity(now);
    expect(JSON.parse(data.get(w.WORKSPACE_KEY)!)).toEqual({ ...original, history: [fresh] });
    expect(data.get("optimges.theme.v1")).toBe("dark");
    expect(data.get(PRESET_SLOTS[0])).toBe("preset");
    w.pruneExpiredActivity(now);
    expect(setItem).toHaveBeenCalledTimes(1);
  });
  it("does not delete favorites or claim expiry success if storage refuses writes", async () => {
    vi.resetModules();
    const w = await import("./personal-workspace");
    const raw = JSON.stringify({ tracking: true, favorites: ["/resize-image"], history: [{ kind: "local", operation: "resize", status: "completed", at: Date.now() - 31 * 86400000 }] });
    const removeItem = vi.fn();
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("localStorage", { getItem: () => raw, setItem: () => { throw new Error("denied"); }, removeItem });
    w.pruneExpiredActivity();
    expect(removeItem).not.toHaveBeenCalled();
    expect(w.readWorkspaceStorageIssue()).toBe("privacy-removal-failed");
    expect(w.readWorkspace()).toEqual({ tracking: false, favorites: ["/resize-image"], recent: [], history: [] });
  });
});
