import type { PMTiles } from "pmtiles";
import type { ArchiveCoverage } from "./coverage.js";
import { SharedLoader } from "./shared-loader.js";

/** Position of a tile, `y` counted from the north. */
export interface TileCoordinates {
  x: number;
  y: number;
  level: number;
}

/** Position of a tile inside an ancestor `levels` above it, `y` counted from the north. */
export interface AncestorOffset {
  levels: number;
  x: number;
  y: number;
}

export interface TileStoreOptions<T> {
  archive: PMTiles;
  coverage: ArchiveCoverage;
  /** Entries to keep, or the sum of their weights if `weigh` is given. */
  cacheCapacity: number;
  weigh?: (value: T) => number;
  /** Set to `false` if `overzoom` is trivial and its results need no caching. */
  cacheDerived?: boolean;
  /** Derive missing tiles, and tiles beyond the maximum zoom, from their closest ancestor. */
  fallbackToParent: boolean;
  decode(bytes: ArrayBuffer, tile: TileCoordinates, signal: AbortSignal): Promise<T>;
  overzoom(ancestor: T, offset: AncestorOffset): T | Promise<T>;
}

/** Loads decoded tiles from an archive with caching, deduplication and overzoom. */
export class TileStore<T> {
  readonly #options: TileStoreOptions<T>;
  readonly #loader: SharedLoader<T>;

  constructor(options: TileStoreOptions<T>) {
    this.#options = options;
    this.#loader = new SharedLoader(options.cacheCapacity, options.weigh);
  }

  /** Resolves to `undefined` when neither the tile nor a usable ancestor exists. */
  async load(tile: TileCoordinates, signal?: AbortSignal): Promise<T | undefined> {
    const { coverage, fallbackToParent, cacheDerived = true } = this.#options;
    const { x, y, level } = tile;
    if (level < coverage.minZoom || !coverage.intersects(x, y, level)) {
      return undefined;
    }
    const stored = level <= coverage.maxZoom ? await this.#loadStored(tile, signal) : undefined;
    if (stored !== undefined || !fallbackToParent) {
      return stored;
    }
    if (!cacheDerived) {
      return this.#deriveFromAncestor(tile, signal);
    }
    return this.#loader.load(`overzoom/${level}/${x}/${y}`, signal, (shared) =>
      this.#deriveFromAncestor(tile, shared),
    );
  }

  destroy(): void {
    this.#loader.destroy();
  }

  #loadStored(tile: TileCoordinates, signal?: AbortSignal): Promise<T | undefined> {
    const { archive, decode } = this.#options;
    const { x, y, level } = tile;
    return this.#loader.load(`${level}/${x}/${y}`, signal, async (shared) => {
      const response = await archive.getZxy(level, x, y, shared);
      shared.throwIfAborted();
      // Some writers store empty blobs for tiles without data.
      if (!response || response.data.byteLength === 0) {
        return undefined;
      }
      return decode(response.data, tile, shared);
    });
  }

  async #deriveFromAncestor(
    { x, y, level }: TileCoordinates,
    signal: AbortSignal | undefined,
  ): Promise<T | undefined> {
    const { coverage, overzoom } = this.#options;
    for (let z = Math.min(level - 1, coverage.maxZoom); z >= coverage.minZoom; z--) {
      const levels = level - z;
      const scale = 2 ** levels;
      const ancestorX = Math.floor(x / scale);
      const ancestorY = Math.floor(y / scale);
      const ancestor = await this.#loadStored({ x: ancestorX, y: ancestorY, level: z }, signal);
      if (ancestor !== undefined) {
        return overzoom(ancestor, {
          levels,
          x: x - ancestorX * scale,
          y: y - ancestorY * scale,
        });
      }
    }
    return undefined;
  }
}
