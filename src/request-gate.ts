import { type Request, RequestScheduler } from "cesium";

/**
 * Bridges Cesium's `Request` objects to `AbortSignal`s and bounds concurrency.
 *
 * Cesium never cancels in-flight tile requests made outside its own scheduler.
 * What it does support is deferral: returning `undefined` makes it ask again
 * next frame, by which time tiles that left the view are no longer wanted.
 */
export class RequestGate {
  readonly #limit: number;
  readonly #active = new Set<AbortController>();

  constructor(limit: number) {
    if (!Number.isInteger(limit) || limit < 1) {
      throw new RangeError("maxConcurrentRequests must be a positive integer");
    }
    this.#limit = limit;
  }

  run<T>(
    request: Request | undefined,
    signal: AbortSignal | undefined,
    work: (signal: AbortSignal) => Promise<T>,
  ): Promise<T> | undefined {
    // Callers such as sampleTerrain pass no request and are never deferred.
    if (request?.throttleByServer && this.#active.size >= this.#limit) {
      return undefined;
    }
    const controller = new AbortController();
    const onAbort = () => controller.abort(signal?.reason);
    if (signal?.aborted) {
      onAbort();
    }
    signal?.addEventListener("abort", onAbort, { once: true });
    if (request) {
      const previous = request.cancelFunction as Request.CancelCallback | undefined;
      request.cancelFunction = () => {
        previous?.();
        controller.abort();
      };
    }
    this.#active.add(controller);
    return work(controller.signal).finally(() => {
      this.#active.delete(controller);
      signal?.removeEventListener("abort", onAbort);
      if (request) {
        requestSceneUpdate();
      }
    });
  }

  /** Aborts every request, including those only waiting to hand over a cached result. */
  abortAll(reason: Error): void {
    for (const controller of this.#active) {
      controller.abort(reason);
    }
  }
}

/**
 * With `requestRenderMode` enabled Cesium only renders when told to; this is
 * the event its own network layer raises when a response arrives.
 */
function requestSceneUpdate(): void {
  const scheduler = RequestScheduler as unknown as {
    requestCompletedEvent?: { raiseEvent(): void };
  };
  scheduler.requestCompletedEvent?.raiseEvent();
}
