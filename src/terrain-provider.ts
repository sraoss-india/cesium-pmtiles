import {
  Event as CesiumEvent,
  type Credit,
  HeightmapTerrainData,
  type Request,
  type TerrainData,
  TerrainProvider,
  TileAvailability,
  type WebMercatorTilingScheme,
} from "cesium";
import { type Header, type PMTiles, TileType } from "pmtiles";
import {
  type ArchiveRequestOptions,
  archiveFromUrl,
  type OpenedArchive,
  openArchive,
} from "./archive.js";
import {
  assertFiniteHeight,
  decodeElevationsChecked,
  type ElevationEncoding,
  type ElevationGuards,
  resolveElevationDecoder,
  resolveElevationGuards,
} from "./encoding.js";
import { destroyedError } from "./errors.js";
import {
  CENTER_INDEX,
  type FallbackHeight,
  fillVoids,
  type Neighborhood,
  neighborhoodOf,
  overzoomHeights,
  sampleHeightGrid,
} from "./height-grid.js";
import { RequestGate } from "./request-gate.js";
import { createSmoothMesh } from "./smooth-mesh.js";
import { type TileCoordinates, TileStore } from "./tile-store.js";
import { WorkerPool, type WorkerPoolOptions } from "./worker-pool.js";
import type { HeightRaster, RgbaImage } from "./worker-protocol.js";

/** Options of {@link PMTilesTerrainProvider.fromUrl} and `fromPMTiles`. */
export interface PMTilesTerrainProviderOptions extends Partial<ElevationGuards>, WorkerPoolOptions {
  /**
   * How the archive packs elevations into pixels. PMTiles headers do not record
   * it, and a mismatch gives a flat globe. Defaults to `"terrarium"`.
   */
  encoding?: ElevationEncoding;
  /**
   * Height in metres where there is no data: for no-data pixels, the placeholder root
   * tile and, if there is one, everything around the archive. A function receives longitude and latitude in degrees and runs on the
   * calling thread. For archives of ellipsoidal heights, return the height of the
   * geoid, so that the sea has no cliffs. Defaults to `noDataHeight`.
   */
  fallbackHeight?: FallbackHeight;
  /** Vertices along each side of a terrain tile. Defaults to 65. */
  gridSize?: number;
  /**
   * Read neighbouring tiles so that shared edges match exactly. A tile then
   * waits for up to nine fetches instead of one, which is slow over connections
   * with a long round trip. When `false`, skirts hide the small steps between
   * tiles. Defaults to `false`.
   */
  stitchEdges?: boolean;
  /**
   * Add a normal to every vertex, so that lighting and materials shade slopes
   * smoothly. With `stitchEdges`, normals match across tiles too. Defaults to `false`.
   */
  requestVertexNormals?: boolean;
  /**
   * Derive tiles missing from the archive, and tiles beyond its maximum zoom,
   * from their closest ancestor. Defaults to `true`.
   */
  fallbackToParent?: boolean;
  /**
   * Cesium cannot draw anything unless the level 0 tile loads. When the archive
   * lacks it, serve one at `fallbackHeight` to the globe. Defaults to `true`.
   */
  placeholderRoot?: boolean;
  /** Decoded tiles kept in memory: 256 KB each at 256x256 pixels. Defaults to 256. */
  maxCacheEntries?: number;
  /** Terrain tiles Cesium may load at once before it is asked to wait. Defaults to 32. */
  maxConcurrentRequests?: number;
  /** Defaults to the archive's `attribution` metadata. */
  credit?: Credit | string;
  /**
   * Replaces image decoding, on the calling thread. Must return unpremultiplied
   * pixels without colour management applied.
   */
  decodeImage?: (bytes: ArrayBuffer, signal: AbortSignal) => Promise<RgbaImage>;
}

/** Serves Terrain-RGB style raster PMTiles archives as CesiumJS terrain. */
export class PMTilesTerrainProvider implements TerrainProvider {
  /** Web Mercator, as in all PMTiles archives. */
  readonly tilingScheme: WebMercatorTilingScheme;
  /** Raised by Cesium when a tile fails. Without a listener it logs the failure. */
  readonly errorEvent: CesiumEvent<TerrainProvider.ErrorEvent> = new CesiumEvent();
  /** Elevation archives do not tell water from land. */
  readonly hasWaterMask = false;
  /** The `requestVertexNormals` option. Without normals, `Globe.enableLighting` ignores slopes. */
  readonly hasVertexNormals: boolean;
  /** Always `true`: instances are only created once the header has been read. */
  readonly ready = true;
  /** Tiles in the archive's zoom range and bounds, as `sampleTerrainMostDetailed` needs it. */
  readonly availability: TileAvailability;
  /** The header of the archive, with its zoom range, bounds and tile type. */
  readonly header: Header;
  /** Vertices along each side of a tile. */
  readonly gridSize: number;

  readonly #archive: OpenedArchive;
  readonly #stitchEdges: boolean;
  readonly #fallbackToParent: boolean;
  readonly #placeholderRoot: boolean;
  readonly #fallbackHeight: FallbackHeight;
  readonly #levelZeroError: number;
  readonly #pool: WorkerPool;
  readonly #tiles: TileStore<HeightRaster>;
  readonly #gate: RequestGate;
  #destroyed = false;
  #warnedAboutEncoding = false;

  /** Opens a remote archive. The server must support HTTP Range requests. */
  static fromUrl(
    url: string | URL,
    options?: PMTilesTerrainProviderOptions & ArchiveRequestOptions,
  ): Promise<PMTilesTerrainProvider> {
    return PMTilesTerrainProvider.fromPMTiles(archiveFromUrl(url, options), options);
  }

  /** Uses an existing `PMTiles` instance, e.g. one with a source of your own. */
  static async fromPMTiles(
    archive: PMTiles,
    options: PMTilesTerrainProviderOptions = {},
  ): Promise<PMTilesTerrainProvider> {
    const opened = await openArchive(archive, options.credit);
    return new PMTilesTerrainProvider(opened, options);
  }

  private constructor(archive: OpenedArchive, options: PMTilesTerrainProviderOptions) {
    const { header, coverage } = archive;
    if (
      header.tileType === TileType.Mvt ||
      header.tileType === TileType.Mlt ||
      header.tileType === TileType.Jpeg
    ) {
      throw new Error(
        "Terrain requires losslessly encoded raster tiles (PNG or lossless WebP); this archive contains vector or JPEG tiles",
      );
    }
    const gridSize = options.gridSize ?? 65;
    if (!Number.isInteger(gridSize) || gridSize < 2) {
      throw new RangeError("gridSize must be an integer of at least 2");
    }
    const encoding = options.encoding ?? "terrarium";
    resolveElevationDecoder(encoding);
    const guards = resolveElevationGuards(options);
    const fallbackHeight = options.fallbackHeight ?? guards.noDataHeight;
    if (typeof fallbackHeight === "function") {
      guards.noDataHeight = Number.NaN;
    } else {
      assertFiniteHeight("fallbackHeight", fallbackHeight);
      guards.noDataHeight = fallbackHeight;
    }

    this.#archive = archive;
    this.tilingScheme = coverage.tilingScheme;
    this.header = header;
    this.gridSize = gridSize;
    this.hasVertexNormals = options.requestVertexNormals ?? false;
    this.#stitchEdges = options.stitchEdges ?? false;
    this.#fallbackToParent = options.fallbackToParent ?? true;
    this.#placeholderRoot = options.placeholderRoot ?? true;
    this.#fallbackHeight = fallbackHeight;
    this.#levelZeroError = TerrainProvider.getEstimatedLevelZeroGeometricErrorForAHeightmap(
      this.tilingScheme.ellipsoid,
      gridSize,
      this.tilingScheme.getNumberOfXTilesAtLevel(0),
    );

    this.availability = new TileAvailability(this.tilingScheme, coverage.maxZoom + 1);
    // Cesium's availability quadtree does not work without its root node.
    this.availability.addAvailableTileRange(0, 0, 0, 0, 0);
    for (let level = Math.max(1, coverage.minZoom); level <= coverage.maxZoom; level++) {
      for (const range of coverage.rangesAtLevel(level)) {
        this.availability.addAvailableTileRange(
          level,
          range.startX,
          range.startY,
          range.endX,
          range.endY,
        );
      }
    }

    this.#gate = new RequestGate(options.maxConcurrentRequests ?? 32);
    this.#tiles = new TileStore({
      archive: archive.archive,
      coverage,
      cacheCapacity: options.maxCacheEntries ?? 256,
      fallbackToParent: this.#fallbackToParent,
      decode: async (bytes, tile, signal) => {
        const raster = await this.#decode(bytes, encoding, options.decodeImage, guards, signal);
        if (raster.allOutOfRange) {
          this.#warnAboutEncoding(tile);
        }
        if (typeof fallbackHeight === "function") {
          fillVoids(raster, tile, fallbackHeight, this.tilingScheme);
        }
        return raster;
      },
      overzoom: overzoomHeights,
    });
    this.#pool = new WorkerPool(options);
  }

  // Cesium accepts a missing credit but its typings do not say so.
  /** Attribution of the archive, or the `credit` option. May be `undefined`. */
  get credit(): Credit {
    return this.#archive.credit as Credit;
  }

  /** Error in metres that Cesium assumes for a level when it chooses which one to draw. */
  getLevelMaximumGeometricError(level: number): number {
    return this.#levelZeroError / 2 ** level;
  }

  /** Depth in metres of the skirts around tiles of a level. */
  getLevelSkirtHeight(level: number): number {
    return Math.min(this.getLevelMaximumGeometricError(level) * 4, 1000);
  }

  /**
   * Whether the archive's zoom range and bounds include a tile. The one
   * exception is a placeholder root tile, reported as `undefined` ("unknown"):
   * `false` would stop Cesium from drawing the globe at all.
   */
  getTileDataAvailable(x: number, y: number, level: number): boolean | undefined {
    if (this.#archive.coverage.contains(x, y, level)) {
      return true;
    }
    return level === 0 && x === 0 && y === 0 && this.#placeholderRoot ? undefined : false;
  }

  /** Always `undefined`: availability is known from the header. */
  loadTileDataAvailability(_x: number, _y: number, _level: number): undefined {
    return undefined;
  }

  /**
   * Loads the geometry of a tile.
   *
   * - Outside the archive's coverage the promise resolves to `undefined`.
   * - A tile that should exist but does not rejects, unless `fallbackToParent`
   *   supplies it; Cesium then upsamples the parent.
   * - `undefined` instead of a promise means "too busy, ask again", which only
   *   happens for throttled requests made by Cesium itself.
   */
  requestTileGeometry(
    x: number,
    y: number,
    level: number,
    request?: Request,
    signal?: AbortSignal,
  ): Promise<TerrainData> | undefined {
    if (this.#destroyed) {
      return Promise.reject(destroyedError("terrain provider"));
    }
    const { coverage } = this.#archive;
    const beyondMaxZoom = level > coverage.maxZoom;
    const covered = coverage.intersects(x, y, level) && level >= coverage.minZoom;
    const needsRoot = level === 0 && request !== undefined && this.#placeholderRoot;
    if (!covered || (beyondMaxZoom && !this.#fallbackToParent)) {
      // Only the globe passes a request. Sampling must not see made-up heights.
      return Promise.resolve().then(() => {
        if (this.#destroyed) {
          throw destroyedError("terrain provider");
        }
        return (needsRoot
          ? this.#placeholderTile({ x, y, level })
          : undefined) as unknown as TerrainData;
      });
    }
    return this.#gate.run(request, signal, async (aborted) => {
      const neighborhood = await this.#loadNeighborhood({ x, y, level }, aborted);
      if (neighborhood[CENTER_INDEX]) {
        return this.#terrainData(neighborhood, { x, y, level });
      }
      if (needsRoot) {
        return this.#placeholderTile({ x, y, level });
      }
      throw new Error(`Terrain tile ${level}/${x}/${y} is not in the archive`);
    }) as Promise<TerrainData> | undefined;
  }

  isDestroyed(): boolean {
    return this.#destroyed;
  }

  /** Stops the workers, aborts pending requests and frees cached tiles. */
  destroy(): void {
    if (this.#destroyed) {
      return;
    }
    this.#destroyed = true;
    this.#gate.abortAll(destroyedError("terrain provider"));
    this.#tiles.destroy();
    this.#pool.destroy();
  }

  /** Loads a tile and, with `stitchEdges`, those around it. */
  async #loadNeighborhood(tile: TileCoordinates, signal: AbortSignal): Promise<Neighborhood> {
    const { x, y, level } = tile;
    const count = 2 ** level;
    const loads: Promise<HeightRaster | undefined>[] = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) {
          loads.push(this.#tiles.load(tile, signal));
        } else if (this.#stitchEdges && y + dy >= 0 && y + dy < count) {
          const neighbor = { x: (x + dx + count) % count, y: y + dy, level };
          // Without a neighbour that fails to load, the edge is merely not stitched.
          loads.push(this.#tiles.load(neighbor, signal).catch(() => undefined));
        } else {
          loads.push(Promise.resolve(undefined));
        }
      }
    }
    const neighborhood = await Promise.all(loads);
    signal.throwIfAborted();
    return neighborhood;
  }

  async #decode(
    bytes: ArrayBuffer,
    encoding: ElevationEncoding,
    decodeImage: PMTilesTerrainProviderOptions["decodeImage"],
    guards: ElevationGuards,
    signal: AbortSignal,
  ): Promise<HeightRaster> {
    if (!decodeImage && typeof encoding === "string") {
      return this.#pool.run("heights", bytes, { encoding, guards }, signal);
    }
    const image = decodeImage
      ? await decodeImage(bytes, signal)
      : await this.#pool.run("rgba", bytes, undefined, signal);
    const { data, width, height } = image;
    const validSize =
      Number.isInteger(width) && width > 0 && Number.isInteger(height) && height > 0;
    if (!validSize || data.byteLength !== width * height * 4) {
      throw new Error(
        `Decoded image is invalid: ${width}x${height} pixels with ${data.byteLength} bytes of RGBA data`,
      );
    }
    return { ...decodeElevationsChecked(data, encoding, guards), width, height };
  }

  #warnAboutEncoding({ x, y, level }: TileCoordinates): void {
    if (this.#warnedAboutEncoding) {
      return;
    }
    this.#warnedAboutEncoding = true;
    console.warn(
      `[cesium-pmtiles] Tile ${level}/${x}/${y} has no elevations in range; wrong encoding option?`,
    );
  }

  #terrainData(
    neighborhood: Neighborhood,
    tile: TileCoordinates,
    createdByUpsampling = false,
  ): TerrainData {
    const { x, y, level } = tile;
    const { coverage } = this.#archive;
    const child = (dx: number, dy: number) =>
      coverage.contains(x * 2 + dx, y * 2 + dy, level + 1) ? 1 : 0;
    // South-west, south-east, north-west, north-east.
    const childTileMask =
      child(0, 1) | (child(1, 1) << 1) | (child(0, 0) << 2) | (child(1, 0) << 3);
    const options = { childTileMask, createdByUpsampling };
    const { gridSize } = this;
    if (this.hasVertexNormals) {
      const skirtHeight = this.getLevelSkirtHeight(level);
      return createSmoothMesh(
        neighborhood,
        gridSize,
        this.tilingScheme,
        tile,
        skirtHeight,
        options,
      );
    }
    const buffer = sampleHeightGrid(neighborhood, gridSize);
    return new HeightmapTerrainData({ buffer, width: gridSize, height: gridSize, ...options });
  }

  /** The root tile, or a descendant that Cesium derives from it outside the coverage. */
  #placeholderTile(tile: TileCoordinates): TerrainData {
    const size = this.gridSize - 1;
    const raster = {
      heights: new Float32Array(size * size).fill(Number.NaN),
      width: size,
      height: size,
    };
    fillVoids(raster, tile, this.#fallbackHeight, this.tilingScheme);
    const data = this.#terrainData(neighborhoodOf(raster), tile, tile.level > 0);
    // Cesium would interpolate between vertices that are hundreds of kilometres apart.
    data.upsample = async (_scheme, _x, _y, _level, x, y, level) =>
      this.#placeholderTile({ x, y, level });
    return data;
  }
}
