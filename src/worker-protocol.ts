import type { BuiltInElevationEncoding, ElevationGuards } from "./encoding.js";
import type { VectorRenderOptions } from "./vector/render.js";

/** Unpremultiplied RGBA pixels in row-major order, north row first. */
export interface RgbaImage {
  data: Uint8ClampedArray<ArrayBuffer> | Uint8Array<ArrayBuffer>;
  width: number;
  height: number;
}

/** Elevations in metres in row-major order, north row first. */
export interface HeightRaster {
  heights: Float32Array<ArrayBuffer>;
  width: number;
  height: number;
  /** Every opaque pixel was rejected as out of range, which suggests a wrong encoding. */
  allOutOfRange?: boolean;
}

/** The kinds of work a decoder can do, mapped to their inputs and outputs. */
export interface DecodeJobs {
  /** Decode an image and convert it to elevations. */
  heights: {
    input: { encoding: BuiltInElevationEncoding; guards: ElevationGuards };
    output: HeightRaster;
  };
  /** Decode an image to pixels, for custom elevation callbacks. */
  rgba: { input: undefined; output: RgbaImage };
  /** Decode an image to a vertically flipped `ImageBitmap`, as WebGL expects. */
  bitmap: { input: undefined; output: ImageBitmap };
  /** Draw a vector tile with the built-in style, also as a flipped `ImageBitmap`. */
  vector: { input: Omit<VectorRenderOptions, "afterRender">; output: ImageBitmap };
}

export type DecodeKind = keyof DecodeJobs;

/**
 * Main thread to worker. The compressed bytes are cloned rather than
 * transferred: they are small, they may belong to the caller's `Source`, and
 * keeping them allows a job to be retried if the worker dies.
 */
export type WorkerRequest = {
  [K in DecodeKind]: {
    id: number;
    kind: K;
    bytes: ArrayBuffer;
    input: DecodeJobs[K]["input"];
  };
}[DecodeKind];

/** Worker to main thread. Decoded output is always transferred, never copied. */
export type WorkerResponse =
  | { type: "ready" }
  | { type: "done"; id: number; output: DecodeJobs[DecodeKind]["output"] }
  | { type: "failed"; id: number; message: string };

/** Lists the buffers to hand over without copying. */
export function transferablesOf(output: DecodeJobs[DecodeKind]["output"]): Transferable[] {
  if ("heights" in output) {
    return [output.heights.buffer];
  }
  if ("data" in output) {
    return [output.data.buffer];
  }
  return [output];
}
