import { Cartographic, Math as CesiumMath, Rectangle, WebMercatorTilingScheme } from "cesium";
import type { Header } from "pmtiles";

/**
 * PMTiles headers round degrees to 1e-7° steps, so rounding error is at most
 * 0.5e-7° plus float64 epsilon at ±180°.
 */
const HALF_HEADER_RESOLUTION_RADIANS = CesiumMath.toRadians(0.5e-7) + CesiumMath.EPSILON14;

export interface TileRange {
  startX: number;
  endX: number;
  startY: number;
  endY: number;
}

/** Pulls both ends of a non-empty radian span inward by header precision, or uses its midpoint. */
function insetSpan(from: number, to: number): [number, number] {
  const start = from + HALF_HEADER_RESOLUTION_RADIANS;
  const end = to - HALF_HEADER_RESOLUTION_RADIANS;
  if (start <= end) {
    return [start, end];
  }
  const middle = (from + to) / 2;
  return [middle, middle];
}

/** The zoom range and Web Mercator tile ranges declared by a PMTiles header. */
export class ArchiveCoverage {
  readonly minZoom: number;
  readonly maxZoom: number;
  readonly tilingScheme: WebMercatorTilingScheme;
  readonly rectangle: Rectangle;

  constructor(header: Header, tilingScheme = new WebMercatorTilingScheme()) {
    const { minZoom, maxZoom, minLon, minLat, maxLon, maxLat } = header;
    if (minZoom > maxZoom) {
      throw new Error(`Invalid PMTiles header: minZoom ${minZoom} exceeds maxZoom ${maxZoom}`);
    }
    if (minLat > maxLat) {
      throw new Error(`Invalid PMTiles header: minLat ${minLat} exceeds maxLat ${maxLat}`);
    }
    this.minZoom = minZoom;
    this.maxZoom = maxZoom;
    this.tilingScheme = tilingScheme;

    const scheme = tilingScheme.rectangle;
    // Some writers leave the bounds zeroed; that means "unspecified", not Null Island.
    const unspecified = minLon === 0 && minLat === 0 && maxLon === 0 && maxLat === 0;
    if (unspecified) {
      this.rectangle = Rectangle.clone(scheme);
      return;
    }
    const west = CesiumMath.clamp(CesiumMath.toRadians(minLon), scheme.west, scheme.east);
    const south = CesiumMath.clamp(CesiumMath.toRadians(minLat), scheme.south, scheme.north);
    const east = CesiumMath.clamp(CesiumMath.toRadians(maxLon), scheme.west, scheme.east);
    const north = CesiumMath.clamp(CesiumMath.toRadians(maxLat), scheme.south, scheme.north);
    if (south >= north) {
      throw new Error(
        `Invalid PMTiles header: bounds [${minLon}, ${minLat}, ${maxLon}, ${maxLat}] do not overlap Web Mercator`,
      );
    }
    if (west === east || (west === scheme.east && east === scheme.west)) {
      throw new Error(
        `Invalid PMTiles header: bounds [${minLon}, ${minLat}, ${maxLon}, ${maxLat}] have zero longitude width`,
      );
    }
    this.rectangle = new Rectangle(west, south, east, north);
  }

  /** Tile ranges intersecting the bounds: two when they cross the antimeridian. */
  rangesAtLevel(level: number): TileRange[] {
    const { west, south, east, north } = this.rectangle;
    const scheme = this.tilingScheme.rectangle;
    const [southIn, northIn] = insetSpan(south, north);
    const spans: [number, number][] =
      west <= east
        ? [[west, east]]
        : [
            ...(west < scheme.east ? [[west, scheme.east] as [number, number]] : []),
            ...(scheme.west < east ? [[scheme.west, east] as [number, number]] : []),
          ];
    return spans.map(([from, to]) => {
      const [westIn, eastIn] = insetSpan(from, to);
      const northWest = this.tilingScheme.positionToTileXY(
        new Cartographic(westIn, northIn),
        level,
      );
      const southEast = this.tilingScheme.positionToTileXY(
        new Cartographic(eastIn, southIn),
        level,
      );
      if (!northWest || !southEast) {
        throw new Error(`Tile coordinates out of range at level ${level}`);
      }
      return { startX: northWest.x, endX: southEast.x, startY: northWest.y, endY: southEast.y };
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
