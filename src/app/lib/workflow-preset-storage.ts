// Preset storage is used only by the workspace and image workflow screens.
import { parsePreset, PRESET_KEY, type WorkflowStep } from "./workflow-preset";

export const PRESET_SLOTS = [PRESET_KEY, "optimges.workflow.slot2.v1", "optimges.workflow.slot3.v1"] as const;
export type PresetSlot = typeof PRESET_SLOTS[number];

export function readPresetSlot(slot: PresetSlot): WorkflowStep[] | null {
  if (!PRESET_SLOTS.includes(slot)) return null;
  try { const raw = localStorage.getItem(slot); return raw ? parsePreset(JSON.parse(raw)) : null; } catch { return null; }
}
export function savePresetSlot(slot: PresetSlot, plan: WorkflowStep[]) {
  if (!PRESET_SLOTS.includes(slot)) throw new Error("Invalid slot");
  const valid = parsePreset(plan);
  if (!valid) throw new Error("Invalid preset");
  localStorage.setItem(slot, JSON.stringify(valid));
}
export function deletePresetSlot(slot: PresetSlot) {
  if (!PRESET_SLOTS.includes(slot)) throw new Error("Invalid slot");
  localStorage.removeItem(slot);
}
