import { afterEach, describe, expect, it, vi } from "vitest";
import type { WorkerRequest } from "./image.worker";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function setup() {
  type Handler = (event: { data: WorkerRequest }) => Promise<void>;
  const listeners: { message?: Handler } = {};
  const postMessage = vi.fn();
  vi.stubGlobal("self", {
    addEventListener: (name: string, callback: Handler) => {
      if (name === "message") listeners.message = callback;
    },
    postMessage,
  });
  await import("./image.worker");
  const handler = listeners.message;
  if (!handler) throw new Error("Worker message listener missing");
  return { handler, postMessage };
}

describe("transferred ImageBitmap ownership", () => {
  it("closes input when processing rejects before allocating a canvas", async () => {
    const { handler, postMessage } = await setup();
    const bitmap = { width: 8, height: 8, close: vi.fn() };
    await handler({ data: { id: "missing-crop", type: "crop", bitmap } });
    expect(postMessage).toHaveBeenCalledWith({ id: "missing-crop", error: "Missing crop rectangle." });
    expect(bitmap.close).toHaveBeenCalledTimes(1);
  });

  it("closes input after successful encoding or encoder rejection", async () => {
    const { handler, postMessage } = await setup();
    const output = new Blob(["output"], { type: "image/png" });
    const encode = vi.fn().mockResolvedValueOnce(output).mockRejectedValueOnce(new Error("encode failed"));
    vi.stubGlobal("OffscreenCanvas", class {
      getContext() { return { drawImage: vi.fn() }; }
      convertToBlob() { return encode(); }
    });
    const first = { width: 8, height: 8, close: vi.fn() };
    const second = { width: 8, height: 8, close: vi.fn() };
    await handler({ data: { id: "ok", type: "convert-to-png", bitmap: first } });
    await handler({ data: { id: "failure", type: "convert-to-png", bitmap: second } });
    expect(postMessage).toHaveBeenNthCalledWith(1, { id: "ok", blob: output });
    expect(postMessage).toHaveBeenNthCalledWith(2, { id: "failure", error: "encode failed" });
    expect(first.close).toHaveBeenCalledTimes(1);
    expect(second.close).toHaveBeenCalledTimes(1);
  });
});
