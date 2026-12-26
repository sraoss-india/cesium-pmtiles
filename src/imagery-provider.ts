import {
  Event as CesiumEvent,
  type Proxy as CesiumProxy,
  type Credit,
  type ImageryLayerFeatureInfo,
  type ImageryProvider,
  type ImageryTypes,
  Rectangle,
  type Request,
  type TileDiscardPolicy,
  WebMercatorTilingScheme,
} from "cesium";
import { type Header, type PMTiles, TileType } from "pmtiles";
import {
  type ArchiveRequestOptions,
  archiveFromUrl,
  type OpenedArchive,
  openArchive,
} from "./archive.js";
import { toFlippedBitmap } from "./decode.js";
import { destroyedError } from "./errors.js";
import { RequestGate } from "./request-gate.js";
import { type AncestorOffset, type TileCoordinates, TileStore } from "./tile-store.js";
import { resolveVectorLayers, type VectorLayerVisibility } from "./vector/layers.js";
import { REQUIRED_LAYERS } from "./vector/schema.js";
import { resolveVectorTheme, type VectorTheme, type VectorThemeName } from "./vector/theme.js";
import {
  createVectorDataStore,
  type VectorDataStore,
  type VectorTileRender,
  VectorTileSource,
} from "./vector-source.js";
import { WorkerPool, type WorkerPoolOptions } from "./worker-pool.js";

/** What a {@link TileRenderer} is told about the tile it draws. */
export interface TileRenderContext extends TileCoordinates {
  /** Format of `bytes`, from the archive's header. */
  tileType: TileType;
  /** Expected width of the image, which is the `tileSize` option. */
  tileWidth: number;
  /** Expected height of the image, which is the `tileSize` option. */
  tileHeight: number;
  /** Aborted when nobody needs the tile any more. */
  signal: AbortSignal;
}

/**
 * Turns the decompressed bytes of a tile, such as an MVT, into an upright
 * image. The result is copied, so a canvas may be reused for the next tile.
 */
export type TileRenderer = (
  bytes: ArrayBuffer,
  context: TileRenderContext,
) => ImageryTypes | Promise<ImageryTypes>;

/** Options of {@link PMTilesImageryProvider.fromUrl} and `fromPMTiles`. */
export interface PMTilesImageryProviderOptions extends WorkerPoolOptions {
  /** Draws tiles itself, instead of the built-in vector style or image decoding. */
  tileRenderer?: TileRenderer;
  /** Nominal tile size in pixels, which Cesium uses to choose a level. Defaults to 256. */
  tileSize?: number;
  /** Built-in style for vector archives. Defaults to `"light"`. */
  vectorTheme?: VectorThemeName;
  /** Colours and font that replace those of `vectorTheme`. */
  vectorThemeOverrides?: Partial<VectorTheme>;
  /** Parts of the built-in vector style to leave out, such as `{ buildings: false }`. */
  vectorLayers?: Partial<VectorLayerVisibility>;
  /**
   * Image pixels per nominal pixel of the built-in vector style. Defaults to 2,
   * which makes 512x512 images of 256 pixel tiles.
   */
  pixelRatio?: number;
  /** Language code of labels in the built-in style, e.g. `"en"`. Defaults to local names. */
  language?: string;
  /**
   * Levels beyond the archive's last one at which the built-in vector style
   * redraws the data sharply. Requires `fallbackToParent`. Defaults to 4.
   */
  maxOverzoom?: number;
  /** Enlarge the closest ancestor for tiles missing from the archive. Defaults to `true`. */
  fallbackToParent?: boolean;
  /**
   * Images kept in memory: 256 KB each at 256x256 pixels, 1 MB at 512x512.
   * Defaults to 256, or 64 with the built-in vector style.
   */
  maxCacheEntries?: number;
  /**
   * Bytes of undrawn vector data kept in memory for the built-in vector style,
   * which `withVectorTheme`, `withVectorLayers` and overzoom reuse. Defaults to 64 MB.
   */
  maxVectorDataBytes?: number;
  /** Images Cesium may load at once before it is asked to wait. Defaults to 32. */
  maxConcurrentRequests?: number;
  /** Defaults to the archive's `attribution` metadata. */
  credit?: Credit | string;
}

/** Browsers limit canvas sizes, and Cesium the size of textures. */
const MAX_IMAGE_SIZE = 4096;

/** What providers for the same archive have in common. The last one destroyed frees it. */
interface SharedResources {
  pool: WorkerPool;
  /** Set if the built-in vector style is used. */
  vectorData: VectorDataStore | undefined;
  users: number;
}

interface ImageSource {
  load(tile: TileCoordinates, signal?: AbortSignal): Promise<ImageryTypes | undefined>;
  destroy(): void;
}

/** Serves raster and vector PMTiles archives as CesiumJS imagery. */
export class PMTilesImageryProvider implements ImageryProvider {
  /** Web Mercator, as in all PMTiles archives. */
  readonly tilingScheme = new WebMercatorTilingScheme();
  /** Raised by Cesium when a tile fails. Without a listener it logs the failure. */
  readonly errorEvent: CesiumEvent = new CesiumEvent();
  /** Bounds of the archive, outside of which Cesium requests nothing. */
  readonly rectangle: Rectangle;
  /** Nominal width of a tile in pixels. Images may be larger, see `pixelRatio`. */
  readonly tileWidth: number;
  /** Nominal height of a tile in pixels. */
  readonly tileHeight: number;
  /** First zoom level of the archive. */
  readonly minimumLevel: number;
  /**
   * Last level with images: that of the archive plus, in the built-in vector
   * style, `maxOverzoom`.
   */
  readonly maximumLevel: number;
  /** `false` only for JPEG archives, whose images are always opaque. */
  readonly hasAlphaChannel: boolean;
  /** Always `true`: instances are only created once the header has been read. */
  readonly ready = true;
  /** The header of the archive, with its zoom range, bounds and tile type. */
  readonly header: Header;

  readonly #archive: OpenedArchive;
  readonly #tileRenderer: TileRenderer | undefined;
  readonly #options: PMTilesImageryProviderOptions;
  readonly #shared: SharedResources;
  readonly #tiles: ImageSource;
  readonly #gate: RequestGate;
  #destroyed = false;

  /** Opens a remote archive. The server must support HTTP Range requests. */
  static fromUrl(
    url: string | URL,
    options?: PMTilesImageryProviderOptions & ArchiveRequestOptions,
  ): Promise<PMTilesImageryProvider> {
    return PMTilesImageryProvider.fromPMTiles(archiveFromUrl(url, options), options);
  }

  /** Uses an existing `PMTiles` instance, e.g. one with a source of your own. */
  static async fromPMTiles(
    archive: PMTiles,
    options: PMTilesImageryProviderOptions = {},
  ): Promise<PMTilesImageryProvider> {
    const opened = await openArchive(archive, options.credit);
    return new PMTilesImageryProvider(opened, options);
  }

  private constructor(
    archive: OpenedArchive,
    options: PMTilesImageryProviderOptions,
    shared?: SharedResources,
  ) {
    const { header, coverage } = archive;
    if (header.tileType === TileType.Mlt && !options.tileRenderer) {
      throw new Error(
        "This archive contains MapLibre tiles (MLT), which the built-in style cannot read; provide the tileRenderer option",
      );
    }
    const usesVectorStyle = header.tileType === TileType.Mvt && !options.tileRenderer;
    const tileSize = options.tileSize ?? 256;
    if (!Number.isInteger(tileSize) || tileSize < 1) {
      throw new RangeError("tileSize must be a positive integer");
    }

    this.#archive = archive;
    this.#options = options;
    this.header = header;
    this.tileWidth = tileSize;
    this.tileHeight = tileSize;
    this.minimumLevel = coverage.minZoom;
    this.hasAlphaChannel = header.tileType !== TileType.Jpeg || options.tileRenderer !== undefined;
    const { west, south, east, north } = coverage.bounds;
    this.rectangle = Rectangle.fromDegrees(west, south, east, north);

    this.#tileRenderer = options.tileRenderer;
    const fallbackToParent = options.fallbackToParent ?? true;
    this.#gate = new RequestGate(options.maxConcurrentRequests ?? 32);
    const sourceOptions = { archive: archive.archive, coverage, fallbackToParent };
    let vectorData: VectorDataStore | undefined;
    if (usesVectorStyle) {
      const maxOverzoom = options.maxOverzoom ?? 4;
      if (!Number.isInteger(maxOverzoom) || maxOverzoom < 0) {
        throw new RangeError("maxOverzoom must be a non-negative integer");
      }
      this.maximumLevel = coverage.maxZoom + (fallbackToParent ? maxOverzoom : 0);
      const maxBytes = options.maxVectorDataBytes ?? 64 * 2 ** 20;
      if (!Number.isInteger(maxBytes) || maxBytes < 0) {
        throw new RangeError("maxVectorDataBytes must be a non-negative integer");
      }
      const render = this.#createVectorRenderer(tileSize, options);
      vectorData = shared?.vectorData ?? createVectorDataStore({ ...sourceOptions, maxBytes });
      this.#tiles = new VectorTileSource(vectorData, options.maxCacheEntries ?? 64, render);
      if (!shared) {
        warnUnlessProtomaps(archive.vectorLayers);
      }
    } else {
      this.maximumLevel = coverage.maxZoom;
      this.#tiles = new TileStore({
        ...sourceOptions,
        cacheCapacity: options.maxCacheEntries ?? 256,
        decode: (bytes, tile, signal) => this.#decode(bytes, tile, signal),
        overzoom: cropAncestor,
      });
    }
    this.#shared = shared ?? { pool: new WorkerPool(options), vectorData, users: 0 };
    this.#shared.users++;
  }

  /**
   * Creates a provider for the same archive in another built-in theme. It
   * shares the workers and the vector data in memory. Tiles whose data is still
   * there are drawn again without network requests; data dropped to stay within
   * `maxVectorDataBytes` is fetched again.
   *
   * Cesium has no way to refresh a layer; add one with the new provider and
   * remove the old one. Both providers have to be destroyed, in any order.
   * `overrides` replace the current `vectorThemeOverrides` altogether, so pass
   * again those to keep, such as `fontFamily`. All other options are kept,
   * including the visible layers unless `layers` replaces them.
   */
  withVectorTheme(
    vectorTheme: VectorThemeName,
    overrides: Partial<VectorTheme> = {},
    layers: Partial<VectorLayerVisibility> = this.#options.vectorLayers ?? {},
  ): PMTilesImageryProvider {
    return this.#restyle({
      vectorTheme,
      vectorThemeOverrides: overrides,
      vectorLayers: layers,
    });
  }

  /**
   * Creates a provider for the same archive with other visible layers, in the
   * same way as `withVectorTheme`. `layers` replace the current `vectorLayers`
   * altogether: those not mentioned are visible.
   */
  withVectorLayers(layers: Partial<VectorLayerVisibility>): PMTilesImageryProvider {
    return this.#restyle({ vectorLayers: layers });
  }

  // Cesium accepts `undefined` for the next three but its typings do not say so.
  /** Attribution of the archive, or the `credit` option. May be `undefined`. */
  get credit(): Credit {
    return this.#archive.credit as Credit;
  }

  /** Always `undefined`. Use a source of your own to go through a proxy. */
  get proxy(): CesiumProxy {
    return undefined as unknown as CesiumProxy;
  }

  /** Always `undefined`: no tiles are discarded. */
  get tileDiscardPolicy(): TileDiscardPolicy {
    return undefined as unknown as TileDiscardPolicy;
  }

  /** Always empty: `credit` applies to all tiles. */
  getTileCredits(_x: number, _y: number, _level: number): Credit[] {
    return [];
  }

  /**
   * Loads the image of a tile. The promise resolves to `undefined` when the
   * archive has nothing to show there or `level` exceeds `maximumLevel`;
   * `undefined` instead of a promise means "too busy, ask again" and only
   * happens for requests made by Cesium itself.
   *
   * Images are `ImageBitmap`s stored bottom row first, as Cesium expects.
   */
  requestImage(
    x: number,
    y: number,
    level: number,
    request?: Request,
    signal?: AbortSignal,
  ): Promise<ImageryTypes> | undefined {
    if (this.#destroyed) {
      return Promise.reject(destroyedError("imagery provider"));
    }
    return this.#gate.run(request, signal, async (aborted) => {
      const image =
        level <= this.maximumLevel ? await this.#tiles.load({ x, y, level }, aborted) : undefined;
      aborted.throwIfAborted();
      return image as ImageryTypes;
    });
  }

  /** Always `undefined`: picking features is not supported. */
  pickFeatures(
    _x: number,
    _y: number,
    _level: number,
    _longitude: number,
    _latitude: number,
  ): Promise<ImageryLayerFeatureInfo[]> | undefined {
    return undefined;
  }

  isDestroyed(): boolean {
    return this.#destroyed;
  }

  /** Aborts pending requests and frees cached images and, unless still shared, workers and data. */
  destroy(): void {
    if (this.#destroyed) {
      return;
    }
    this.#destroyed = true;
    this.#gate.abortAll(destroyedError("imagery provider"));
    this.#tiles.destroy();
    if (--this.#shared.users === 0) {
      this.#shared.vectorData?.destroy();
      this.#shared.pool.destroy();
    }
  }

  #restyle(changes: PMTilesImageryProviderOptions): PMTilesImageryProvider {
    if (this.#destroyed) {
      throw destroyedError("imagery provider");
    }
    if (!this.#shared.vectorData) {
      throw new Error("Only archives drawn with the built-in vector style can be restyled");
    }
    const options = { ...this.#options, ...changes };
    return new PMTilesImageryProvider(this.#archive, options, this.#shared);
  }

  #createVectorRenderer(
    tileSize: number,
    options: PMTilesImageryProviderOptions,
  ): VectorTileRender {
    const pixelRatio = options.pixelRatio ?? 2;
    const imageSize = Math.round(tileSize * pixelRatio);
    if (!(pixelRatio > 0) || imageSize < 1 || imageSize > MAX_IMAGE_SIZE) {
      throw new RangeError(
        `pixelRatio must be positive and tileSize * pixelRatio at most ${MAX_IMAGE_SIZE}`,
      );
    }
    const theme = resolveVectorTheme(options.vectorTheme, options.vectorThemeOverrides);
    const vectorLayers = resolveVectorLayers(options.vectorLayers);
    const { language } = options;
    return (bytes, { level }, offset, signal) =>
      this.#shared.pool.run(
        "vector",
        bytes,
        { theme, level, tileSize, pixelRatio, language, offset, vectorLayers },
        signal,
      );
  }

  async #decode(
    bytes: ArrayBuffer,
    tile: TileCoordinates,
    signal: AbortSignal,
  ): Promise<ImageryTypes> {
    if (!this.#tileRenderer) {
      return this.#shared.pool.run("bitmap", bytes, undefined, signal);
    }
    const image = await this.#tileRenderer(bytes, {
      ...tile,
      tileType: this.header.tileType,
      tileWidth: this.tileWidth,
      tileHeight: this.tileHeight,
      signal,
    });
    signal.throwIfAborted();
    if (!(image.width > 0 && image.height > 0)) {
      throw new Error(`tileRenderer returned an empty image: ${image.width}x${image.height}`);
    }
    return toFlippedBitmap(image);
  }
}

/** Other schemas would draw as an empty map, with nothing to explain why. */
function warnUnlessProtomaps(vectorLayers: string[] | undefined): void {
  if (vectorLayers && !REQUIRED_LAYERS.some((layer) => vectorLayers.includes(layer))) {
    console.warn(
      "[cesium-pmtiles] The built-in vector style expects the Protomaps basemap schema, but this " +
        `archive has the layers ${vectorLayers.join(", ") || "(none)"}. ` +
        "Provide the tileRenderer option to draw it.",
    );
  }
}

/** Enlarges the part of a (vertically flipped) ancestor image covered by a descendant. */
function cropAncestor(ancestor: ImageryTypes, offset: AncestorOffset): Promise<ImageryTypes> {
  const { width, height } = ancestor;
  const scale = 2 ** offset.levels;
  const cropWidth = Math.max(1, Math.floor(width / scale));
  const cropHeight = Math.max(1, Math.floor(height / scale));
  const left = Math.floor((offset.x * width) / scale);
  const top = Math.floor(((scale - 1 - offset.y) * height) / scale);
  return createImageBitmap(ancestor, left, top, cropWidth, cropHeight, {
    premultiplyAlpha: "none",
    resizeWidth: width,
    resizeHeight: height,
    resizeQuality: "medium",
  });
}
