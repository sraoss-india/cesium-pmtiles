import { Canvas, createCanvas, loadImage, type SKRSContext2D } from "@napi-rs/canvas";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DEFAULT_ELEVATION_GUARDS } from "../src/encoding.js";
import { addCanvasNoise } from "./fixtures/canvas-noise.js";
import { terrainTile } from "./fixtures/terrain.js";

const field = (u: number, v: number) => 3000 + 2500 * Math.sin(u * 9) * Math.cos(v * 7);
const png = terrainTile(0, 0, 0, field).data;
const context = Object.getPrototypeOf(createCanvas(1, 1).getContext("2d")) as SKRSContext2D;
const { getImageData } = context;
const createImageBitmap = vi.fn(async (blob: Blob) =>
  Object.assign(await loadImage(Buffer.from(await blob.arrayBuffer())), { close: () => {} }),
);

beforeEach(() => {
  vi.resetModules(); // The result of the probe is kept.
  createImageBitmap.mockClear();
  vi.stubGlobal("OffscreenCanvas", class extends Canvas {});
  vi.stubGlobal("OffscreenCanvasRenderingContext2D", { prototype: context });
  vi.stubGlobal("createImageBitmap", createImageBitmap);
});
afterEach(() => {
  context.getImageData = getImageData;
});

async function heights(bytes: Uint8Array) {
  const { performDecode } = await import("../src/decode.js");
  const input = { encoding: "terrarium", guards: DEFAULT_ELEVATION_GUARDS } as const;
  return (await performDecode("heights", new Uint8Array(bytes).buffer, input)).heights;
}

async function webp() {
  const canvas = createCanvas(256, 256);
  canvas.getContext("2d").drawImage(await loadImage(Buffer.from(png)), 0, 0);
  return canvas.encode("webp", 100);
}

const expected = Float32Array.from({ length: 256 * 256 }, (_, i) => {
  const height = field(((i % 256) + 0.5) / 256, (Math.floor(i / 256) + 0.5) / 256);
  return Math.round(height * 256) / 256;
});

it("decodes PNG without a canvas, and other formats with one if it is exact", async () => {
  const reads = vi.spyOn(context, "getImageData");
  expect(await heights(png)).toEqual(expected);
  expect(reads).not.toHaveBeenCalled();
  const image = await webp();
  expect(await heights(image)).toEqual(expected);
  expect(await heights(image)).toEqual(expected);
  expect(createImageBitmap).toHaveBeenCalledTimes(2);
  expect(reads).toHaveBeenCalledTimes(3); // Two images, and the probe once.
});

it.each([false, true])("never returns altered elevations (selective: %s)", async (selective) => {
  const image = await webp();
  addCanvasNoise(selective);
  expect(await heights(png)).toEqual(expected);
  await expect(heights(image)).rejects.toThrow(
    "Canvas readback is not exact in this browser; use PNG tiles or decodeImage",
  );
  expect(createImageBitmap).not.toHaveBeenCalled();
});

it("notices when only one channel changes, for any combination of odd and even values", async () => {
  for (let channel = 0; channel < 4; channel++) {
    for (let parity = 0; parity < 8; parity++) {
      const altered = function (this: SKRSContext2D, ...args: [number, number, number, number]) {
        const image = getImageData.apply(this, args);
        for (let i = 0; i < image.data.length; i += 4) {
          const [r, g, b] = image.data.subarray(i, i + 3) as unknown as [number, number, number];
          if ((r & 1) + (g & 1) * 2 + (b & 1) * 4 === parity) {
            image.data[i + channel] = (image.data[i + channel] as number) ^ 1;
          }
        }
        return image;
      };
      context.getImageData = altered as typeof getImageData;
      vi.resetModules();
      const { isReadbackExact } = await import("../src/decode.js");
      expect(isReadbackExact(), `channel ${channel}, parity ${parity}`).toBe(false);
    }
  }
});
