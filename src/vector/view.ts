import type { VectorTileFeature } from "@mapbox/vector-tile";

export type Context2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface Vertex {
  x: number;
  y: number;
}

/** Which part of a source tile is drawn, and how large. Lengths are CSS pixels. */
export interface TileView {
  /** Width and height of the drawn tile. */
  size: number;
  /** The source tile is drawn this many times larger than `size`, ... */
  magnification: number;
  /** ... shifted by this many tile sizes. */
  offsetX: number;
  offsetY: number;
  pixelRatio: number;
}

/**
 * Vertices of a feature in CSS pixels relative to the drawn tile. Archives are
 * untrusted: without a usable extent there is no position to compute, so the
 * feature has no vertices, and callers only ever see finite ones.
 */
export function projectGeometry(feature: VectorTileFeature, view: TileView): Vertex[][] {
  const scale = (view.size * view.magnification) / feature.extent;
  const left = view.offsetX * view.size;
  const top = view.offsetY * view.size;
  if (!(feature.extent > 0) || ![feature.extent, scale, left, top].every(Number.isFinite)) {
    return [];
  }
  return feature
    .loadGeometry()
    .map((ring) => ring.map(({ x, y }) => ({ x: x * scale - left, y: y * scale - top })));
}

/** Strokes this far outside the tile can still reach into it. */
const MARGIN = 32;

function misses(vertices: readonly Vertex[], size: number): boolean {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const { x, y } of vertices) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return maxX < -MARGIN || maxY < -MARGIN || minX > size + MARGIN || minY > size + MARGIN;
}

/** Appends a feature to a path, leaving out invisible parts and sub-pixel detail. */
export function tracePath(path: Path2D, feature: VectorTileFeature, view: TileView): void {
  const closed = feature.type === 3;
  const minStep = 0.25 / view.pixelRatio;
  for (const vertices of projectGeometry(feature, view)) {
    const first = vertices[0];
    if (!first || misses(vertices, view.size)) {
      continue;
    }
    // closePath copies the whole path in Chromium, so each ring is closed on its own.
    const part = closed ? new Path2D() : path;
    part.moveTo(first.x, first.y);
    let previous = first;
    const last = vertices.length - 1;
    for (let i = 1; i <= last; i++) {
      const vertex = vertices[i] as Vertex;
      const step = Math.abs(vertex.x - previous.x) + Math.abs(vertex.y - previous.y);
      if (step >= minStep || i === last) {
        part.lineTo(vertex.x, vertex.y);
        previous = vertex;
      }
    }
    if (closed) {
      part.closePath();
      path.addPath(part);
    }
  }
}

/** Splits a line into the stretches inside the tile (Liang-Barsky, segment by segment). */
export function clipLine(vertices: readonly Vertex[], size: number): Vertex[][] {
  const runs: Vertex[][] = [];
  let run: Vertex[] = [];
  for (let i = 1; i < vertices.length; i++) {
    const a = vertices[i - 1] as Vertex;
    const b = vertices[i] as Vertex;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    let enter = 0;
    let leave = 1;
    for (const [delta, distance] of [
      [-dx, a.x],
      [dx, size - a.x],
      [-dy, a.y],
      [dy, size - a.y],
    ] as const) {
      if (delta === 0) {
        if (distance < 0) {
          leave = -1;
        }
      } else if (delta < 0) {
        enter = Math.max(enter, distance / delta);
      } else {
        leave = Math.min(leave, distance / delta);
      }
    }
    if (enter > leave) {
      continue;
    }
    if (enter > 0 || run.length === 0) {
      run = [{ x: a.x + dx * enter, y: a.y + dy * enter }];
      runs.push(run);
    }
    run.push({ x: a.x + dx * leave, y: a.y + dy * leave });
    if (leave < 1) {
      run = [];
    }
  }
  return runs;
}

type Stop = readonly [zoom: number, value: number];

/** Zoom and value pairs in ascending order. */
export type Stops = readonly [Stop, ...Stop[]];

/** Interpolates exponentially, so that line widths grow with the map scale. */
export function interpolate(stops: Stops, zoom: number, base = 1.6): number {
  let [lowZoom, lowValue] = stops[0];
  if (zoom <= lowZoom) {
    return lowValue;
  }
  for (const [highZoom, highValue] of stops) {
    if (zoom <= highZoom) {
      const t = (base ** (zoom - lowZoom) - 1) / (base ** (highZoom - lowZoom) - 1);
      return lowValue + (highValue - lowValue) * t;
    }
    [lowZoom, lowValue] = [highZoom, highValue];
  }
  return lowValue;
}
