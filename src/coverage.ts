import type { Header } from "pmtiles";

const MAX_LATITUDE = 85.0511287798066;
/** PMTiles headers store degrees with 1e-7 resolution, so bounds are only that exact. */
const HEADER_RESOLUTION_DEGREES = 1e-7;

export interface TileRange {
  startX: number;
  endX: number;
  startY: number;
  endY: number;
}

export interface GeographicBounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

function mercatorX(longitude: number): number {
  return (longitude + 180) / 360;
}

function mercatorY(latitude: number): number {
  const sin = Math.sin((latitude * Math.PI) / 180);
  return 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** First and last tile overlapping `[from, to]` (in 0..1), ignoring slivers below header precision. */
function tileSpan(from: number, to: number, count: number): [number, number] {
  const tolerance = (HEADER_RESOLUTION_DEGREES / 360) * count;
  const last = count - 1;
  const start = clamp(Math.floor(from * count + tolerance), 0, last);
  const end = clamp(Math.ceil(to * count - tolerance) - 1, start, last);
  return [start, end];
}

/** The zoom range and Web Mercator tile ranges declared by a PMTiles header. */
export class ArchiveCoverage {
  readonly minZoom: number;
  readonly maxZoom: number;
  readonly bounds: Readonly<GeographicBounds>;

  constructor(header: Header) {
    const { minZoom, maxZoom, minLon, minLat, maxLon, maxLat } = header;
    if (minZoom > maxZoom) {
      throw new Error(`Invalid PMTiles header: minZoom ${minZoom} exceeds maxZoom ${maxZoom}`);
    }
    if (minLat > maxLat) {
      throw new Error(`Invalid PMTiles header: minLat ${minLat} exceeds maxLat ${maxLat}`);
    }
    this.minZoom = minZoom;
    this.maxZoom = maxZoom;
    // Some writers leave the bounds zeroed; that means "unspecified", not Null Island.
    const unspecified = minLon === 0 && minLat === 0 && maxLon === 0 && maxLat === 0;
    this.bounds = unspecified
      ? { west: -180, south: -MAX_LATITUDE, east: 180, north: MAX_LATITUDE }
      : {
          west: clamp(minLon, -180, 180),
          south: clamp(minLat, -MAX_LATITUDE, MAX_LATITUDE),
          east: clamp(maxLon, -180, 180),
          north: clamp(maxLat, -MAX_LATITUDE, MAX_LATITUDE),
        };
  }

  /** Tile ranges intersecting the bounds: two when they cross the antimeridian. */
  rangesAtLevel(level: number): TileRange[] {
    const { west, south, east, north } = this.bounds;
    const count = 2 ** level;
    const [startY, endY] = tileSpan(mercatorY(north), mercatorY(south), count);
    const spans =
      west <= east
        ? [[west, east] as const]
        : ([
            [west, 180],
            [-180, east],
          ] as const);
    return spans.map(([from, to]) => {
      const [startX, endX] = tileSpan(mercatorX(from), mercatorX(to), count);
      return { startX, endX, startY, endY };
    });
  }

  hasLevel(level: number): boolean {
    return level >= this.minZoom && level <= this.maxZoom;
  }

  /** Whether a tile overlaps the geographic bounds, regardless of zoom limits. */
  intersects(x: number, y: number, level: number): boolean {
    return this.rangesAtLevel(level).some(
      (r) => x >= r.startX && x <= r.endX && y >= r.startY && y <= r.endY,
    );
  }

  contains(x: number, y: number, level: number): boolean {
    return this.hasLevel(level) && this.intersects(x, y, level);
  }
}
