import { afterEach, describe, expect, it, vi } from "vitest";
import { PRESET_SLOTS, readPresetSlot, savePresetSlot, deletePresetSlot } from "./workflow-preset-storage";

describe("isolated workflow preset storage", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("reads existing v1 slots, preserves keys and leaves unrelated storage untouched", () => {
    const data = new Map([
      ["optimges.workflow.v1", '[{"kind":"resize","width":320}]'],
      ["optimges.workspace.v1", '{"tracking":false}'],
      ["optimges.theme.v1", "dark"],
    ]);
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
      removeItem: (key: string) => data.delete(key),
    });
    expect(PRESET_SLOTS).toEqual(["optimges.workflow.v1", "optimges.workflow.slot2.v1", "optimges.workflow.slot3.v1"]);
    expect(readPresetSlot(PRESET_SLOTS[0])).toEqual([{ kind: "resize", width: 320 }]);
    savePresetSlot(PRESET_SLOTS[2], [{ kind: "convert", format: "webp", quality: 85 }]);
    expect(readPresetSlot(PRESET_SLOTS[2])).toEqual([{ kind: "convert", format: "webp", quality: 85 }]);
    deletePresetSlot(PRESET_SLOTS[0]);
    expect(readPresetSlot(PRESET_SLOTS[0])).toBeNull();
    expect(data.get("optimges.workspace.v1")).toBe('{"tracking":false}');
    expect(data.get("optimges.theme.v1")).toBe("dark");
    data.set(PRESET_SLOTS[1], "{invalid");
    expect(readPresetSlot(PRESET_SLOTS[1])).toBeNull();
    expect(() => savePresetSlot(PRESET_SLOTS[1], [{ kind: "resize", width: 0 }])).toThrow("Invalid preset");
    expect(data.get(PRESET_SLOTS[1])).toBe("{invalid");
  });
  it("preserves read and write denial behavior without accessing the activity store", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => { throw new Error("denied"); },
      setItem: () => { throw new Error("denied"); },
      removeItem: () => { throw new Error("denied"); },
    });
    expect(readPresetSlot(PRESET_SLOTS[0])).toBeNull();
    expect(() => savePresetSlot(PRESET_SLOTS[0], [{ kind: "metadata" }])).toThrow("denied");
    expect(() => deletePresetSlot(PRESET_SLOTS[0])).toThrow("denied");
  });
});
