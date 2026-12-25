import { performDecode } from "./decode.js";
import { errorMessage } from "./errors.js";
import { transferablesOf, type WorkerRequest, type WorkerResponse } from "./worker-protocol.js";

/** The part of `DedicatedWorkerGlobalScope` used here; the DOM lib does not declare it. */
interface WorkerScope {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage(message: WorkerResponse, transfer?: Transferable[]): void;
}

const scope = globalThis as unknown as WorkerScope;

scope.onmessage = async ({ data }) => {
  const { id, kind, bytes, input } = data;
  try {
    const output = await performDecode(kind, bytes, input);
    scope.postMessage({ type: "done", id, output }, transferablesOf(output));
  } catch (error) {
    scope.postMessage({ type: "failed", id, message: errorMessage(error) });
  }
};

// Jobs are only sent after this, so a worker blocked by CSP never loses any.
scope.postMessage({ type: "ready" });
