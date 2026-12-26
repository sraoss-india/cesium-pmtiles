import type { ImageryTypes } from "cesium";
import type { PMTiles } from "pmtiles";
import type { ArchiveCoverage } from "./coverage.js";
import { SharedLoader } from "./shared-loader.js";
import { type AncestorOffset, type TileCoordinates, TileStore } from "./tile-store.js";

/** Undecoded vector data for a tile, possibly of an ancestor that contains it. */
interface VectorData {
  bytes: ArrayBuffer;
  offset: AncestorOffset;
}

export type VectorDataStore = TileStore<VectorData>;

/**
 * Keeps the data tiles are drawn from. It does not depend on the theme or the
 * visible layers, so providers that differ only in those can share a store.
 */
export function createVectorDataStore(options: {
  archive: PMTiles;
  coverage: ArchiveCoverage;
  fallbackToParent: boolean;
  maxBytes: number;
}): VectorDataStore {
  const { maxBytes, ...rest } = options;
  return new TileStore<VectorData>({
    ...rest,
    cacheCapacity: maxBytes,
    weigh: ({ bytes }) => bytes.byteLength,
    // Refers to the ancestor's bytes, which would otherwise count again for every tile.
    cacheDerived: false,
    decode: async (bytes) => ({ bytes, offset: { levels: 0, x: 0, y: 0 } }),
    overzoom: ({ bytes }, offset) => ({ bytes, offset }),
  });
}

export type VectorTileRender = (
  bytes: ArrayBuffer,
  tile: TileCoordinates,
  offset: AncestorOffset,
  signal: AbortSignal,
) => Promise<ImageryTypes>;

/**
 * Loads images of vector tiles. Unlike a raster `TileStore` it derives missing
 * and overzoomed tiles by drawing the ancestor's data again, not its pixels.
 */
export class VectorTileSource {
  readonly #data: VectorDataStore;
  readonly #images: SharedLoader<ImageryTypes>;
  readonly #render: VectorTileRender;

  constructor(data: VectorDataStore, maxCacheEntries: number, render: VectorTileRender) {
    this.#data = data;
    this.#images = new SharedLoader(maxCacheEntries);
    this.#render = render;
  }

  load(tile: TileCoordinates, signal?: AbortSignal): Promise<ImageryTypes | undefined> {
    const key = `${tile.level}/${tile.x}/${tile.y}`;
    return this.#images.load(key, signal, async (shared) => {
      const data = await this.#data.load(tile, shared);
      return data && this.#render(data.bytes, tile, data.offset, shared);
    });
  }

  /** Drops the images. The data store belongs to whoever created it. */
  destroy(): void {
    this.#images.destroy();
  }
}
