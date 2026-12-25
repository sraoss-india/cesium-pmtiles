import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { Worker } from "node:worker_threads";
import { PMTiles, type RangeResponse, type Source } from "pmtiles";
import { bundleWorker } from "../../scripts/inline-worker.mjs";
import type { WorkerLike } from "../../src/worker-pool.js";

/** In-memory PMTiles source that records reads and can stall or fail them. */
export class MemorySource implements Source {
  reads: { offset: number; length: number }[] = [];
  aborted = 0;
  failNext: Error | undefined;
  #gate: Promise<void> | undefined;
  #release: (() => void) | undefined;
  readonly #bytes: Uint8Array<ArrayBuffer>;

  constructor(bytes: Uint8Array<ArrayBuffer>) {
    this.#bytes = bytes;
  }

  getKey(): string {
    return "memory";
  }

  /** Holds back further reads until `resume` is called. */
  pause(): void {
    this.#gate = new Promise((resolve) => {
      this.#release = resolve;
    });
  }

  resume(): void {
    this.#release?.();
    this.#gate = undefined;
  }

  async getBytes(offset: number, length: number, signal?: AbortSignal): Promise<RangeResponse> {
    this.reads.push({ offset, length });
    signal?.addEventListener("abort", () => this.aborted++, { once: true });
    await this.#gate;
    signal?.throwIfAborted();
    if (this.failNext) {
      const error = this.failNext;
      this.failNext = undefined;
      throw error;
    }
    return { data: this.#bytes.slice(offset, offset + length).buffer };
  }
}

export function memoryArchive(bytes: Uint8Array<ArrayBuffer>) {
  const source = new MemorySource(bytes);
  return { source, archive: new PMTiles(source) };
}

/** Serves bytes over real HTTP with Range support. */
export async function serveBytes(bytes: Uint8Array) {
  const state = { ranges: [] as string[], failNext: false };
  const server = createServer((request, response) => {
    const match = /^bytes=(\d+)-(\d+)$/.exec(request.headers.range ?? "");
    if (!match || state.failNext) {
      state.failNext = false;
      response.writeHead(500).end();
      return;
    }
    state.ranges.push(match[0]);
    const start = Number(match[1]);
    const end = Math.min(Number(match[2]), bytes.length - 1);
    response.writeHead(206, {
      "Content-Range": `bytes ${start}-${end}/${bytes.length}`,
      "Content-Length": end - start + 1,
      ETag: '"fixture"',
    });
    response.end(bytes.subarray(start, end + 1));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    state,
    url: `http://127.0.0.1:${port}/fixture.pmtiles`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

const { source: workerCode } = await bundleWorker();

/** Runs the real worker bundle on a real thread, adapted to the Web Worker interface. */
export class NodeWorker implements WorkerLike {
  onmessage: WorkerLike["onmessage"] = null;
  onerror: WorkerLike["onerror"] = null;
  onmessageerror: WorkerLike["onmessageerror"] = null;
  terminated = false;
  readonly #worker: Worker;

  constructor(code = workerCode) {
    this.#worker = new Worker(
      `const { parentPort } = require("node:worker_threads");
       globalThis.postMessage = (message, transfer) => parentPort.postMessage(message, transfer);
       parentPort.on("message", (data) => globalThis.onmessage({ data }));
       ${code}`,
      { eval: true },
    );
    this.#worker.on("message", (data) => this.onmessage?.({ data } as MessageEvent));
    this.#worker.on("error", (error) => this.onerror?.({ message: error.message } as ErrorEvent));
  }

  postMessage(message: unknown): void {
    this.#worker.postMessage(message);
  }

  terminate(): void {
    this.terminated = true;
    void this.#worker.terminate();
  }
}
