import { Math as CesiumMath, Rectangle, Request, WebMercatorTilingScheme } from "cesium";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PMTilesImageryProvider,
  type PMTilesImageryProviderOptions,
  type TileRenderer,
} from "../src/index.js";
import { type ArchiveOptions, buildArchive, encodePng } from "./fixtures/archive.js";
import { memoryArchive, serveBytes } from "./fixtures/sources.js";

/** Stands in for `ImageBitmap`, recording how it was created. */
interface FakeBitmap {
  source: unknown;
  args: unknown[];
  width: number;
  height: number;
}

const bitmapSpy = vi.fn(async (source: unknown, ...args: unknown[]): Promise<FakeBitmap> => {
  if (source instanceof Blob && source.type === "") throw new Error("undecodable image");
  return { source, args, width: 256, height: 256 };
});
const cleanups: (() => unknown)[] = [];

beforeEach(() => {
  vi.stubGlobal("createImageBitmap", bitmapSpy);
  bitmapSpy.mockClear();
});
afterEach(async () => {
  vi.unstubAllGlobals();
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

const png = encodePng(4, 4, (x, y) => [x * 60, y * 60, 0]);
const text = (value: string) => new TextEncoder().encode(value);

function quad(data: Uint8Array = png) {
  return [
    { z: 0, x: 0, y: 0, data },
    ...[0, 1].flatMap((x) => [0, 1].map((y) => ({ z: 1, x, y, data }))),
  ];
}

async function open(
  tiles = quad(),
  archiveOptions: ArchiveOptions = {},
  options: PMTilesImageryProviderOptions = {},
) {
  const { archive, source } = memoryArchive(buildArchive(tiles, archiveOptions));
  const provider = await PMTilesImageryProvider.fromPMTiles(archive, options);
  cleanups.push(() => provider.destroy());
  return { provider, source };
}

describe("PMTilesImageryProvider", () => {
  it("derives the ImageryProvider contract from the header", async () => {
    const { provider } = await open(quad(), {
      bounds: [-10, -89, 20, 40],
      metadata: { attribution: "© Example contributors" },
    });
    expect(provider).toMatchObject({
      minimumLevel: 0,
      maximumLevel: 1,
      tileWidth: 256,
      tileHeight: 256,
      hasAlphaChannel: true,
      ready: true,
    });
    expect(provider.tilingScheme).toBeInstanceOf(WebMercatorTilingScheme);
    const { west, south, east, north } = provider.rectangle;
    const degrees = [west, south, east, north].map(CesiumMath.toDegrees);
    expect(degrees[0]).toBeCloseTo(-10);
    expect(degrees[1]).toBeCloseTo(-85.0511, 3);
    expect(degrees[2]).toBeCloseTo(20);
    expect(degrees[3]).toBeCloseTo(40);
    expect(provider.credit.html).toBe("© Example contributors");
    expect(provider.getTileCredits(0, 0, 0)).toEqual([]);
    expect(provider.pickFeatures(0, 0, 0, 0, 0)).toBeUndefined();
    expect(provider.proxy).toBeUndefined();
    expect(provider.tileDiscardPolicy).toBeUndefined();
  });

  it.each([
    [2, "image/png", png, true],
    [3, "image/jpeg", Uint8Array.of(0xff, 0xd8, 0xff, 0xe0), false],
    [4, "image/webp", text("RIFF\0\0\0\0WEBPVP8L"), true],
  ])("decodes tile type %s as %s, flipped for WebGL", async (tileType, mime, data, alpha) => {
    const { provider } = await open(quad(data), { tileType });
    const image = (await provider.requestImage(0, 1, 1)) as unknown as FakeBitmap;
    expect((image.source as Blob).type).toBe(mime);
    expect(new Uint8Array(await (image.source as Blob).arrayBuffer())).toEqual(
      new Uint8Array(data),
    );
    expect(image.args).toEqual([{ imageOrientation: "flipY", premultiplyAlpha: "none" }]);
    expect(provider.hasAlphaChannel).toBe(alpha);
  });

  it("works over HTTP Range requests", async () => {
    const server = await serveBytes(buildArchive(quad(), { gzip: true }));
    cleanups.push(server.close);
    const provider = await PMTilesImageryProvider.fromUrl(server.url, { credit: "Mine" });
    cleanups.push(() => provider.destroy());
    await expect(provider.requestImage(1, 1, 1)).resolves.toMatchObject({ width: 256 });
    expect(provider.credit.html).toBe("Mine");
  });

  it("renders vector tiles through tileRenderer", async () => {
    const canvas = { width: 512, height: 512 } as unknown as HTMLCanvasElement;
    const tileRenderer = vi.fn<TileRenderer>(async () => canvas);
    const { provider } = await open(
      quad(text("mvt bytes")),
      { tileType: 1, gzip: true },
      { tileRenderer, tileSize: 512 },
    );
    const image = (await provider.requestImage(1, 0, 1)) as unknown as FakeBitmap;
    const [bytes, context] = tileRenderer.mock.calls[0] as Parameters<TileRenderer>;
    expect(new TextDecoder().decode(bytes)).toBe("mvt bytes");
    expect(context).toMatchObject({ x: 1, y: 0, level: 1, tileType: 1, tileWidth: 512 });
    expect(context.signal).toBeInstanceOf(AbortSignal);
    expect(image.source).toBe(canvas);
    expect(image.args).toEqual([{ imageOrientation: "flipY", premultiplyAlpha: "none" }]);
  });

  it("requires a tileRenderer for MLT archives and validates options", async () => {
    await expect(open(quad(), { tileType: 6 })).rejects.toThrow("tileRenderer");
    await expect(open(quad(), {}, { tileSize: 0 })).rejects.toThrow(RangeError);
    await expect(open(quad(), {}, { maxCacheEntries: -1 })).rejects.toThrow("capacity");
  });

  it("enlarges the right quarter of the parent for missing tiles", async () => {
    const tiles = quad().filter(({ z, x, y }) => !(z === 1 && x === 1 && y === 0));
    const { provider } = await open(tiles);
    const image = (await provider.requestImage(1, 0, 1)) as unknown as FakeBitmap;
    // North-east quarter: bitmaps are stored bottom row first, so north is the lower half.
    expect(image.args.slice(0, 4)).toEqual([128, 128, 128, 128]);
    expect(image.args[4]).toMatchObject({ resizeWidth: 256, resizeHeight: 256 });
    const { provider: bare } = await open(tiles, {}, { fallbackToParent: false });
    await expect(bare.requestImage(1, 0, 1)).resolves.toBeUndefined();
  });

  it("resolves to undefined outside coverage without touching the archive", async () => {
    const { provider, source } = await open(
      quad().filter(({ z }) => z === 1),
      { bounds: [-170, 1, -1, 80] },
    );
    const reads = source.reads.length;
    await expect(provider.requestImage(1, 1, 1)).resolves.toBeUndefined();
    await expect(provider.requestImage(0, 0, 0)).resolves.toBeUndefined();
    expect(source.reads.length).toBe(reads);
  });

  it("deduplicates, caches and evicts", async () => {
    const { provider, source } = await open(quad(), {}, { maxCacheEntries: 1 });
    const before = source.reads.length;
    const images = await Promise.all([1, 2, 3].map(() => provider.requestImage(0, 0, 1)));
    expect(new Set(images).size).toBe(1);
    expect(await provider.requestImage(0, 0, 1)).toBe(images[0]);
    expect(source.reads.length - before).toBe(1);
    await provider.requestImage(1, 1, 1);
    await provider.requestImage(0, 0, 1);
    expect(source.reads.length - before).toBe(3);
  });

  it("cancels through AbortSignal and Cesium's Request, and defers when saturated", async () => {
    const { provider, source } = await open(quad(), {}, { maxConcurrentRequests: 1 });
    source.pause();
    const controller = new AbortController();
    const viaSignal = provider.requestImage(0, 0, 1, undefined, controller.signal);
    controller.abort();
    await expect(viaSignal).rejects.toMatchObject({ name: "AbortError" });
    const request = new Request({ throttleByServer: true });
    const viaRequest = provider.requestImage(0, 0, 1, request);
    expect(provider.requestImage(1, 0, 1, new Request({ throttleByServer: true }))).toBeUndefined();
    request.cancelFunction();
    await expect(viaRequest).rejects.toMatchObject({ name: "AbortError" });
  });

  it("propagates decode errors and stays usable", async () => {
    const tiles = quad().map((tile) => (tile.x === 1 ? { ...tile, data: text("junk") } : tile));
    const { provider } = await open(tiles);
    await expect(provider.requestImage(1, 1, 1)).rejects.toThrow("undecodable");
    await expect(provider.requestImage(0, 0, 1)).resolves.toBeDefined();
  });

  it("explains itself where createImageBitmap is missing", async () => {
    vi.stubGlobal("createImageBitmap", undefined);
    const { provider } = await open();
    await expect(provider.requestImage(0, 0, 0)).rejects.toThrow("createImageBitmap");
  });

  it("rejects an empty image from a tileRenderer", async () => {
    const tileRenderer = () => ({ width: 0, height: 0 }) as HTMLCanvasElement;
    const { provider } = await open(quad(), {}, { tileRenderer });
    await expect(provider.requestImage(0, 0, 0)).rejects.toThrow("empty image");
  });

  it("rejects cached and out-of-coverage results that are pending on destroy", async () => {
    const { provider } = await open(quad(), { bounds: [-170, 1, -1, 80] });
    await provider.requestImage(0, 0, 1);
    const cached = provider.requestImage(0, 0, 1);
    const outside = provider.requestImage(1, 1, 1);
    provider.destroy();
    await expect(cached).rejects.toThrow("destroyed");
    await expect(outside).rejects.toThrow("destroyed");
  });

  it.each<[string, [number, number, number, number], boolean]>([
    ["full world [-180, -90, 180, 90]", [-180, -90, 180, 90], false],
    [
      "Mercator edge [-180, -85.0511287798066, 180, 85.0511287798066]",
      [-180, -85.0511287798066, 180, 85.0511287798066],
      false,
    ],
    ["unspecified [0, 0, 0, 0]", [0, 0, 0, 0], false],
    ["antimeridian crossing [170, -90, -170, 90]", [170, -90, -170, 90], true],
  ])("clamps rectangle inside tilingScheme for %s", async (_name, bounds, crossesAntimeridian) => {
    const { provider } = await open(quad(), { bounds });
    const scheme = provider.tilingScheme;
    const max = scheme.rectangle;
    const rect = provider.rectangle;
    expect(rect.north).toBeLessThanOrEqual(max.north);
    expect(rect.south).toBeGreaterThanOrEqual(max.south);
    expect(rect.west).toBeGreaterThanOrEqual(max.west);
    expect(rect.east).toBeLessThanOrEqual(max.east);
    if (crossesAntimeridian) {
      expect(rect.west).toBeGreaterThan(rect.east);
      expect(CesiumMath.toDegrees(rect.west)).toBeCloseTo(170, 6);
      expect(CesiumMath.toDegrees(rect.east)).toBeCloseTo(-170, 6);
    }
    const corners = [
      Rectangle.southwest(rect),
      Rectangle.southeast(rect),
      Rectangle.northwest(rect),
      Rectangle.northeast(rect),
    ];
    for (const level of [0, 1, 2, 5, 10, 14]) {
      const maxIndex = 2 ** level - 1;
      for (const corner of corners) {
        const xy = scheme.positionToTileXY(corner, level);
        expect(xy, `level ${level} corner ${corner}`).toBeDefined();
        expect(xy.x).toBeGreaterThanOrEqual(0);
        expect(xy.x).toBeLessThanOrEqual(maxIndex);
        expect(xy.y).toBeGreaterThanOrEqual(0);
        expect(xy.y).toBeLessThanOrEqual(maxIndex);
      }
    }
  });

  it.each<[string, [number, number, number, number]]>([
    ["north polar only [-180, 86, 180, 90]", [-180, 86, 180, 90]],
    ["south polar only [-180, -90, 180, -86]", [-180, -90, 180, -86]],
    ["zero-width wrap [180, -90, -180, 90]", [180, -90, -180, 90]],
  ])("rejects degenerate %s bounds", async (_name, bounds) => {
    await expect(open(quad(), { bounds })).rejects.toThrow("Invalid PMTiles header");
  });

  it("cleans up on destroy", async () => {
    const { provider, source } = await open();
    source.pause();
    const pending = provider.requestImage(0, 0, 1);
    provider.destroy();
    provider.destroy();
    await expect(pending).rejects.toThrow("destroyed");
    expect(provider.isDestroyed()).toBe(true);
    await expect(provider.requestImage(0, 0, 0)).rejects.toThrow("destroyed");
  });
});
