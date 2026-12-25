import { createCanvas, Path2D } from "@napi-rs/canvas";
import { expect, it } from "vitest";
import { performDecode } from "../../src/decode.js";
import { DEFAULT_ELEVATION_GUARDS, decodeElevations } from "../../src/encoding.js";
import { sampleHeightGrid } from "../../src/height-grid.js";
import { LIGHT_THEME, renderVectorTile } from "../../src/vector.js";
import { townTile } from "../fixtures/mvt.js";
import { terrainTile } from "../fixtures/terrain.js";

const BUDGET_MS = 5;
const ITERATIONS = 100;

async function median(work: () => unknown): Promise<number> {
  const times: number[] = [];
  for (let i = 0; i < ITERATIONS + 20; i++) {
    const start = performance.now();
    await work();
    // Skip the first runs, which measure JIT compilation.
    if (i >= 20) times.push(performance.now() - start);
  }
  return times.sort((a, b) => a - b)[ITERATIONS >> 1] as number;
}

it(`decodes a 256x256 tile in under ${BUDGET_MS} ms`, async () => {
  const bytes = terrainTile(9, 365, 215).data.slice().buffer;
  const input = { encoding: "terrarium", guards: DEFAULT_ELEVATION_GUARDS } as const;
  const raster = await performDecode("heights", bytes, input);
  const rgba = (await performDecode("rgba", bytes, undefined)).data;
  const neighborhood = Array.from({ length: 9 }, () => raster);
  expect(raster.heights).toHaveLength(256 * 256);
  expect(raster.heights.every(Number.isFinite)).toBe(true);
  expect(sampleHeightGrid(neighborhood, 65).every(Number.isFinite)).toBe(true);

  const full = await median(() => performDecode("heights", bytes, input));
  const convert = await median(() => decodeElevations(rgba, "terrarium", DEFAULT_ELEVATION_GUARDS));
  const sample = await median(() => sampleHeightGrid(neighborhood, 65));
  console.log(
    `256x256 tile, median of ${ITERATIONS}: PNG to heights ${full.toFixed(2)} ms ` +
      `(RGB to heights ${convert.toFixed(3)} ms); 65x65 grid ${sample.toFixed(3)} ms`,
  );
  expect(full).toBeLessThan(BUDGET_MS);
});

it("draws a 512x512 vector tile", async () => {
  const bytes = townTile(4);
  const canvas = createCanvas(512, 512);
  const context = canvas.getContext("2d") as unknown as CanvasRenderingContext2D;
  const options = { theme: LIGHT_THEME, level: 15, tileSize: 256, pixelRatio: 2 };
  Object.assign(globalThis, { Path2D });
  const time = await median(() => renderVectorTile(context, bytes, options));
  console.log(`small synthetic vector tile at 512x512: ${time.toFixed(2)} ms`);
});
