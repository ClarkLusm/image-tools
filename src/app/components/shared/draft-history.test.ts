import { describe, expect, it } from "vitest";
import { initialDraft, pushDraft, stepDraft, MAX_DRAFT_STATES } from "./draft-history";

describe("draft setting history", () => {
  it("coalesces a drag or input edit and restores atomic snapshots", () => {
    const initial = { width: "320", height: "160", locked: true };
    let h = initialDraft(initial);
    h = pushDraft(h, { ...initial, width: "1", height: "1" }, "width");
    h = pushDraft(h, { ...initial, width: "160", height: "80" }, "width");
    expect(h.states).toHaveLength(2);
    expect(stepDraft(h, -1).states[0]).toEqual(initial);
    h = stepDraft(h, -1);
    h = pushDraft(h, { ...initial, locked: false });
    expect(h.states).toHaveLength(2);
    expect(stepDraft(h, 1)).toBe(h);
  });
  it("bounds retained settings and ignores equal values", () => {
    let h = initialDraft(0);
    expect(pushDraft(h, 0)).toBe(h);
    for (let i = 1; i <= 100; i++) h = pushDraft(h, i);
    expect(h.states).toHaveLength(MAX_DRAFT_STATES);
    expect(h.states[h.index]).toBe(100);
  });
});
