import type { WorkerRequest, WorkerTaskType } from "@/workers/image.worker";
import { exportFilename, splitExportName } from "@/lib/export-filename";
import { decodeBitmap } from "@/lib/bitmap-decoder";

export const MAX_STEPS = 5;
export const MAX_PIXELS = 16_000_000;
export const MAX_EDGE = 8192;
export const MAX_BLOB_BYTES = 40 * 1024 * 1024;
export const MAX_RESULTS_BYTES = 80 * 1024 * 1024;
export const PRESET_KEY = "optimges.workflow.v1";
export type Format = "png" | "jpg" | "webp";
export type WorkflowStep =
  | { kind: "resize"; width: number }
  | { kind: "convert"; format: Format; quality: number }
  | { kind: "metadata" };
export type Size = { width: number; height: number };
export type WorkflowResult = { blob: Blob; filename: string; size: Size };
type Process = (type: WorkerTaskType, file: File, options: WorkerRequest["options"]) => Promise<Blob>;
type ReadSize = (blob: Blob) => Promise<Size>;

export function defaultSteps(): WorkflowStep[] {
  return [{ kind: "resize", width: 1920 }, { kind: "convert", format: "webp", quality: 85 }];
}
const mime = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" } as const;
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

export function fitWidth(size: Size, maxWidth: number): Size {
  const width = Math.min(size.width, maxWidth);
  return { width, height: Math.max(1, Math.round(size.height * width / size.width)) };
}

function checkSize(size: Size) {
  if (!Number.isSafeInteger(size.width) || !Number.isSafeInteger(size.height) ||
      size.width < 1 || size.height < 1 || Math.max(size.width, size.height) > MAX_EDGE ||
      size.width * size.height > MAX_PIXELS) throw new Error("Image dimensions exceed workflow limits");
}

export async function readBitmapSize(blob: Blob): Promise<Size> {
  const bitmap = await decodeBitmap(blob);
  try { return { width: bitmap.width, height: bitmap.height }; }
  finally { bitmap.close(); }
}

export async function runWorkflow(file: File, steps: WorkflowStep[], process: Process, readSize: ReadSize,
  signal: AbortSignal, onStep: (completed: number) => void): Promise<WorkflowResult> {
  const plan = parsePreset(steps);
  if (!plan) throw new Error("Invalid workflow");
  signal.throwIfAborted();
  let current: Blob = file;
  let size = await readSize(file);
  checkSize(size);
  for (let index = 0; index < plan.length; index++) {
    signal.throwIfAborted();
    const step = plan[index];
    // Use lossless PNG for resize and metadata steps to avoid repeated lossy
    // encodes. Format conversion is explicit and can be placed last.
    const input = new File([current], file.name, { type: current.type });
    if (step.kind === "resize") {
      const next = fitWidth(size, step.width);
      current = await process("resize", input, { ...next, mimeType: "image/png" });
      if (current.type !== "image/png") throw new Error("Unexpected resize format");
      size = next;
    } else if (step.kind === "metadata") {
      current = await process("remove-metadata", input, { mimeType: "image/png" });
      if (current.type !== "image/png") throw new Error("Unexpected metadata format");
    } else {
      current = await process(("convert-to-" + step.format) as WorkerTaskType, input, {
        mimeType: mime[step.format], quality: step.quality / 100, fillWhite: step.format === "jpg",
      });
      // A browser encoder fallback must not masquerade as the requested format.
      if (current.type !== mime[step.format]) throw new Error("Requested output format is unsupported");
    }
    signal.throwIfAborted();
    if (!current.size || current.size > MAX_BLOB_BYTES) throw new Error("Intermediate output exceeds workflow limits");
    if (!Object.values(mime).some(value => value === current.type)) throw new Error("Unsupported output format");
    onStep(index + 1);
  }
  signal.throwIfAborted();
  const actual = await readSize(current);
  signal.throwIfAborted();
  checkSize(actual);
  if (actual.width !== size.width || actual.height !== size.height) throw new Error("Unexpected output dimensions");
  const filename = exportFilename(splitExportName(file.name).stem + "_workflow.png", "", current.type);
  return { blob: current, filename, size: actual };
}
