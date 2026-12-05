import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WorkerRequest, WorkerResponse } from "@/workers/image.worker";
import { ImageWorkerClient } from "./image-worker-client";
import { BITMAP_DECODE_TIMEOUT_MS } from "./bitmap-decoder";
import { ProcessingQueue } from "./processing-queue";

// The bounded decode wrapper adds a Promise continuation before dispatch.
const dispatchTick = async () => { await Promise.resolve(); await Promise.resolve(); };

class FakeWorker extends EventTarget {
  static instances: FakeWorker[] = [];
  postMessage = vi.fn<(request: WorkerRequest, transfer: Transferable[]) => void>();
  terminate = vi.fn();
  constructor() {
    super();
    FakeWorker.instances.push(this);
  }
  reply(data: WorkerResponse) {
    this.dispatchEvent(new MessageEvent("message", { data }));
  }
  crash(message: string) {
    this.dispatchEvent(Object.assign(new Event("error"), { message }));
  }
}

const file = () => new File(["synthetic"], "synthetic.png", { type: "image/png" });
const bitmap = () => ({ width: 8, height: 8, close: vi.fn() });
let client: ImageWorkerClient;
let decode = vi.fn<() => Promise<ImageBitmap>>();

beforeEach(() => {
  FakeWorker.instances = [];
  vi.stubGlobal("Worker", FakeWorker);
  decode = vi.fn<() => Promise<ImageBitmap>>(async () => bitmap());
  vi.stubGlobal("createImageBitmap", decode);
  client = new ImageWorkerClient();
});
afterEach(() => {
  client.terminate();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function worker() {
  return FakeWorker.instances[FakeWorker.instances.length - 1];
}
function id(w: FakeWorker, index = 0) {
  return w.postMessage.mock.calls[index][0].id;
}

describe("image worker request lifecycle", () => {
  it("routes concurrent replies by ID and retains the healthy worker", async () => {
    const first = client.process("convert-to-png", file());
    const second = client.process("convert-to-jpg", file());
    await dispatchTick();
    const w = worker();
    expect(w.postMessage).toHaveBeenCalledTimes(2);
    const png = new Blob(["png"], { type: "image/png" });
    const jpg = new Blob(["jpg"], { type: "image/jpeg" });
    w.reply({ id: id(w, 1), blob: jpg });
    w.reply({ id: id(w), blob: png });
    await expect(first).resolves.toBe(png);
    await expect(second).resolves.toBe(jpg);
    expect(FakeWorker.instances).toHaveLength(1);
    expect(w.terminate).not.toHaveBeenCalled();
  });

  it("closes the untransferred bitmap and settles a synchronous dispatch failure", async () => {
    const input = bitmap();
    decode.mockResolvedValueOnce(input);
    const failed = client.process("convert-to-png", file());
    worker().postMessage.mockImplementationOnce(() => { throw new Error("dispatch failed"); });
    await expect(failed).rejects.toThrow("dispatch failed");
    expect(input.close).toHaveBeenCalledTimes(1);
    const next = client.process("convert-to-png", file());
    await dispatchTick();
    const blob = new Blob(["ok"], { type: "image/png" });
    worker().reply({ id: id(worker(), 1), blob });
    await expect(next).resolves.toBe(blob);
  });

  it("closes decoded input if the worker was terminated before dispatch", async () => {
    const input = bitmap();
    let finish!: (value: ImageBitmap) => void;
    decode.mockImplementationOnce(() => new Promise<ImageBitmap>(resolve => { finish = resolve; }));
    const pending = client.process("resize", file());
    const stale = worker();
    client.terminate();
    const rejection = expect(pending).rejects.toThrow("restarted before dispatch");
    finish(input);
    await rejection;
    expect(stale.postMessage).not.toHaveBeenCalled();
    expect(input.close).toHaveBeenCalledTimes(1);
  });

  it("rejects all dispatched tasks on crash and ignores obsolete worker events", async () => {
    const a = client.process("resize", file());
    const b = client.process("crop", file());
    const failures = Promise.all([expect(a).rejects.toThrow("crash"), expect(b).rejects.toThrow("crash")]);
    await dispatchTick();
    const stale = worker();
    stale.crash("crash");
    await failures;
    expect(stale.terminate).toHaveBeenCalledTimes(1);
    const next = client.process("resize", file());
    await dispatchTick();
    const fresh = worker();
    expect(fresh).not.toBe(stale);
    stale.crash("obsolete");
    stale.reply({ id: id(fresh), error: "obsolete" });
    const blob = new Blob(["ok"]);
    fresh.reply({ id: id(fresh), blob });
    await expect(next).resolves.toBe(blob);
    expect(fresh.terminate).not.toHaveBeenCalled();
  });

  it("handles message deserialization errors and restarts on the next request", async () => {
    const pending = client.process("resize", file());
    const failure = expect(pending).rejects.toThrow("could not be decoded");
    await dispatchTick();
    const stale = worker();
    stale.dispatchEvent(new Event("messageerror"));
    await failure;
    expect(stale.terminate).toHaveBeenCalledTimes(1);
    const next = client.process("resize", file());
    await dispatchTick();
    const blob = new Blob(["ok"]);
    worker().reply({ id: id(worker()), blob });
    await expect(next).resolves.toBe(blob);
    expect(FakeWorker.instances).toHaveLength(2);
  });

  it("times out a silent dispatched task and rejects other pending tasks", async () => {
    vi.useFakeTimers();
    const a = client.process("resize", file());
    const first = expect(a).rejects.toThrow("timed out");
    await dispatchTick();
    await vi.advanceTimersByTimeAsync(1);
    const b = client.process("crop", file());
    const second = expect(b).rejects.toThrow("terminated");
    await dispatchTick();
    const stale = worker();
    await vi.advanceTimersByTimeAsync(119_999);
    await Promise.all([first, second]);
    expect(stale.terminate).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("clears the timeout on normal error response without restarting", async () => {
    vi.useFakeTimers();
    const pending = client.process("resize", file());
    const failure = expect(pending).rejects.toThrow("encoder failed");
    await dispatchTick();
    const w = worker();
    w.reply({ id: id(w), error: "encoder failed" });
    await failure;
    expect(vi.getTimerCount()).toBe(0);
    expect(w.terminate).not.toHaveBeenCalled();
  });
});


describe("worker queue decode deadline", () => {
  it("releases queue after stalled decode, processes next task and closes late bitmap without dispatch", async () => {
    vi.useFakeTimers();
    const queue = new ProcessingQueue();
    const late = bitmap();
    let finish!: (value: ImageBitmap) => void;
    decode.mockImplementationOnce(() => new Promise<ImageBitmap>(resolve => { finish = resolve; }));
    const first = queue.enqueue("resize", () => client.process("resize", file()));
    const failed = expect(first).rejects.toThrow("Image decode timed out");
    const next = queue.enqueue("crop", () => client.process("crop", file()));
    expect(queue.getSnapshot().map(entry => entry.status)).toEqual(["running", "queued"]);
    expect(worker().postMessage).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(BITMAP_DECODE_TIMEOUT_MS);
    await failed;
    expect(queue.getSnapshot().map(entry => entry.status)).toEqual(["failed", "running"]);
    expect(worker().postMessage).toHaveBeenCalledTimes(1);
    const output = new Blob(["ok"], { type: "image/png" });
    worker().reply({ id: id(worker()), blob: output });
    await expect(next).resolves.toBe(output);
    finish(late);
    await dispatchTick();
    expect(late.close).toHaveBeenCalledTimes(1);
    expect(worker().postMessage).toHaveBeenCalledTimes(1);
    expect(worker().terminate).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});
