import { decodeElevationsChecked } from "./encoding.js";
import { decodePng, isPng } from "./png.js";
import { renderVectorTile } from "./vector/render.js";
import type { DecodeJobs, DecodeKind, RgbaImage } from "./worker-protocol.js";

function ascii(bytes: Uint8Array, start: number, text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    if (bytes[start + i] !== text.charCodeAt(i)) {
      return false;
    }
  }
  return true;
}

function sniffMimeType(bytes: Uint8Array): string {
  if (isPng(bytes)) {
    return "image/png";
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    return "image/jpeg";
  }
  if (ascii(bytes, 0, "RIFF") && ascii(bytes, 8, "WEBP")) {
    return "image/webp";
  }
  if (ascii(bytes, 4, "ftypavi")) {
    return "image/avif";
  }
  return "";
}

function hasNativePixelDecoder(): boolean {
  return typeof createImageBitmap === "function" && typeof OffscreenCanvas === "function";
}

let exactReadback: boolean | undefined;

/**
 * Whether a canvas returns the pixels drawn on it. Some browsers add noise against
 * fingerprinting, always or in private windows, and one step of red is 256 m in
 * Terrarium tiles. Tried once per thread, with 256 different opaque colours, in which
 * odd and even values of red, green and blue occur in all combinations.
 */
export function isReadbackExact(): boolean {
  if (exactReadback === undefined) {
    const size = 16;
    const context = new OffscreenCanvas(size, size).getContext("2d", { willReadFrequently: true });
    const expected: number[] = [];
    for (let i = 0; i < size * size; i++) {
      const g = (i * 97 + (i >> 1)) & 255;
      const b = (i * 59 + (i >> 2)) & 255;
      expected.push(i, g, b, 255);
      if (context) {
        context.fillStyle = `rgb(${i},${g},${b})`;
        context.fillRect(i % size, Math.floor(i / size), 1, 1);
      }
    }
    const actual = context?.getImageData(0, 0, size, size).data;
    exactReadback = expected.every((value, i) => actual?.[i] === value);
  }
  return exactReadback;
}

async function decodeRgbaNative(blob: Blob): Promise<RgbaImage> {
  const bitmap = await createImageBitmap(blob, {
    // Colour management or premultiplication would alter the encoded elevations.
    colorSpaceConversion: "none",
    premultiplyAlpha: "none",
  });
  try {
    const { width, height } = bitmap;
    const context = new OffscreenCanvas(width, height).getContext("2d", {
      willReadFrequently: true,
    });
    if (!context) {
      throw new Error("Could not create a 2D canvas context");
    }
    context.drawImage(bitmap, 0, 0);
    return { data: context.getImageData(0, 0, width, height).data, width, height };
  } finally {
    bitmap.close();
  }
}

async function decodeRgba(buffer: ArrayBuffer): Promise<RgbaImage> {
  const bytes = new Uint8Array(buffer);
  // Never through a canvas, which may alter pixels.
  if (isPng(bytes)) {
    return decodePng(bytes);
  }
  const type = sniffMimeType(bytes);
  if (!hasNativePixelDecoder()) {
    throw new Error(
      `No decoder available for ${type || "this image format"} in this environment; provide the decodeImage option`,
    );
  }
  if (!isReadbackExact()) {
    throw new Error("Canvas readback is not exact in this browser; use PNG tiles or decodeImage");
  }
  // Browsers might decode a truncated file partially.
  if (type === "image/webp" && new DataView(buffer).getUint32(4, true) + 8 > buffer.byteLength) {
    throw new Error("Corrupt WebP: unexpected end of data");
  }
  return decodeRgbaNative(new Blob([bytes], { type }));
}

/**
 * Orients an image the way Cesium expects: WebGL ignores `UNPACK_FLIP_Y` for
 * `ImageBitmap`, so bitmaps have to be flipped when they are created.
 */
export function toFlippedBitmap(source: ImageBitmapSource): Promise<ImageBitmap> {
  if (typeof createImageBitmap !== "function") {
    return Promise.reject(new Error("createImageBitmap is not available in this environment"));
  }
  return createImageBitmap(source, { imageOrientation: "flipY", premultiplyAlpha: "none" });
}

function createCanvas(size: number): OffscreenCanvas | HTMLCanvasElement {
  if (typeof OffscreenCanvas === "function") {
    return new OffscreenCanvas(size, size);
  }
  if (typeof document === "undefined") {
    throw new Error("Drawing vector tiles needs OffscreenCanvas or a DOM");
  }
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

function drawVector(
  bytes: ArrayBuffer,
  options: DecodeJobs["vector"]["input"],
): Promise<ImageBitmap> {
  const canvas = createCanvas(Math.round(options.tileSize * options.pixelRatio));
  // Software rendering: many tiny paths, and the GPU is busy with the globe.
  const context = canvas.getContext("2d", { willReadFrequently: true }) as
    | CanvasRenderingContext2D
    | OffscreenCanvasRenderingContext2D
    | null;
  if (!context) {
    throw new Error("Could not create a 2D canvas context");
  }
  renderVectorTile(context, bytes, options);
  return toFlippedBitmap(canvas);
}

/** Runs one decode job on the current thread. Shared by the worker and the fallback path. */
export async function performDecode<K extends DecodeKind>(
  kind: K,
  bytes: ArrayBuffer,
  input: DecodeJobs[K]["input"],
): Promise<DecodeJobs[K]["output"]> {
  if (kind === "bitmap") {
    const type = sniffMimeType(new Uint8Array(bytes));
    return toFlippedBitmap(new Blob([bytes], { type }));
  }
  if (kind === "vector") {
    return drawVector(bytes, input as DecodeJobs["vector"]["input"]);
  }
  const image = await decodeRgba(bytes);
  if (kind === "rgba") {
    return image;
  }
  const { encoding, guards } = input as DecodeJobs["heights"]["input"];
  return {
    ...decodeElevationsChecked(image.data, encoding, guards),
    width: image.width,
    height: image.height,
  };
}
