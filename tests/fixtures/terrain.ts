import {
  type ArchiveOptions,
  buildArchive,
  encodePng,
  mapboxPixel,
  type TileEntry,
  terrariumPixel,
} from "./archive.js";

/** Synthetic world elevation at normalised Web Mercator coordinates: -100 m to 8848 m. */
export function worldElevation(u: number, v: number): number {
  const wave = 0.5 + 0.25 * (Math.sin(u * 40) + Math.cos(v * 31 + u * 7));
  return -100 + wave * 8948;
}

export type ElevationField = (u: number, v: number) => number;

export function terrainTile(
  z: number,
  x: number,
  y: number,
  field: ElevationField = worldElevation,
  size = 256,
  encoding: "terrarium" | "mapbox" = "terrarium",
): TileEntry {
  const pack = encoding === "mapbox" ? mapboxPixel : terrariumPixel;
  const scale = size * 2 ** z;
  return {
    z,
    x,
    y,
    data: encodePng(size, size, (column, row) =>
      pack(field((x * size + column + 0.5) / scale, (y * size + row + 0.5) / scale)),
    ),
  };
}

/** Every tile from zoom 0 to `maxZoom`. */
export function pyramid(
  maxZoom: number,
  field: ElevationField = worldElevation,
  size = 64,
  encoding: "terrarium" | "mapbox" = "terrarium",
): TileEntry[] {
  const tiles: TileEntry[] = [];
  for (let z = 0; z <= maxZoom; z++) {
    for (let x = 0; x < 2 ** z; x++) {
      for (let y = 0; y < 2 ** z; y++) {
        tiles.push(terrainTile(z, x, y, field, size, encoding));
      }
    }
  }
  return tiles;
}

export function pyramidArchive(maxZoom: number, options: ArchiveOptions = {}) {
  return buildArchive(pyramid(maxZoom), options);
}
