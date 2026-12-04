import { recordOutcome } from "./personal-workspace";

// Tab-local queue: snapshots contain only operation labels, status and progress.
export type QueueStatus = "queued" | "running" | "stopping" | "completed" | "failed" | "cancelled" | "monitor-ended";
export type QueueEntry = {
  id: number; kind: "local" | "server"; operation: string; status: QueueStatus; progress: number | null;
};
const EMPTY: readonly QueueEntry[] = [];
const active = (status: QueueStatus) => status === "queued" || status === "running" || status === "stopping";
const MAX_WAITING = 20;
const MAX_RECENT = 20;
const abortError = () => new DOMException("Processing cancelled", "AbortError");

type Task = { id: number; execute: () => Promise<void>; cancel: () => void };

export class ProcessingQueue {
  private entries: readonly QueueEntry[] = EMPTY;
  private listeners = new Set<() => void>();
  private waiting: Task[] = [];
  private current: Task | null = null;
  private nextId = 0;
  constructor(private readonly onTerminal?: (entry: QueueEntry) => void) {}

  getSnapshot = () => this.entries;
  getServerSnapshot = () => EMPTY;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private publish(entries: readonly QueueEntry[]) {
    const pending = entries.filter(entry => active(entry.status));
    const recent = entries.filter(entry => !active(entry.status)).slice(-MAX_RECENT);
    this.entries = [...pending, ...recent].sort((a, b) => a.id - b.id);
    for (const listener of this.listeners) listener();
  }
  private add(kind: QueueEntry["kind"], operation: string, status: QueueStatus) {
    const id = ++this.nextId;
    this.publish([...this.entries, { id, kind, operation, status, progress: null }]);
    return id;
  }
  private update(id: number, changes: Partial<Pick<QueueEntry, "status" | "progress">>) {
    const previous = this.entries.find(entry => entry.id === id);
    this.publish(this.entries.map(entry => entry.id === id ? { ...entry, ...changes } : entry));
    if (previous && active(previous.status) && changes.status && !active(changes.status)) {
      try { this.onTerminal?.({ ...previous, ...changes }); } catch { /* Optional activity must not affect processing. */ }
    }
  }
  clearFinished = () => this.publish(this.entries.filter(entry => active(entry.status)));

  enqueue<T>(operation: string, run: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    if (signal?.aborted) return Promise.reject(abortError());
    if (this.waiting.length >= MAX_WAITING) return Promise.reject(new Error("Processing queue is full"));
    const id = ++this.nextId;
    return new Promise<T>((resolve, reject) => {
      let stopped = false;
      const cleanup = () => signal?.removeEventListener("abort", cancel);
      const cancel = () => {
        if (stopped) return;
        stopped = true;
        if (this.current?.id === id) {
          // Do not free the slot until the in-flight decode/worker settles.
          this.update(id, { status: "stopping" });
        } else {
          this.waiting = this.waiting.filter(task => task.id !== id);
          cleanup();
          this.update(id, { status: "cancelled" });
          reject(abortError());
        }
      };
      const task: Task = { id, cancel, execute: async () => {
        try {
          if (stopped) throw abortError();
          const result = await run();
          if (stopped) throw abortError();
          this.update(id, { status: "completed", progress: 100 });
          resolve(result);
        } catch (error) {
          this.update(id, { status: stopped ? "cancelled" : "failed" });
          reject(stopped ? abortError() : error);
        } finally {
          cleanup();
        }
      } };
      this.waiting.push(task);
      this.publish([...this.entries, { id, kind: "local", operation, status: "queued", progress: null }]);
      signal?.addEventListener("abort", cancel, { once: true });
      if (signal?.aborted) cancel();
      this.pump();
    });
  }

  private pump() {
    if (this.current) return;
    const task = this.waiting.shift();
    if (!task) return;
    this.current = task;
    this.update(task.id, { status: "running" });
    void task.execute().finally(() => { this.current = null; this.pump(); });
  }

  cancelLocal = (id: number) => {
    const task = this.current?.id === id ? this.current : this.waiting.find(item => item.id === id);
    task?.cancel();
  };

  // Passive server monitoring: do not retain server IDs, tokens, or payloads.
  observeServer() {
    const id = this.add("server", "server-job", "running");
    let finished = false;
    return {
      update: (progress: number, queued: boolean) => {
        if (!finished) this.update(id, { status: queued ? "queued" : "running", progress: Number.isFinite(progress) ? Math.round(Math.max(0, Math.min(100, progress))) : null });
      },
      finish: (status: "completed" | "failed" | "cancelled" | "monitor-ended") => {
        if (finished) return;
        finished = true;
        this.update(id, status === "completed" ? { status, progress: 100 } : { status });
      },
    };
  }
}

export const processingQueue = new ProcessingQueue(recordOutcome);
