/**
 * Request-ID routed image worker client. Keep one shared worker until a
 * transport failure or task timeout requires a restart.
 */
import type { WorkerRequest, WorkerResponse, WorkerTaskType } from "@/workers/image.worker";
import { debugLog } from "@/lib/debug";
import { processingQueue } from "@/lib/processing-queue";
import { decodeBitmap } from "@/lib/bitmap-decoder";

type PendingTask = {
  resolve: (blob: Blob) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

const TASK_TIMEOUT_MS = 120_000;

export class ImageWorkerClient {
  private worker: Worker | null = null;
  private pending = new Map<string, PendingTask>();
  private idCounter = 0;

  private take(id: string) {
    const task = this.pending.get(id);
    if (task) {
      this.pending.delete(id);
      clearTimeout(task.timer);
    }
    return task;
  }

  private rejectAll(error: Error) {
    for (const id of this.pending.keys()) this.take(id)?.reject(error);
  }

  private getWorker(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(
      new URL("../workers/image.worker.ts", import.meta.url),
      { type: "module" }
    );
    this.worker = worker;
    debugLog("client-worker", "Worker started");

    worker.addEventListener("message", (event: MessageEvent<WorkerResponse>) => {
      if (this.worker !== worker) return;
      const { id, blob, error } = event.data;
      const task = this.take(id);
      if (!task) return;
      if (error) task.reject(new Error(error));
      else if (blob) task.resolve(blob);
      else task.reject(new Error("Worker returned no blob and no error"));
    });

    const crash = (message: string) => {
      if (this.worker !== worker) return;
      debugLog("client-worker", "Worker failed", { message });
      this.worker = null;
      worker.terminate();
      this.rejectAll(new Error(message));
    };
    worker.addEventListener("error", event => crash(event.message || "Image worker crashed"));
    worker.addEventListener("messageerror", () => crash("Image worker message could not be decoded"));
    return worker;
  }

  async process(
    type: WorkerTaskType,
    file: File,
    options: WorkerRequest["options"] = {}
  ): Promise<Blob> {
    const worker = this.getWorker();
    const id = type + "-" + ++this.idCounter;
    let bitmap: ImageBitmap | null = await decodeBitmap(file);
    try {
      // Decode may finish after a crash or explicit termination.
      if (this.worker !== worker) throw new Error("Image worker restarted before dispatch");
      return await new Promise<Blob>((resolve, reject) => {
        const timer = setTimeout(() => {
          const task = this.take(id);
          if (!task) return;
          task.reject(new Error("Image processing timed out"));
          // This is a shared worker: other dispatched requests are rejected too.
          if (this.worker === worker) this.terminate();
        }, TASK_TIMEOUT_MS);
        this.pending.set(id, { resolve, reject, timer });
        try {
          const request: WorkerRequest = { id, type, bitmap: bitmap!, options };
          worker.postMessage(request, [bitmap!]);
          bitmap = null; // Ownership transfers only after successful dispatch.
        } catch (error) {
          this.take(id)?.reject(error instanceof Error ? error : new Error(String(error)));
        }
      });
    } finally {
      // Dispatch failure or restart during decode leaves ownership on this thread.
      bitmap?.close();
    }
  }

  terminate() {
    const worker = this.worker;
    this.worker = null;
    worker?.terminate();
    this.rejectAll(new Error("Image worker terminated"));
  }
}

// Keep the transport class independently testable; all production callers use
// the queued facade. No additional worker instance per task.
const transport = new ImageWorkerClient();
export const imageWorkerClient = {
  process(type: WorkerTaskType, file: File, options: WorkerRequest["options"] = {}, signal?: AbortSignal) {
    return processingQueue.enqueue(type, () => transport.process(type, file, options), signal);
  },
};
