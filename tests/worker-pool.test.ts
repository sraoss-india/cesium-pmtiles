import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import { DEFAULT_ELEVATION_GUARDS } from "../src/encoding.js";
import { type WorkerLike, WorkerPool } from "../src/worker-pool.js";
import type { WorkerRequest } from "../src/worker-protocol.js";
import { encodePng, terrariumPixel } from "./fixtures/archive.js";
import { NodeWorker } from "./fixtures/sources.js";

const input = { encoding: "terrarium", guards: DEFAULT_ELEVATION_GUARDS } as const;
const png = encodePng(64, 64, (x, y) => terrariumPixel(-100 + x * 100 + y / 7)).buffer;

/** A worker under test control. */
class ManualWorker implements WorkerLike {
  onmessage: WorkerLike["onmessage"] = null;
  onerror: WorkerLike["onerror"] = null;
  onmessageerror: WorkerLike["onmessageerror"] = null;
  terminated = false;
  received: WorkerRequest[] = [];
  postMessage(message: unknown) {
    this.received.push(message as WorkerRequest);
  }
  terminate() {
    this.terminated = true;
  }
  emit(data: unknown) {
    this.onmessage?.({ data } as MessageEvent);
  }
  crash() {
    this.onerror?.({ message: "crash" } as ErrorEvent);
  }
}

function manualPool(workerCount: number) {
  const workers: ManualWorker[] = [];
  const pool = new WorkerPool({
    workerCount,
    createWorker: () => {
      const worker = new ManualWorker();
      workers.push(worker);
      return worker;
    },
  });
  const heights = (signal?: AbortSignal) => pool.run("heights", png, input, signal);
  return { pool, workers, heights };
}

describe("WorkerPool", () => {
  const pools: WorkerPool[] = [];
  const track = (pool: WorkerPool) => {
    pools.push(pool);
    return pool;
  };
  let warn: MockInstance<typeof console.warn>;
  beforeEach(() => {
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    for (const pool of pools.splice(0)) pool.destroy();
  });

  it("produces bit-identical heights on a real thread and on the fallback path", async () => {
    const threaded = track(new WorkerPool({ createWorker: () => new NodeWorker() }));
    const fallback = track(new WorkerPool({ workerCount: 0 }));
    const a = await threaded.run("heights", png, input);
    const b = await fallback.run("heights", png, input);
    expect(threaded.usesFallback).toBe(false);
    expect(threaded.activeWorkers).toBe(1);
    expect(fallback.usesFallback).toBe(true);
    expect(new Uint8Array(a.heights.buffer)).toEqual(new Uint8Array(b.heights.buffer));
    expect(a.heights[0]).toBe(-100);
  });

  it("keeps the caller's bytes usable and reports decode errors from the thread", async () => {
    const pool = track(new WorkerPool({ createWorker: () => new NodeWorker() }));
    await pool.run("rgba", png, undefined);
    expect(png.byteLength).toBeGreaterThan(0);
    await expect(pool.run("heights", png.slice(0, 200), input)).rejects.toThrow("Corrupt PNG");
    await expect(pool.run("heights", png, input)).resolves.toMatchObject({ width: 64 });
  });

  it("falls back automatically when Worker does not exist", async () => {
    expect(typeof Worker).toBe("undefined");
    const pool = track(new WorkerPool());
    expect(pool.usesFallback).toBe(true);
    await expect(pool.run("heights", png, input)).resolves.toMatchObject({ width: 64 });
    // Normal in Node.js, so nothing to warn about.
    expect(warn).not.toHaveBeenCalled();
  });

  it("never exceeds its size and queues the rest", () => {
    const { pool, workers, heights } = manualPool(2);
    track(pool);
    for (let i = 0; i < 5; i++) heights().catch(() => {});
    expect(workers).toHaveLength(2);
    expect(workers[0]?.received).toHaveLength(0);
    for (const worker of workers) worker.emit({ type: "ready" });
    expect(workers.map((w) => w.received.length)).toEqual([1, 1]);
    workers[0]?.emit({ type: "failed", id: workers[0].received[0]?.id, message: "x" });
    expect(workers[0]?.received).toHaveLength(2);
  });

  it("starts only as many workers as there are jobs", () => {
    const { pool, workers, heights } = manualPool(4);
    track(pool);
    expect(workers).toHaveLength(0);
    heights().catch(() => {});
    expect(workers).toHaveLength(1);
  });

  it.each(["throws", "errors", "hangs"])("falls back when starting a worker %s", async (how) => {
    if (how === "hangs") vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const worker = new ManualWorker();
    const pool = track(
      new WorkerPool({
        workerCount: 1,
        createWorker: () => {
          if (how === "throws") throw new Error("blocked by CSP");
          return worker;
        },
      }),
    );
    const result = pool.run("heights", png, input);
    if (how === "errors") worker.crash();
    if (how === "hangs") vi.advanceTimersByTime(60_000);
    await expect(result).resolves.toMatchObject({ width: 64, height: 64 });
    expect(pool.usesFallback).toBe(true);
    expect(worker.terminated).toBe(how !== "throws");
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]?.[0]).toMatch(/start.*main thread.*workerUrl/);
  });

  it("warns once however many workers crash", async () => {
    const { pool, workers, heights } = manualPool(2);
    track(pool);
    const results = [heights(), heights()];
    for (const worker of workers) worker.emit({ type: "ready" });
    for (const worker of workers) worker.crash();
    await Promise.all(results);
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]?.[0]).toContain("A worker crashed (crash)");
  });

  it("finishes a job whose worker crashed", async () => {
    const { pool, workers, heights } = manualPool(1);
    track(pool);
    const result = heights();
    workers[0]?.emit({ type: "ready" });
    expect(workers[0]?.received).toHaveLength(1);
    workers[0]?.crash();
    await expect(result).resolves.toMatchObject({ width: 64 });
  });

  it("aborts queued and running jobs, and ignores late results", async () => {
    const { pool, workers, heights } = manualPool(1);
    track(pool);
    const [running, queued] = [new AbortController(), new AbortController()];
    const first = heights(running.signal);
    const second = heights(queued.signal);
    const worker = workers[0] as ManualWorker;
    worker.emit({ type: "ready" });
    running.abort();
    queued.abort();
    await expect(first).rejects.toMatchObject({ name: "AbortError" });
    await expect(second).rejects.toMatchObject({ name: "AbortError" });
    const third = heights();
    const output = { heights: new Float32Array(1), width: 1, height: 1 };
    worker.emit({ type: "done", id: worker.received[0]?.id, output });
    expect(worker.received).toHaveLength(2);
    worker.emit({ type: "done", id: worker.received[1]?.id, output });
    await expect(third).resolves.toBe(output);
    await expect(heights(AbortSignal.abort())).rejects.toMatchObject({ name: "AbortError" });
  });

  it("terminates workers and rejects everything on destroy", async () => {
    const { pool, workers, heights } = manualPool(2);
    const jobs = [heights(), heights(), heights()];
    workers[0]?.emit({ type: "ready" });
    pool.destroy();
    pool.destroy();
    for (const job of jobs) await expect(job).rejects.toThrow("destroyed");
    expect(workers.every((w) => w.terminated)).toBe(true);
    expect(pool.activeWorkers).toBe(0);
    await expect(heights()).rejects.toThrow("destroyed");
  });

  it("validates its size", () => {
    expect(() => new WorkerPool({ workerCount: -1 })).toThrow(RangeError);
  });
});
