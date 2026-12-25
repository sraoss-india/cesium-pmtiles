import { destroyedError } from "./errors.js";
import { LruCache } from "./lru-cache.js";

interface InFlight<T> {
  promise: Promise<T | undefined>;
  controller: AbortController;
  consumers: number;
}

/**
 * Caches results and shares in-flight work between callers. Work is aborted
 * only once every caller waiting for it has aborted.
 */
export class SharedLoader<T> {
  readonly #cache: LruCache<string, T>;
  readonly #inFlight = new Map<string, InFlight<T>>();
  #destroyed = false;

  constructor(capacity: number, weigh?: (value: T) => number) {
    this.#cache = new LruCache(capacity, weigh);
  }

  load(
    key: string,
    signal: AbortSignal | undefined,
    compute: (signal: AbortSignal) => Promise<T | undefined>,
  ): Promise<T | undefined> {
    if (this.#destroyed) {
      return Promise.reject(destroyedError("provider"));
    }
    if (signal?.aborted) {
      return Promise.reject(signal.reason);
    }
    const cached = this.#cache.get(key);
    if (cached !== undefined) {
      return Promise.resolve(cached);
    }
    const entry = this.#inFlight.get(key) ?? this.#start(key, compute);
    entry.consumers++;
    if (!signal) {
      return entry.promise;
    }
    return new Promise((resolve, reject) => {
      const onAbort = () => {
        reject(signal.reason);
        if (--entry.consumers === 0) {
          this.#remove(key, entry);
          entry.controller.abort(signal.reason);
        }
      };
      signal.addEventListener("abort", onAbort, { once: true });
      entry.promise
        .then(resolve, reject)
        .finally(() => signal.removeEventListener("abort", onAbort));
    });
  }

  /** Aborts all work and drops cached results. */
  destroy(): void {
    this.#destroyed = true;
    const entries = [...this.#inFlight.values()];
    this.#inFlight.clear();
    this.#cache.clear();
    for (const { controller } of entries) {
      controller.abort(destroyedError("provider"));
    }
  }

  #start(key: string, compute: (signal: AbortSignal) => Promise<T | undefined>): InFlight<T> {
    const controller = new AbortController();
    const { signal } = controller;
    const promise = new Promise<T | undefined>((resolve, reject) => {
      // Settle promptly even if the underlying source ignores its signal.
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      compute(signal).then(
        (value) => {
          if (!signal.aborted) {
            if (value !== undefined) {
              this.#cache.set(key, value);
            }
            this.#remove(key, entry);
          }
          resolve(value);
        },
        (error) => {
          this.#remove(key, entry);
          reject(error);
        },
      );
    });
    const entry: InFlight<T> = { promise, controller, consumers: 0 };
    this.#inFlight.set(key, entry);
    return entry;
  }

  #remove(key: string, entry: InFlight<T>): void {
    if (this.#inFlight.get(key) === entry) {
      this.#inFlight.delete(key);
    }
  }
}
