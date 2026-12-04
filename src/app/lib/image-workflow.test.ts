import { describe, expect, it, vi } from "vitest";
import { defaultSteps, fitWidth, parsePreset, runWorkflow, type WorkflowStep } from "./image-workflow";

const input = () => new File(["source"], "photo.v2.jpg", { type: "image/jpeg" });
const png = () => new Blob(["png"], { type: "image/png" });
const jpg = () => new Blob(["jpg"], { type: "image/jpeg" });
const size = { width: 800, height: 400 };

describe("image workflow", () => {
  it("validates preset bounds and strips unknown fields", () => {
    expect(parsePreset(defaultSteps())).toEqual(defaultSteps());
    expect(parsePreset([{ kind: "resize", width: 0 }])).toBeNull();
    expect(parsePreset([{ kind: "resize", width: 4097 }])).toBeNull();
    expect(parsePreset([{ kind: "convert", format: "svg", quality: 90 }])).toBeNull();
    expect(parsePreset([{ kind: "convert", format: "jpg", quality: 9 }])).toBeNull();
    expect(parsePreset(Array(6).fill({ kind: "metadata" }))).toBeNull();
    expect(parsePreset([{ kind: "metadata", file: "not retained" }])).toEqual([{ kind: "metadata" }]);
  });
  it("preserves aspect ratio without enlarging", () => {
    expect(fitWidth(size, 200)).toEqual({ width: 200, height: 100 });
    expect(fitWidth(size, 1920)).toEqual(size);
    expect(fitWidth({ width: 800, height: 1 }, 1)).toEqual({ width: 1, height: 1 });
  });
  it("passes each actual intermediate blob to the next step and names the final MIME", async () => {
    const plan: WorkflowStep[] = [{ kind: "resize", width: 200 }, { kind: "metadata" }, { kind: "convert", format: "jpg", quality: 82 }];
    const process = vi.fn().mockResolvedValueOnce(png()).mockResolvedValueOnce(png()).mockResolvedValueOnce(jpg());
    const read = vi.fn().mockResolvedValueOnce(size).mockResolvedValueOnce({ width: 200, height: 100 });
    const progress = vi.fn();
    const result = await runWorkflow(input(), plan, process, read, new AbortController().signal, progress);
    expect(process.mock.calls.map(call => call[0])).toEqual(["resize", "remove-metadata", "convert-to-jpg"]);
    expect(process.mock.calls[0][2]).toMatchObject({ width: 200, height: 100, mimeType: "image/png" });
    expect(await (process.mock.calls[1][1] as File).text()).toBe("png");
    expect(await (process.mock.calls[2][1] as File).text()).toBe("png");
    expect(process.mock.calls[2][2]).toMatchObject({ quality: .82, fillWhite: true });
    expect(progress.mock.calls).toEqual([[1], [2], [3]]);
    expect(result.filename).toBe("photo.v2_workflow.jpg");
    expect(result.size).toEqual({ width: 200, height: 100 });
  });
  it("rejects encoder fallback without dispatching another step", async () => {
    const process = vi.fn().mockResolvedValue(png());
    const plan: WorkflowStep[] = [{ kind: "convert", format: "webp", quality: 85 }, { kind: "metadata" }];
    await expect(runWorkflow(input(), plan, process, async () => size, new AbortController().signal, vi.fn())).rejects.toThrow("unsupported");
    expect(process).toHaveBeenCalledTimes(1);
  });
  it("checks decoded bounds before dispatch", async () => {
    const process = vi.fn();
    await expect(runWorkflow(input(), defaultSteps(), process, async () => ({ width: 8192, height: 8192 }), new AbortController().signal, vi.fn())).rejects.toThrow("limits");
    expect(process).not.toHaveBeenCalled();
  });
  it("stops after an in-flight step resolves when cancelled", async () => {
    const controller = new AbortController();
    const process = vi.fn(async () => { controller.abort(); return png(); });
    const progress = vi.fn();
    await expect(runWorkflow(input(), defaultSteps(), process, async () => size, controller.signal, progress)).rejects.toMatchObject({ name: "AbortError" });
    expect(process).toHaveBeenCalledTimes(1);
    expect(progress).not.toHaveBeenCalled();
  });
  it("rejects unexpected decoded output geometry", async () => {
    const process = vi.fn().mockResolvedValue(png());
    await expect(runWorkflow(input(), [{ kind: "resize", width: 200 }], process, async () => size, new AbortController().signal, vi.fn())).rejects.toThrow("dimensions");
  });
});
