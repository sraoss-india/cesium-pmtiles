import workerSource from "virtual:decode-worker";
import { performDecode } from "./decode.js";
import { destroyedError, errorMessage } from "./errors.js";
import type { DecodeJobs, DecodeKind, WorkerRequest, WorkerResponse } from "./worker-protocol.js";

/** The subset of `Worker` the pool relies on. */
export interface WorkerLike {
  onmessage: ((event: MessageEvent) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  onmessageerror: ((event: MessageEvent) => void) | null;
  postMessage(message: unknown): void;
  terminate(): void;
}

/** How tiles are decoded in Web Workers. Shared by both providers. */
export interface WorkerPoolOptions {
  /**
   * Maximum number of workers; 0 decodes on the calling thread.
   * Defaults to `min(navigator.hardwareConcurrency, 4)`.
   */
  workerCount?: number | undefined;
  /**
   * URL of a self-hosted copy of `@sraoss-india/cesium-pmtiles/decode-worker.js`, for
   * sites whose Content-Security-Policy forbids `blob:` workers.
   */
  workerUrl?: string | URL | undefined;
  /** Creates workers yourself. Takes precedence over `workerUrl`. */
  createWorker?: (() => WorkerLike) | undefined;
}

interface Task {
  id: number;
  kind: DecodeKind;
  bytes: ArrayBuffer;
  input: DecodeJobs[DecodeKind]["input"];
  resolve(output: DecodeJobs[DecodeKind]["output"]): void;
  reject(error: unknown): void;
}

interface Slot {
  worker: WorkerLike;
  state: "starting" | "idle" | "busy";
  task: Task | undefined;
  dispose(): void;
}

const STARTUP_TIMEOUT_MS = 10_000;

function defaultWorkerCount(): number {
  const cores = typeof navigator === "undefined" ? undefined : navigator.hardwareConcurrency;
  return Math.min(cores || 4, 4);
}

/**
 * Bounded pool of decode workers, started on demand. If workers are missing,
 * blocked or crash, jobs run on the calling thread through the same code.
 */
export class WorkerPool {
  readonly #size: number;
  readonly #options: WorkerPoolOptions;
  readonly #slots = new Set<Slot>();
  readonly #tasks = new Set<Task>();
  readonly #queue = new Set<Task>();
  #nextId = 1;
  #workersUnavailable: boolean;
  #destroyed = false;

  constructor(options: WorkerPoolOptions = {}) {
    const size = options.workerCount ?? defaultWorkerCount();
    if (!Number.isInteger(size) || size < 0) {
      throw new RangeError("workerCount must be a non-negative integer");
    }
    this.#size = size;
    this.#options = options;
    this.#workersUnavailable =
      size === 0 || (!options.createWorker && typeof Worker === "undefined");
  }

  /** Number of live workers. */
  get activeWorkers(): number {
    return this.#slots.size;
  }

  /** Whether jobs currently run on the calling thread. */
  get usesFallback(): boolean {
    return this.#workersUnavailable && this.#slots.size === 0;
  }

  run<K extends DecodeKind>(
    kind: K,
    bytes: ArrayBuffer,
    input: DecodeJobs[K]["input"],
    signal?: AbortSignal,
  ): Promise<DecodeJobs[K]["output"]> {
    if (this.#destroyed) {
      return Promise.reject(destroyedError("worker pool"));
    }
    if (signal?.aborted) {
      return Promise.reject(signal.reason);
    }
    return new Promise((resolve, reject) => {
      const settle = () => {
        signal?.removeEventListener("abort", onAbort);
        this.#tasks.delete(task);
        this.#queue.delete(task);
      };
      const task: Task = {
        id: this.#nextId++,
        kind,
        bytes,
        input,
        resolve: (output) => {
          settle();
          resolve(output as DecodeJobs[K]["output"]);
        },
        reject: (error) => {
          settle();
          reject(error);
        },
      };
      // A job already in a worker finishes there within milliseconds; its
      // result is dropped because the promise has settled.
      const onAbort = () => task.reject(signal?.reason);
      signal?.addEventListener("abort", onAbort, { once: true });
      this.#tasks.add(task);
      if (kind === "vector" && typeof OffscreenCanvas === "undefined") {
        // Browsers without it can still draw on a canvas element, but not in a worker.
        this.#runOnThisThread(task);
        return;
      }
      this.#queue.add(task);
      this.#pump();
    });
  }

  /** Terminates all workers and rejects outstanding jobs. */
  destroy(): void {
    if (this.#destroyed) {
      return;
    }
    this.#destroyed = true;
    for (const slot of [...this.#slots]) {
      slot.dispose();
    }
    for (const task of [...this.#tasks]) {
      task.reject(destroyedError("worker pool"));
    }
  }

  #pump(): void {
    if (this.#destroyed) {
      return;
    }
    let starting = 0;
    for (const slot of this.#slots) {
      if (slot.state === "starting") {
        starting++;
      } else if (slot.state === "idle") {
        const task = this.#takeTask();
        if (!task) {
          return;
        }
        this.#assign(slot, task);
      }
    }
    while (
      !this.#workersUnavailable &&
      starting < this.#queue.size &&
      this.#slots.size < this.#size
    ) {
      this.#startWorker();
      starting++;
    }
    if (this.#slots.size === 0) {
      for (let task = this.#takeTask(); task; task = this.#takeTask()) {
        this.#runOnThisThread(task);
      }
    }
  }

  #disableWorkers(reason: string): void {
    if (this.#workersUnavailable) {
      return;
    }
    this.#workersUnavailable = true;
    console.warn(
      `[cesium-pmtiles] ${reason}; decoding on the main thread. Set workerUrl if CSP blocks blob: workers`,
    );
  }

  #takeTask(): Task | undefined {
    const task = this.#queue.values().next().value;
    if (task) {
      this.#queue.delete(task);
    }
    return task;
  }

  #assign(slot: Slot, task: Task): void {
    slot.state = "busy";
    slot.task = task;
    const { id, kind, bytes, input } = task;
    try {
      slot.worker.postMessage({ id, kind, bytes, input } as WorkerRequest);
    } catch (error) {
      slot.state = "idle";
      slot.task = undefined;
      task.reject(error);
    }
  }

  #runOnThisThread(task: Task): void {
    performDecode(task.kind, task.bytes, task.input).then(task.resolve, task.reject);
  }

  #startWorker(): void {
    let blobUrl: string | undefined;
    const revoke = () => {
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
        blobUrl = undefined;
      }
    };
    let worker: WorkerLike;
    try {
      const { createWorker, workerUrl } = this.#options;
      if (createWorker) {
        worker = createWorker();
      } else if (workerUrl) {
        worker = new Worker(workerUrl);
      } else {
        blobUrl = URL.createObjectURL(new Blob([workerSource], { type: "text/javascript" }));
        worker = new Worker(blobUrl);
      }
    } catch (error) {
      revoke();
      this.#disableWorkers(`A worker could not be started (${errorMessage(error)})`);
      return;
    }

    const fail = (reason: string) => {
      if (!this.#slots.has(slot)) {
        return;
      }
      const { task } = slot;
      slot.dispose();
      this.#disableWorkers(reason);
      // The task may have been aborted while the worker was busy with it.
      if (task && this.#tasks.has(task)) {
        this.#runOnThisThread(task);
      }
      this.#pump();
    };
    const timer = setTimeout(() => fail("A worker did not start in time"), STARTUP_TIMEOUT_MS);
    const slot: Slot = {
      worker,
      state: "starting",
      task: undefined,
      dispose: () => {
        clearTimeout(timer);
        revoke();
        worker.onmessage = null;
        worker.onerror = null;
        worker.onmessageerror = null;
        worker.terminate();
        this.#slots.delete(slot);
      },
    };
    this.#slots.add(slot);

    worker.onerror = (event) => {
      event.preventDefault?.();
      const detail = event.message ? ` (${event.message})` : "";
      fail(`A worker ${slot.state === "starting" ? "could not be started" : "crashed"}${detail}`);
    };
    worker.onmessageerror = () => fail("A worker sent an unreadable message");
    worker.onmessage = (event) => {
      const message = event.data as WorkerResponse;
      if (message.type === "ready") {
        clearTimeout(timer);
        revoke();
      } else {
        const { task } = slot;
        slot.task = undefined;
        if (task && task.id === message.id) {
          if (message.type === "done") {
            task.resolve(message.output);
          } else {
            task.reject(new Error(message.message));
          }
        }
      }
      slot.state = "idle";
      this.#pump();
    };
  }
}
