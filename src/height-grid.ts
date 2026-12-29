import { Cartesian3, Cartographic, Math as CesiumMath, WebMercatorTilingScheme } from "cesium";
import { assertFiniteHeight } from "./encoding.js";
import type { AncestorOffset, TileCoordinates } from "./tile-store.js";
import type { HeightRaster } from "./worker-protocol.js";

/**
 * A tile and its eight neighbours in row-major order, north-west first, so the
 * tile itself is at {@link CENTER_INDEX}. Neighbours that do not exist are `undefined`.
 */
export type Neighborhood = readonly (HeightRaster | undefined)[];

/** Position of the tile itself in a {@link Neighborhood}. */
export const CENTER_INDEX = 4;

/** A tile without neighbours. */
export function neighborhoodOf(raster: HeightRaster): Neighborhood {
  return Array.from({ length: 9 }, (_, i) => (i === CENTER_INDEX ? raster : undefined));
}

/** One height for all places, or a function of the position in degrees. */
export type FallbackHeight = number | ((longitude: number, latitude: number) => number);

/** Replaces the `NaN`s of a raster by the fallback height at the centres of these pixels. */
export function fillVoids(
  { heights, width, height }: HeightRaster,
  { x, y, level }: TileCoordinates,
  fallback: FallbackHeight,
  tilingScheme = new WebMercatorTilingScheme(),
): void {
  if (typeof fallback !== "function") {
    for (let i = 0; i < heights.length; i++) {
      if (Number.isNaN(heights[i])) {
        assertFiniteHeight("fallbackHeight", fallback);
        heights[i] = fallback;
      }
    }
    return;
  }
  const native = tilingScheme.tileXYToNativeRectangle(x, y, level);
  const point = new Cartesian3();
  const cartographic = new Cartographic();
  for (let row = 0, i = 0; row < height; row++) {
    point.y = CesiumMath.lerp(native.north, native.south, (row + 0.5) / height);
    for (let column = 0; column < width; column++, i++) {
      if (Number.isNaN(heights[i])) {
        point.x = CesiumMath.lerp(native.west, native.east, (column + 0.5) / width);
        tilingScheme.projection.unproject(point, cartographic);
        const value = fallback(
          CesiumMath.toDegrees(cartographic.longitude),
          CesiumMath.toDegrees(cartographic.latitude),
        );
        assertFiniteHeight("fallbackHeight", value);
        heights[i] = value;
      }
    }
  }
}

interface Axis {
  /** Which tile each sample falls in: 0 before, 1 centre, 2 after. */
  tiles: Uint8Array;
  /** Pixel index inside that tile. */
  pixels: Uint32Array;
  weights: Float64Array;
}

/** For every grid vertex, the two pixels around it and their linear weights. */
function buildAxis(gridSize: number, rasterSize: number): Axis {
  const tiles = new Uint8Array(gridSize * 2);
  const pixels = new Uint32Array(gridSize * 2);
  const weights = new Float64Array(gridSize * 2);
  for (let i = 0; i < gridSize; i++) {
    // Pixels are areas: pixel p is centred on p + 0.5.
    const position = (i / (gridSize - 1)) * rasterSize - 0.5;
    const first = Math.floor(position);
    const fraction = position - first;
    for (let k = 0; k < 2; k++) {
      const pixel = first + k;
      const tile = pixel < 0 ? 0 : pixel >= rasterSize ? 2 : 1;
      tiles[i * 2 + k] = tile;
      pixels[i * 2 + k] = pixel - (tile - 1) * rasterSize;
      weights[i * 2 + k] = k === 0 ? 1 - fraction : fraction;
    }
  }
  return { tiles, pixels, weights };
}

/** Bilinear height at fractional pixel coordinates, clamped to the raster. */
function heightAt({ heights, width, height }: HeightRaster, column: number, row: number): number {
  const x = Math.min(Math.max(column, 0), width - 1);
  const y = Math.min(Math.max(row, 0), height - 1);
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(x0 + 1, width - 1);
  const y1 = Math.min(y0 + 1, height - 1);
  const fx = x - x0;
  const fy = y - y0;
  const at = (px: number, py: number) => heights[py * width + px] as number;
  const north = at(x0, y0) * (1 - fx) + at(x1, y0) * fx;
  const south = at(x0, y1) * (1 - fx) + at(x1, y1) * fx;
  return north * (1 - fy) + south * fy;
}

/** Offsets of the tiles that touch a position, which is 0 to 1 inside the centre tile. */
function touching(position: number): readonly number[] {
  if (position === 0) return [-1, 0];
  if (position === 1) return [0, 1];
  return [Math.floor(position)];
}

/**
 * Height anywhere in the neighbourhood: the mean of what every tile touching
 * the position has there, or `undefined` if none exists. Each tile is sampled at
 * its own resolution and tiles are visited in geographic order, so on a shared
 * edge all of them arrive at exactly the same number.
 */
function surfaceHeight(neighborhood: Neighborhood, u: number, v: number): number | undefined {
  let sum = 0;
  let count = 0;
  for (const dy of touching(v)) {
    for (const dx of touching(u)) {
      const raster = neighborhood[(dy + 1) * 3 + dx + 1];
      if (raster) {
        sum += heightAt(raster, (u - dx) * raster.width - 0.5, (v - dy) * raster.height - 0.5);
        count++;
      }
    }
  }
  return count > 0 ? sum / count : undefined;
}

/**
 * Height of a vertex inside the centre tile, from the four pixels around it.
 * `rasters` holds only neighbours whose pixels line up with the centre tile;
 * the weights of the others are redistributed.
 */
function interiorHeight(
  rasters: readonly (Float32Array | undefined)[],
  rasterWidth: number,
  rows: Axis,
  columns: Axis,
  row: number,
  column: number,
): number {
  let sum = 0;
  let total = 0;
  for (let j = row * 2; j < row * 2 + 2; j++) {
    const rasterRow = (rows.tiles[j] as number) * 3;
    const rowStart = (rows.pixels[j] as number) * rasterWidth;
    const rowWeight = rows.weights[j] as number;
    for (let i = column * 2; i < column * 2 + 2; i++) {
      const heights = rasters[rasterRow + (columns.tiles[i] as number)];
      const weight = rowWeight * (columns.weights[i] as number);
      if (heights && weight > 0) {
        sum += weight * (heights[rowStart + (columns.pixels[i] as number)] as number);
        total += weight;
      }
    }
  }
  return sum / total;
}

/**
 * Bilinearly samples a tile onto a `gridSize` x `gridSize` grid whose outer
 * vertices lie exactly on the tile edges and agree with the adjacent tiles.
 */
export function sampleHeightGrid(
  neighborhood: Neighborhood,
  gridSize: number,
): Float32Array<ArrayBuffer> {
  const center = neighborhood[CENTER_INDEX];
  if (!center) {
    throw new Error("The centre tile is required");
  }
  const { width, height } = center;
  // Interior vertices only reach into a neighbour when the grid is much finer
  // than the raster. Pixels of a differently sized neighbour do not line up, so
  // they are left out there and the remaining weights renormalised.
  const rasters = neighborhood.map((raster) =>
    raster && raster.width === width && raster.height === height ? raster.heights : undefined,
  );
  const columns = buildAxis(gridSize, width);
  const rows = width === height ? columns : buildAxis(gridSize, height);
  const out = new Float32Array(gridSize * gridSize);
  const last = gridSize - 1;

  for (let row = 0, o = 0; row < gridSize; row++) {
    for (let column = 0; column < gridSize; column++, o++) {
      const onOutline = row === 0 || row === last || column === 0 || column === last;
      out[o] = onOutline
        ? (surfaceHeight(neighborhood, column / last, row / last) as number)
        : interiorHeight(rasters, width, rows, columns, row, column);
    }
  }
  return out;
}

/**
 * Size of the largest pixels of all tiles touching a position, as a fraction of a
 * tile. On a shared edge, every tile there arrives at the same size.
 */
function pixelSize(
  neighborhood: Neighborhood,
  u: number,
  v: number,
  side: "width" | "height",
): number {
  let size = 0;
  for (const dy of touching(v)) {
    for (const dx of touching(u)) {
      const raster = neighborhood[(dy + 1) * 3 + dx + 1];
      if (raster) {
        size = Math.max(size, 1 / raster[side]);
      }
    }
  }
  return size;
}

/**
 * Mean slope around a position, as the rise over the length of a whole tile.
 * Where the next tile is missing, only the side inside the centre tile counts.
 */
function slopeAt(
  heightOf: (position: number) => number | undefined,
  position: number,
  reach: number,
  pixel: number,
): number {
  let from = position - reach;
  let to = position + reach;
  let start = heightOf(from);
  let end = heightOf(to);
  // Outside of the centres of the outermost pixels nothing is known.
  if (start === undefined) {
    from = 0.5 * pixel;
    start = heightOf(from);
  }
  if (end === undefined) {
    to = 1 - 0.5 * pixel;
    end = heightOf(to);
  }
  return to > from ? ((end as number) - (start as number)) / (to - from) : 0;
}

/**
 * Slopes towards the east and the south at the vertices of `sampleHeightGrid`,
 * two numbers for each, as the rise over the length of a whole tile. They are
 * central differences of the full raster, each across one cell of the grid or two
 * pixels if that is more, and agree with those of adjacent tiles if these are
 * given, whatever their resolution.
 */
export function sampleSlopeGrid(neighborhood: Neighborhood, gridSize: number): Float32Array {
  const last = gridSize - 1;
  const out = new Float32Array(gridSize * gridSize * 2);
  for (let row = 0, o = 0; row < gridSize; row++) {
    const v = row / last;
    for (let column = 0; column < gridSize; column++) {
      const u = column / last;
      const pixelX = pixelSize(neighborhood, u, v, "width");
      const pixelY = pixelSize(neighborhood, u, v, "height");
      // At most half a tile, to stay within the neighbours.
      const reachX = Math.min(0.5, Math.max(0.5 / last, pixelX));
      const reachY = Math.min(0.5, Math.max(0.5 / last, pixelY));
      out[o++] = slopeAt((x) => surfaceHeight(neighborhood, x, v), u, reachX, pixelX);
      out[o++] = slopeAt((y) => surfaceHeight(neighborhood, u, y), v, reachY, pixelY);
    }
  }
  return out;
}

/** Bilinearly enlarges the part of an ancestor raster covered by a descendant tile. */
export function overzoomHeights(ancestor: HeightRaster, offset: AncestorOffset): HeightRaster {
  const { width, height } = ancestor;
  const scale = 2 ** offset.levels;
  const heights = new Float32Array(width * height);
  for (let row = 0, o = 0; row < height; row++) {
    const y = (offset.y * height + row + 0.5) / scale - 0.5;
    for (let column = 0; column < width; column++, o++) {
      const x = (offset.x * width + column + 0.5) / scale - 0.5;
      heights[o] = heightAt(ancestor, x, y);
    }
  }
  return { heights, width, height };
}
