import { describe, expect, it, vi } from "vitest";
import { ProcessingQueue } from "./processing-queue";

function gate<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}
const tick = async () => { await Promise.resolve(); await Promise.resolve(); };

describe("tab processing queue", () => {
  it("runs FIFO one at a time and keeps immutable snapshots", async () => {
    const queue = new ProcessingQueue();
    const first = gate<string>();
    const a = queue.enqueue("resize", () => first.promise);
    const before = queue.getSnapshot();
    const second = vi.fn(async () => "second");
    const b = queue.enqueue("crop", second);
    expect(queue.getSnapshot().map(e => e.status)).toEqual(["running", "queued"]);
    expect(before).toHaveLength(1);
    expect(second).not.toHaveBeenCalled();
    first.resolve("first");
    await expect(a).resolves.toBe("first");
    await expect(b).resolves.toBe("second");
    expect(queue.getSnapshot().map(e => e.status)).toEqual(["completed", "completed"]);
  });

  it("cancels a queued task without invoking its work", async () => {
    const queue = new ProcessingQueue();
    const hold = gate<number>();
    const a = queue.enqueue("resize", () => hold.promise);
    const work = vi.fn(async () => 2);
    const b = queue.enqueue("crop", work);
    const rejected = expect(b).rejects.toMatchObject({ name: "AbortError" });
    queue.cancelLocal(queue.getSnapshot()[1].id);
    await rejected;
    expect(work).not.toHaveBeenCalled();
    hold.resolve(1);
    await a;
    expect(queue.getSnapshot().map(e => e.status)).toEqual(["completed", "cancelled"]);
  });

  it("discards a running result and retains the slot until work settles", async () => {
    const queue = new ProcessingQueue();
    const hold = gate<number>();
    const a = queue.enqueue("resize", () => hold.promise);
    const bRun = vi.fn(async () => 2);
    const b = queue.enqueue("crop", bRun);
    const rejected = expect(a).rejects.toMatchObject({ name: "AbortError" });
    queue.cancelLocal(queue.getSnapshot()[0].id);
    await tick();
    expect(queue.getSnapshot().map(e => e.status)).toEqual(["stopping", "queued"]);
    expect(bRun).not.toHaveBeenCalled();
    hold.resolve(1);
    await rejected;
    await expect(b).resolves.toBe(2);
    expect(queue.getSnapshot().map(e => e.status)).toEqual(["cancelled", "completed"]);
  });

  it("aborts queued owner tasks and ignores already aborted work", async () => {
    const queue = new ProcessingQueue();
    const hold = gate<number>();
    const a = queue.enqueue("resize", () => hold.promise);
    const controller = new AbortController();
    const run = vi.fn(async () => 3);
    const b = queue.enqueue("crop", run, controller.signal);
    const rejected = expect(b).rejects.toMatchObject({ name: "AbortError" });
    controller.abort();
    await rejected;
    await expect(queue.enqueue("crop", run, controller.signal)).rejects.toMatchObject({ name: "AbortError" });
    hold.resolve(1);
    await a;
    expect(run).not.toHaveBeenCalled();
    expect(queue.getSnapshot()).toHaveLength(2);
  });

  it("continues after failure and clears only terminal entries", async () => {
    const queue = new ProcessingQueue();
    const a = queue.enqueue("resize", async () => { throw new Error("encoder error"); });
    const hold = gate<number>();
    const b = queue.enqueue("crop", () => hold.promise);
    await expect(a).rejects.toThrow("encoder error");
    await tick();
    queue.clearFinished();
    expect(queue.getSnapshot().map(e => e.status)).toEqual(["running"]);
    hold.resolve(2);
    await b;
    queue.clearFinished();
    expect(queue.getSnapshot()).toEqual([]);
  });

  it("bounds waiting work and recent terminal records", async () => {
    const queue = new ProcessingQueue();
    const hold = gate<number>();
    const a = queue.enqueue("resize", () => hold.promise);
    const pending = Array.from({ length: 20 }, (_, i) => queue.enqueue("crop", async () => i));
    await expect(queue.enqueue("crop", async () => 99)).rejects.toThrow("queue is full");
    hold.resolve(1);
    await Promise.all([a, ...pending]);
    expect(queue.getSnapshot()).toHaveLength(20);
    expect(queue.getSnapshot().every(e => e.status === "completed")).toBe(true);
  });

  it("notifies terminal observers once and isolates optional storage errors", async () => {
    const observer = vi.fn(() => { throw new Error("storage denied"); });
    const queue = new ProcessingQueue(observer);
    await expect(queue.enqueue("resize", async () => 42)).resolves.toBe(42);
    const remote = queue.observeServer();
    remote.update(20, false);
    remote.finish("monitor-ended");
    remote.finish("completed");
    queue.clearFinished();
    expect(observer.mock.calls).toHaveLength(2);
    expect(observer).toHaveBeenNthCalledWith(1, expect.objectContaining({ operation: "resize", status: "completed" }));
    expect(observer).toHaveBeenNthCalledWith(2, expect.objectContaining({ operation: "server-job", status: "monitor-ended" }));
  });

  it("observes server progress without retaining identifiers or cancelling server jobs", () => {
    const queue = new ProcessingQueue();
    const listener = vi.fn();
    const unsubscribe = queue.subscribe(listener);
    const monitor = queue.observeServer();
    const id = queue.getSnapshot()[0].id;
    monitor.update(35.6, true);
    expect(queue.getSnapshot()[0]).toEqual({ id, kind: "server", operation: "server-job", status: "queued", progress: 36 });
    queue.cancelLocal(id);
    expect(queue.getSnapshot()[0].status).toBe("queued");
    monitor.update(140, false);
    expect(queue.getSnapshot()[0].progress).toBe(100);
    monitor.finish("monitor-ended");
    monitor.update(50, false);
    expect(queue.getSnapshot()[0].status).toBe("monitor-ended");
    expect(listener).toHaveBeenCalled();
    unsubscribe();
    listener.mockClear();
    queue.clearFinished();
    expect(listener).not.toHaveBeenCalled();
  });
});
