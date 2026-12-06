// Pure preset schema: no decoder, worker or browser-storage dependency.
export const MAX_STEPS = 5;
export const PRESET_KEY = "optimges.workflow.v1";
export type Format = "png" | "jpg" | "webp";
export type WorkflowStep =
  | { kind: "resize"; width: number }
  | { kind: "convert"; format: Format; quality: number }
  | { kind: "metadata" };

export function defaultSteps(): WorkflowStep[] {
  return [{ kind: "resize", width: 1920 }, { kind: "convert", format: "webp", quality: 85 }];
}
const validWidth = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 4096;
const validQuality = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 10 && value <= 100;

export function parsePreset(value: unknown): WorkflowStep[] | null {
  if (!Array.isArray(value) || !value.length || value.length > MAX_STEPS) return null;
  const result: WorkflowStep[] = [];
  for (const raw of value) {
    if (typeof raw !== "object" || raw === null) return null;
    if (raw.kind === "resize" && validWidth(raw.width)) result.push({ kind: "resize", width: raw.width });
    else if (raw.kind === "convert" && (raw.format === "png" || raw.format === "jpg" || raw.format === "webp") && validQuality(raw.quality)) {
      result.push({ kind: "convert", format: raw.format, quality: raw.quality });
    } else if (raw.kind === "metadata") result.push({ kind: "metadata" });
    else return null;
  }
  return result;
}

