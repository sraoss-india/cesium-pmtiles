import {
  Cartographic,
  Math as CesiumMath,
  type HeightmapTerrainData,
  Rectangle,
  Request,
  sampleTerrain,
  sampleTerrainMostDetailed,
  WebMercatorTilingScheme,
} from "cesium";
import { FetchSource, PMTiles, type SharedPromiseCache } from "pmtiles";
import { afterEach, describe, expect, it, vi } from "vitest";
import { archiveFromUrl, directoryCacheKey } from "../src/archive.js";
import {
  PMTilesImageryProvider,
  PMTilesTerrainProvider,
  type PMTilesTerrainProviderOptions,
} from "../src/index.js";
import { buildArchive, encodePng, type TileEntry, terrariumPixel } from "./fixtures/archive.js";
import { memoryArchive, NodeWorker, serveBytes } from "./fixtures/sources.js";
import { pyramid, pyramidArchive, terrainTile, worldElevation } from "./fixtures/terrain.js";

const QUANTIZATION = 0.004;
const cleanups: (() => unknown)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

async function open(bytes: Uint8Array<ArrayBuffer>, options: PMTilesTerrainProviderOptions = {}) {
  const { source, archive } = memoryArchive(bytes);
  const provider = await PMTilesTerrainProvider.fromPMTiles(archive, options);
  cleanups.push(() => provider.destroy());
  return { source, provider };
}

/** The raw vertex grid Cesium receives. */
async function grid(
  provider: PMTilesTerrainProvider,
  level: number,
  x: number,
  y: number,
): Promise<Float32Array> {
  const data = await provider.requestTileGeometry(x, y, level);
  return (data as unknown as { _buffer: Float32Array })._buffer;
}

const flat = (elevation: number) => () => elevation;

function globeRequest(): Request {
  return new Request({ throttle: false, throttleByServer: true });
}

function maxDifference(a: number[], b: number[]): number {
  expect(a.length).toBe(b.length);
  return Math.max(...a.map((value, i) => Math.abs(value - (b[i] as number))));
}

function edges(heights: Float32Array, size = 65) {
  const pick = (index: (i: number) => number) =>
    Array.from({ length: size }, (_, i) => heights[index(i)] as number);
  return {
    north: pick((i) => i),
    south: pick((i) => (size - 1) * size + i),
    west: pick((i) => i * size),
    east: pick((i) => i * size + size - 1),
  };
}

describe("opening archives", () => {
  it("reads the header and exposes the TerrainProvider contract", async () => {
    const bytes = pyramidArchive(2, {
      bounds: [70, 5, 100, 40],
      metadata: { attribution: "© Example contributors" },
    });
    const { provider } = await open(bytes);
    expect(provider.header).toMatchObject({ minZoom: 0, maxZoom: 2, minLon: 70, maxLat: 40 });
    expect(provider.tilingScheme).toBeInstanceOf(WebMercatorTilingScheme);
    expect(provider).toMatchObject({ ready: true, hasWaterMask: false, hasVertexNormals: false });
    expect(provider.credit.html).toBe("© Example contributors");
    expect(provider.errorEvent.numberOfListeners).toBe(0);
    expect(provider.loadTileDataAvailability(0, 0, 0)).toBeUndefined();
    expect(provider.getLevelMaximumGeometricError(3)).toBe(
      provider.getLevelMaximumGeometricError(0) / 8,
    );
  });

  it("prefers an explicit credit and rejects unsuitable archives and options", async () => {
    const { provider } = await open(pyramidArchive(0), { credit: "Mine" });
    expect(provider.credit.html).toBe("Mine");
    const tile = terrainTile(0, 0, 0);
    await expect(open(buildArchive([tile], { tileType: 1 }))).rejects.toThrow("lossless");
    await expect(open(buildArchive([tile], { tileType: 3 }))).rejects.toThrow("lossless");
    await expect(open(pyramidArchive(0), { gridSize: 1 })).rejects.toThrow(RangeError);
    await expect(open(new Uint8Array(200))).rejects.toThrow();
  });

  it("works over HTTP Range requests with gzipped leaf directories", async () => {
    const server = await serveBytes(pyramidArchive(3, { gzip: true, leafSize: 8 }));
    cleanups.push(server.close);
    const provider = await PMTilesTerrainProvider.fromUrl(new URL(server.url));
    cleanups.push(() => provider.destroy());
    const before = server.state.ranges.length;
    expect(before).toBeGreaterThan(0);
    const { provider: local } = await open(pyramidArchive(3));
    expect(await grid(provider, 3, 5, 2)).toEqual(await grid(local, 3, 5, 2));
    expect(server.state.ranges.length).toBeGreaterThan(before);
  });

  it("recovers from a failed directory fetch", async () => {
    const server = await serveBytes(pyramidArchive(3, { leafSize: 8 }));
    cleanups.push(server.close);
    const provider = await PMTilesTerrainProvider.fromUrl(server.url, { stitchEdges: false });
    cleanups.push(() => provider.destroy());
    server.state.failNext = true;
    await expect(provider.requestTileGeometry(5, 2, 3)).rejects.toThrow("500");
    await expect(grid(provider, 3, 5, 2)).resolves.toHaveLength(65 * 65);
  });

  it("does not drop a directory fetch that replaced an aborted one", async () => {
    const { source } = memoryArchive(pyramidArchive(3, { leafSize: 8 }));
    const archive = archiveFromUrl("http://unused.invalid");
    archive.source = source;
    await archive.getHeader();
    const before = source.reads.length;
    source.pause();
    const controller = new AbortController();
    const first = archive.getZxy(3, 5, 2, controller.signal).catch((error) => error);
    await vi.waitFor(() => expect(source.reads.length - before).toBe(1));
    controller.abort();
    const second = archive.getZxy(3, 5, 2);
    await vi.waitFor(() => expect(source.reads.length - before).toBe(2));
    // Fails now, while the second fetch of the same directory is under way.
    source.resume();
    await first;
    const third = archive.getZxy(3, 5, 2);
    await Promise.all([second, third]);
    // The directory twice, and the tile once for each of the two callers.
    expect(source.reads.length - before).toBe(4);
  });

  it("shares one directory fetch between concurrent tiles", async () => {
    const { source, provider } = await open(pyramidArchive(3, { leafSize: 100 }));
    const before = source.reads.length;
    await Promise.all([0, 1, 2, 3].map((x) => grid(provider, 3, x, 2)));
    const distinct = new Set(source.reads.slice(before).map(({ offset }) => offset));
    expect(source.reads.length - before).toBe(distinct.size);
  });

  it.each([
    ["Mozilla/5.0 (X11; Linux x86_64) Chrome/140.0.0.0 Safari/537.36", "no-store"],
    ["Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0", undefined],
  ])("bypasses the HTTP cache only in Chromium: %s", async (userAgent, cache) => {
    vi.stubGlobal("navigator", { userAgent });
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 403 }));
    await archiveFromUrl("http://unused.invalid/x.pmtiles")
      .getHeader()
      .catch(() => {});
    expect(fetchSpy.mock.calls[0]?.[1]?.cache).toBe(cache);
    fetchSpy.mockRestore();
    vi.unstubAllGlobals();
  });

  it("passes request options of fromUrl on to fetch", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => new Response(null, { status: 403 }));
    const url = "http://unused.invalid/x.pmtiles";
    const headers = { Authorization: "Bearer token" };
    const requests = [
      { headers, credentials: "include", bypassHttpCache: true },
      { headers: new Headers(headers), bypassHttpCache: false },
    ] as const;
    for (const Provider of [PMTilesTerrainProvider, PMTilesImageryProvider]) {
      for (const options of requests) {
        await expect(Provider.fromUrl(url, options)).rejects.toThrow("403");
      }
    }
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Windows NT 10.0) Chrome/140.0" });
    await expect(PMTilesTerrainProvider.fromUrl(url, requests[1])).rejects.toThrow("403");
    const calls = fetchSpy.mock.calls.map(([, init]) => [
      new Headers(init?.headers).get("Authorization"),
      init?.credentials,
      init?.cache,
    ]);
    fetchSpy.mockRestore();
    vi.unstubAllGlobals();
    const [bypassing, caching] = [
      ["Bearer token", "include", "no-store"],
      ["Bearer token", undefined, undefined],
    ];
    expect(calls).toEqual([bypassing, caching, bypassing, caching, caching]);
  });

  it("reports the original error if pmtiles changes its cache keys", async () => {
    const { source } = memoryArchive(pyramidArchive(3, { leafSize: 8 }));
    const archive = archiveFromUrl("http://unused.invalid");
    archive.source = source;
    const map = (archive.cache as SharedPromiseCache).cache;
    const neverDelete = vi.fn(() => true);
    // Whatever pmtiles stores next has a key that cannot be predicted.
    map.set = (key, value) => Map.prototype.set.call(map, `v2|${key}`, value) as typeof map;
    map.delete = neverDelete;
    await expect(archive.getZxy(3, 5, 2)).resolves.toBeDefined();
    const pending = archive.getZxy(3, 0, 0);
    source.failNext = new Error("offline");
    await expect(pending).rejects.toThrow("offline");
    expect(neverDelete).not.toHaveBeenCalled();
  });

  it("knows the keys pmtiles caches directories under", async () => {
    const server = await serveBytes(pyramidArchive(3, { leafSize: 8 }));
    cleanups.push(server.close);
    const archive = archiveFromUrl(server.url);
    const header = await archive.getHeader();
    const { cache } = archive.cache as SharedPromiseCache;
    const known = new Set(cache.keys());
    await archive.getZxy(3, 5, 2);
    // If this fails after an upgrade of pmtiles, RetryingCache no longer drops failed fetches.
    const added = [...cache.keys()].filter((key) => !known.has(key));
    expect(header.etag).toBe('"fixture"');
    expect(added).toHaveLength(1);
    const [offset, length] = (added[0] as string).split("|").slice(-2).map(Number);
    expect(offset).toBeGreaterThanOrEqual(header.leafDirectoryOffset);
    expect(added[0]).toBe(
      directoryCacheKey(archive.source, header, offset as number, length as number),
    );
    expect(known).toContain(archive.source.getKey());
  });

  it("explains failures to open an archive, without leaking credentials", async () => {
    const server = await serveBytes(pyramidArchive(0));
    cleanups.push(server.close);
    server.state.failNext = true;
    const url = server.url.replace("http://", "http://user:secret@");
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 403 }));
    const error = await PMTilesTerrainProvider.fromUrl(`${url}?signature=secret`).catch((e) => e);
    fetchSpy.mockRestore();
    expect(error).toBeInstanceOf(Error);
    expect(error.message).toContain(server.url);
    expect(error.message).toMatch(/403.*Range.*CORS/s);
    expect(error.message).not.toContain("secret");
    expect(error.cause).toMatchObject({ message: expect.stringContaining("403") });
    await expect(PMTilesImageryProvider.fromUrl("http://127.0.0.1:1/x.pmtiles")).rejects.toThrow(
      "http://127.0.0.1:1/x.pmtiles",
    );
  });

  it("validates the encoding immediately", async () => {
    const opening = open(pyramidArchive(0), { encoding: "terrain-rgb" as "mapbox" });
    await expect(opening).rejects.toThrow(RangeError);
    await expect(opening).rejects.toThrow(/"terrarium", "mapbox" or a function/);
  });

  it.each([true, false])("warns once about a wrong encoding (workers: %s)", async (threaded) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    cleanups.push(() => warn.mockRestore());
    const workers = threaded ? { createWorker: () => new NodeWorker() } : { workerCount: 0 };
    const { provider } = await open(pyramidArchive(1), { encoding: "mapbox", ...workers });
    expect(new Set(await grid(provider, 1, 0, 0))).toEqual(new Set([0]));
    await grid(provider, 0, 0, 0);
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]?.[0]).toMatch(/Tile 1\/0\/0 .*encoding option/);
    const { provider: right } = await open(pyramidArchive(1), workers);
    await grid(right, 1, 0, 0);
    expect(warn).toHaveBeenCalledOnce();
  });

  it("accepts a PMTiles instance with custom request headers", async () => {
    const server = await serveBytes(pyramidArchive(0));
    cleanups.push(server.close);
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    cleanups.push(() => fetchSpy.mockRestore());
    const source = new FetchSource(server.url, new Headers({ Authorization: "Bearer token" }));
    const provider = await PMTilesTerrainProvider.fromPMTiles(new PMTiles(source));
    cleanups.push(() => provider.destroy());
    const headers = fetchSpy.mock.calls[0]?.[1]?.headers as Headers;
    expect(headers.get("Authorization")).toBe("Bearer token");
  });
});

describe("heights", () => {
  it.each([
    ["terrarium", 0.004],
    ["mapbox", 0.1],
  ] as const)("preserves %s elevations end to end", async (encoding, tolerance) => {
    for (const elevation of [-100, 0, 8848]) {
      const tile = terrainTile(0, 0, 0, flat(elevation), 256, encoding);
      const { provider } = await open(buildArchive([tile]), { encoding });
      const heights = await grid(provider, 0, 0, 0);
      expect(heights).toHaveLength(65 * 65);
      for (const height of heights) {
        expect(Math.abs(height - elevation)).toBeLessThanOrEqual(tolerance);
      }
    }
  });

  it.each([256, 512])(
    "samples a plane from %s px tiles without a half-pixel shift",
    async (size) => {
      // Bilinear sampling of a linear field is exact, so any misregistration shows up.
      const plane = (u: number, v: number) => 4000 * u - 1000 * v;
      const tiles = [0, 1].flatMap((x) => [0, 1].map((y) => terrainTile(1, x, y, plane, size)));
      const { provider } = await open(buildArchive(tiles), { stitchEdges: true });
      const heights = await grid(provider, 1, 0, 0);
      for (let row = 1; row < 65; row++) {
        for (let column = 1; column < 65; column++) {
          const expected = plane(column / 128, row / 128);
          expect(Math.abs((heights[row * 65 + column] as number) - expected)).toBeLessThanOrEqual(
            QUANTIZATION,
          );
        }
      }
    },
  );

  it("matches every shared edge and corner of adjacent tiles", async () => {
    const { provider } = await open(pyramidArchive(3), { stitchEdges: true });
    const level = 3;
    const all = new Map<string, ReturnType<typeof edges>>();
    for (let x = 0; x < 8; x++) {
      for (let y = 0; y < 8; y++) {
        all.set(`${x}/${y}`, edges(await grid(provider, level, x, y)));
      }
    }
    const at = (x: number, y: number) => all.get(`${x % 8}/${y}`) as ReturnType<typeof edges>;
    let worst = 0;
    for (let x = 0; x < 8; x++) {
      for (let y = 0; y < 8; y++) {
        // Includes the seam across the antimeridian.
        worst = Math.max(worst, maxDifference(at(x, y).east, at(x + 1, y).west));
        if (y < 7) worst = Math.max(worst, maxDifference(at(x, y).south, at(x, y + 1).north));
      }
    }
    expect(worst).toBe(0);
  });

  it.each([5, 65])(
    "matches edges of tiles with different resolutions (grid %s)",
    async (gridSize) => {
      const sizes = [8, 16, 32, 8, 16, 8, 8, 32, 16];
      const tiles = [0, 1, 2, 3].flatMap((x) =>
        [0, 1, 2, 3].map((y) =>
          terrainTile(2, x, y, worldElevation, sizes[(x * 4 + y) % sizes.length]),
        ),
      );
      const { provider } = await open(buildArchive(tiles), { gridSize, stitchEdges: true });
      const at = async (x: number, y: number) => edges(await grid(provider, 2, x % 4, y), gridSize);
      for (let x = 0; x < 4; x++) {
        for (let y = 0; y < 4; y++) {
          const tile = await at(x, y);
          expect(maxDifference(tile.east, (await at(x + 1, y)).west)).toBe(0);
          if (y < 3) expect(maxDifference(tile.south, (await at(x, y + 1)).north)).toBe(0);
        }
      }
    },
  );

  it("meets halfway between an 8 px tile at 0 m and a 16 px tile at 100 m", async () => {
    const tiles = [0, 1].flatMap((x) =>
      [0, 1].map((y) => terrainTile(1, x, y, flat(x * 100), x === 0 ? 8 : 16)),
    );
    const { provider } = await open(buildArchive(tiles), { stitchEdges: true });
    const west = edges(await grid(provider, 1, 0, 0)).east;
    const east = edges(await grid(provider, 1, 1, 0)).west;
    expect(new Set([...west, ...east])).toEqual(new Set([50]));
  });

  it("fetches only the tile itself by default, leaving small steps at edges", async () => {
    const { provider, source } = await open(pyramidArchive(3));
    const reads = source.reads.length;
    const a = edges(await grid(provider, 3, 2, 2));
    expect(source.reads.length - reads).toBe(1);
    const b = edges(await grid(provider, 3, 3, 2));
    expect(maxDifference(a.east, b.west)).toBeGreaterThan(QUANTIZATION);
  });

  it("matches edges next to missing tiles", async () => {
    const tiles = pyramid(3).filter(({ z, x, y }) => !(z === 3 && x === 3 && y === 3));
    const { provider } = await open(buildArchive(tiles), { stitchEdges: true });
    const hole = edges(await grid(provider, 3, 3, 3));
    expect(maxDifference(hole.west, edges(await grid(provider, 3, 2, 3)).east)).toBe(0);
    expect(maxDifference(hole.east, edges(await grid(provider, 3, 4, 3)).west)).toBe(0);
    expect(maxDifference(hole.north, edges(await grid(provider, 3, 3, 2)).south)).toBe(0);
    expect(maxDifference(hole.south, edges(await grid(provider, 3, 3, 4)).north)).toBe(0);

    // Without a fallback the survivors must still agree around the hole's corners.
    const { provider: bare } = await open(buildArchive(tiles), {
      fallbackToParent: false,
      stitchEdges: true,
    });
    const north = edges(await grid(bare, 3, 3, 2));
    const northWest = edges(await grid(bare, 3, 2, 2));
    const west = edges(await grid(bare, 3, 2, 3));
    expect(maxDifference(northWest.east, north.west)).toBe(0);
    expect(maxDifference(northWest.south, west.north)).toBe(0);
    expect(west.east[0]).toBe(north.west[64]);
  });

  it("never emits non-finite or out-of-range heights", async () => {
    const noise = encodePng(64, 64, (x, y) => [(x * 97 + y * 31) & 255, x * 3, y * 3]);
    const { provider } = await open(buildArchive([{ z: 0, x: 0, y: 0, data: noise }]));
    const heights = await grid(provider, 0, 0, 0);
    expect(heights.every((h) => h >= -12000 && h <= 10000)).toBe(true);
    expect(heights.some((h) => h !== 0)).toBe(true);

    const { provider: broken } = await open(pyramidArchive(1), {
      encoding: () => Number.NaN,
      noDataHeight: 7,
    });
    expect(new Set(await grid(broken, 1, 0, 0))).toEqual(new Set([7]));
  });

  it("supports custom encodings and image decoders", async () => {
    const red = encodePng(8, 8, () => [42, 0, 0]);
    const bytes = buildArchive([{ z: 0, x: 0, y: 0, data: red }]);
    const { provider } = await open(bytes, { encoding: (r) => r * 2 });
    expect(new Set(await grid(provider, 0, 0, 0))).toEqual(new Set([84]));

    const decodeImage = vi.fn(async () => ({
      data: Uint8ClampedArray.of(128, 3, 0, 255),
      width: 1,
      height: 1,
    }));
    const { provider: injected } = await open(bytes, { decodeImage });
    expect(new Set(await grid(injected, 0, 0, 0))).toEqual(new Set([3]));
    expect(decodeImage).toHaveBeenCalledOnce();
  });

  it.each([
    [0, 0, 0],
    [0, 4, 0],
    [2, 2, 4],
    [-1, -1, 4],
    [0.5, 2, 4],
    [Number.NaN, 1, 4],
  ])("rejects a decoded image of %s x %s pixels with %s bytes", async (width, height, length) => {
    const { provider } = await open(pyramidArchive(0), {
      decodeImage: async () => ({ data: new Uint8Array(length), width, height }),
    });
    await expect(grid(provider, 0, 0, 0)).rejects.toThrow("Decoded image is invalid");
  });

  it("refuses limits that overflow 32-bit floats", async () => {
    const bytes = pyramidArchive(0);
    const noData = { noDataHeight: 1e40, encoding: () => Number.NaN };
    await expect(open(bytes, noData)).rejects.toThrow(RangeError);
    const maximum = { maxElevation: 1e40, encoding: () => 1e39 };
    await expect(open(bytes, maximum)).rejects.toThrow(RangeError);
  });

  it("gives identical geometry from worker threads and the fallback path", async () => {
    const bytes = pyramidArchive(2);
    const { provider: threaded } = await open(bytes, { createWorker: () => new NodeWorker() });
    const { provider: fallback } = await open(bytes, { workerCount: 0 });
    expect(await grid(threaded, 2, 1, 1)).toEqual(await grid(fallback, 2, 1, 1));
  });
});

describe("fallbackHeight", () => {
  /** A smooth stand-in for the geoid. */
  const geoid = (longitude: number, latitude: number) => longitude / 4 - latitude;
  /** Position of a vertex in degrees. */
  const positionOf = (index: number, level: number, x: number, y: number) => {
    const u = (x + (index % 65) / 64) / 2 ** level;
    const v = (y + Math.floor(index / 65) / 64) / 2 ** level;
    const latitude = CesiumMath.toDegrees(Math.atan(Math.sinh(Math.PI * (1 - 2 * v))));
    return [u * 360 - 180, latitude] as const;
  };
  const isInside = (index: number) =>
    index % 65 > 0 && index % 65 < 64 && index > 65 && index < 64 * 65;
  /** Level 3 only, so that the root is a placeholder. The tile's eastern half is empty. */
  const halfEmpty = buildArchive([
    {
      z: 3,
      x: 5,
      y: 3,
      data: encodePng(64, 64, (column) => (column < 32 ? terrariumPixel(0) : [0, 0, 0, 0]), {
        alpha: true,
      }),
    },
  ]);

  it("takes the place of transparent pixels, but not of those at 0 m", async () => {
    const { provider } = await open(halfEmpty, { fallbackHeight: -77, noDataHeight: 5 });
    const heights = await grid(provider, 3, 5, 3);
    expect(new Set(heights.filter((_, i) => i % 65 < 32))).toEqual(new Set([0]));
    expect(new Set(heights.filter((_, i) => i % 65 > 32))).toEqual(new Set([-77]));
  });

  it.each([
    ["in workers", () => ({ createWorker: () => new NodeWorker() })],
    ["on the calling thread", () => ({ workerCount: 0 })],
    ["with a custom encoding", () => ({ encoding: (r: number) => (r === 128 ? 0 : 1e9) })],
  ])("may depend on the position, decoding %s", async (_name, options) => {
    const { provider } = await open(halfEmpty, { fallbackHeight: geoid, ...options() });
    const heights = await grid(provider, 3, 5, 3);
    heights.forEach((height, i) => {
      if (i % 65 < 32) expect(height).toBe(0);
      if (i % 65 > 32 && isInside(i)) {
        expect(height).toBeCloseTo(geoid(...positionOf(i, 3, 5, 3)), 1);
      }
    });
  });

  it.each([true, false])("applies to mapbox no-data (function: %s)", async (isFunction) => {
    const black = encodePng(8, 8, () => [0, 0, 0]);
    const { provider } = await open(buildArchive([{ z: 0, x: 0, y: 0, data: black }]), {
      encoding: "mapbox",
      fallbackHeight: isFunction ? () => -77 : -77,
    });
    expect(new Set(await grid(provider, 0, 0, 0))).toEqual(new Set([-77]));
  });

  it("gives the placeholder root its height", async () => {
    const root = async (options: PMTilesTerrainProviderOptions) => {
      const { provider } = await open(halfEmpty, options);
      const data = await provider.requestTileGeometry(0, 0, 0, globeRequest());
      return (data as unknown as { _buffer: Float32Array })._buffer;
    };
    expect(new Set(await root({ fallbackHeight: -77 }))).toEqual(new Set([-77]));
    expect(new Set(await root({ noDataHeight: -77 }))).toEqual(new Set([-77]));
    expect(new Set(await root({ fallbackHeight: 0, noDataHeight: -77 }))).toEqual(new Set([0]));
    (await root({ fallbackHeight: geoid })).forEach((height, i) => {
      if (isInside(i)) expect(height).toBeCloseTo(geoid(...positionOf(i, 0, 0, 0)), 0);
    });
  });

  it("is evaluated again for the tiles Cesium derives from the root", async () => {
    const { provider } = await open(halfEmpty, { fallbackHeight: geoid });
    const { tilingScheme } = provider;
    const root = await provider.requestTileGeometry(0, 0, 0, globeRequest());
    const parent = await root?.upsample(tilingScheme, 0, 0, 0, 1, 1, 2);
    const child = await parent?.upsample(tilingScheme, 1, 1, 2, 90, 100, 8);
    expect(child?.wasCreatedByUpsampling()).toBe(true);
    const heights = (child as unknown as { _buffer: Float32Array })._buffer;
    heights.forEach((height, i) => {
      expect(Math.abs(height - geoid(...positionOf(i, 8, 90, 100)))).toBeLessThan(0.02);
    });
  });

  it.each([[Number.NaN], [Number.POSITIVE_INFINITY], [-1e40], ["0"], [""], [false], [[]]])(
    "has to be a finite number, not %o",
    async (value) => {
      const bad = value as number;
      await expect(open(halfEmpty, { fallbackHeight: bad })).rejects.toThrow(RangeError);
      const { provider } = await open(halfEmpty, { fallbackHeight: () => bad });
      await expect(provider.requestTileGeometry(5, 3, 3)).rejects.toThrow(RangeError);
      const root = provider.requestTileGeometry(0, 0, 0, globeRequest());
      await expect(root).rejects.toThrow(RangeError);
    },
  );

  it("does not make tiles without any data look wrongly encoded", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    cleanups.push(() => warn.mockRestore());
    const data = encodePng(8, 8, () => [0, 0, 0, 0], { alpha: true });
    const { provider } = await open(buildArchive([{ z: 0, x: 0, y: 0, data }]), {
      fallbackHeight: geoid,
    });
    await grid(provider, 0, 0, 0);
    expect(warn).not.toHaveBeenCalled();
  });
});

describe("coverage", () => {
  it("checks zoom range and bounds", async () => {
    // Level 3, tile (4, 4) spans 0..45 E and 0..41 S.
    const tiles = [terrainTile(3, 4, 4), terrainTile(4, 8, 8)];
    const { provider } = await open(
      buildArchive(tiles, { bounds: [0, -40.9798981, 45, 0], minZoom: 3, maxZoom: 4 }),
    );
    expect(provider.getTileDataAvailable(4, 4, 3)).toBe(true);
    expect(provider.getTileDataAvailable(9, 9, 4)).toBe(true);
    // Tiles that merely touch the bounds are not covered.
    for (const [x, y] of [
      [3, 4],
      [5, 4],
      [4, 3],
      [4, 5],
    ] as const) {
      expect(provider.getTileDataAvailable(x, y, 3)).toBe(false);
    }
    expect(provider.getTileDataAvailable(2, 2, 2)).toBe(false);
    expect(provider.getTileDataAvailable(16, 16, 5)).toBe(false);
    expect(provider.getTileDataAvailable(-1, 4, 3)).toBe(false);
  });

  it("handles bounds that cross the antimeridian or are unspecified", async () => {
    const { provider } = await open(pyramidArchive(2, { bounds: [170, -10, -170, 10] }));
    const row = [0, 1, 2, 3].map((x) => provider.getTileDataAvailable(x, 1, 2));
    expect(row).toEqual([true, false, false, true]);
    const { provider: world } = await open(pyramidArchive(1, { bounds: [0, 0, 0, 0] }));
    expect(world.getTileDataAvailable(0, 0, 1)).toBe(true);
    const { provider: full } = await open(pyramidArchive(1, { bounds: [-180, -90, 180, 90] }));
    expect(full.getTileDataAvailable(0, 0, 1)).toBe(true);
  });

  it.each<[string, [number, number, number, number]]>([
    ["north polar only [-180, 86, 180, 90]", [-180, 86, 180, 90]],
    ["south polar only [-180, -90, 180, -86]", [-180, -90, 180, -86]],
    ["zero-width wrap [180, -90, -180, 90]", [180, -90, -180, 90]],
  ])("rejects degenerate %s bounds", async (_name, bounds) => {
    await expect(open(pyramidArchive(2, { bounds }))).rejects.toThrow("Invalid PMTiles header");
  });

  it("resolves to undefined outside coverage without touching the archive", async () => {
    const bytes = buildArchive([terrainTile(3, 4, 4)], { bounds: [0, -40, 44, -1] });
    const { provider, source } = await open(bytes, { fallbackToParent: false });
    const reads = source.reads.length;
    await expect(provider.requestTileGeometry(0, 0, 3)).resolves.toBeUndefined();
    await expect(provider.requestTileGeometry(2, 2, 2)).resolves.toBeUndefined();
    await expect(provider.requestTileGeometry(8, 8, 4)).resolves.toBeUndefined();
    await expect(provider.requestTileGeometry(0, 0, 0)).resolves.toBeUndefined();
    expect(source.reads.length).toBe(reads);
  });

  it("gives the globe a flat root when the archive has none", async () => {
    const bytes = buildArchive([terrainTile(3, 4, 4)], { bounds: [0, -40, 44, -1] });
    const { provider } = await open(bytes);
    expect(provider.getTileDataAvailable(0, 0, 0)).toBeUndefined();
    const root = (await provider.requestTileGeometry(0, 0, 0, globeRequest())) as unknown as {
      _buffer: Float32Array;
    };
    expect(new Set(root._buffer)).toEqual(new Set([0]));
    const { provider: strict } = await open(bytes, { placeholderRoot: false });
    expect(strict.getTileDataAvailable(0, 0, 0)).toBe(false);
    await expect(strict.requestTileGeometry(0, 0, 0, globeRequest())).resolves.toBeUndefined();
  });

  it("derives missing and overzoomed tiles from their ancestor, or rejects", async () => {
    const plane = (u: number, v: number) => 1000 * u + 500 * v;
    const tiles = pyramid(2, plane).filter(({ z, x, y }) => !(z === 2 && x === 1 && y === 1));
    const { provider } = await open(buildArchive(tiles));
    const inside = (heights: Float32Array, level: number, x: number, y: number) => {
      for (const [column, row] of [
        [16, 16],
        [32, 32],
        [48, 40],
      ] as const) {
        const expected = plane((x + column / 64) / 2 ** level, (y + row / 64) / 2 ** level);
        expect(heights[row * 65 + column]).toBeCloseTo(expected, 1);
      }
    };
    inside(await grid(provider, 2, 1, 1), 2, 1, 1);
    inside(await grid(provider, 4, 9, 6), 4, 9, 6);

    const { provider: bare } = await open(buildArchive(tiles), { fallbackToParent: false });
    await expect(bare.requestTileGeometry(1, 1, 2)).rejects.toThrow("not in the archive");
    await expect(bare.requestTileGeometry(9, 6, 4)).resolves.toBeUndefined();
  });

  it("tells Cesium which children exist", async () => {
    const bytes = pyramidArchive(1, { bounds: [-180, 1, -1, 85] });
    const { provider } = await open(bytes);
    const data = (await provider.requestTileGeometry(0, 0, 0)) as HeightmapTerrainData;
    // South-west, south-east, north-west, north-east.
    const children = [
      [0, 1],
      [1, 1],
      [0, 0],
      [1, 0],
    ] as const;
    expect(children.map(([x, y]) => data.isChildAvailable(0, 0, x, y))).toEqual([
      false,
      false,
      true,
      false,
    ]);
  });
});

describe("Cesium integration", () => {
  it("builds a finite mesh with the advertised skirt height", async () => {
    const { provider } = await open(pyramidArchive(2));
    const data = (await provider.requestTileGeometry(1, 1, 2)) as unknown as {
      _skirtHeight: number;
      _createMeshSync(options: object): {
        vertices: Float32Array;
        minimumHeight: number;
        maximumHeight: number;
      };
    };
    const { tilingScheme } = provider;
    const mesh = data._createMeshSync({ tilingScheme, x: 1, y: 1, level: 2 });
    expect(mesh.vertices.every(Number.isFinite)).toBe(true);
    expect(mesh.minimumHeight).toBeGreaterThan(-1100);
    expect(mesh.maximumHeight).toBeLessThan(8848);
    expect(data._skirtHeight).toBe(provider.getLevelSkirtHeight(2));
  });

  it("works with sampleTerrainMostDetailed and sampleTerrain", async () => {
    const level = 12;
    const [x, y] = [2926, 1720];
    const tiles: TileEntry[] = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        tiles.push(terrainTile(level, x + dx, y + dy));
      }
    }
    const scheme = new WebMercatorTilingScheme();
    const rectangle = scheme.tileXYToRectangle(x, y, level);
    const bounds = [
      scheme.tileXYToRectangle(x - 1, y + 1, level),
      scheme.tileXYToRectangle(x + 1, y - 1, level),
    ] as const;
    const degrees = CesiumMath.toDegrees;
    const { provider } = await open(
      buildArchive(tiles, {
        bounds: [
          degrees(bounds[0].west),
          degrees(bounds[0].south),
          degrees(bounds[1].east),
          degrees(bounds[1].north),
        ],
      }),
    );
    const center = Rectangle.center(rectangle);
    const outside = Cartographic.fromDegrees(-60, -20);
    const [inside, missed] = await sampleTerrainMostDetailed(provider, [center, outside]);
    const v = 0.5 - Math.log(Math.tan(Math.PI / 4 + center.latitude / 2)) / (2 * Math.PI);
    const expected = worldElevation(center.longitude / (2 * Math.PI) + 0.5, v);
    expect(Math.abs((inside?.height as number) - expected)).toBeLessThan(0.5);
    // A position without data must not get a made-up height.
    expect(missed?.height).toBeUndefined();
    const [fixed] = await sampleTerrain(provider, level, [Rectangle.center(rectangle)]);
    expect(fixed?.height).toBe(inside?.height);
  });
});

describe("loading", () => {
  it("shares concurrent fetches and serves repeats from the cache", async () => {
    const { provider, source } = await open(pyramidArchive(2), { stitchEdges: false });
    const before = source.reads.length;
    await Promise.all(Array.from({ length: 10 }, () => provider.requestTileGeometry(1, 1, 2)));
    expect(source.reads.length - before).toBe(1);
    await provider.requestTileGeometry(1, 1, 2);
    expect(source.reads.length - before).toBe(1);
  });

  it("evicts the least recently used tile", async () => {
    const { provider, source } = await open(pyramidArchive(2), {
      stitchEdges: false,
      maxCacheEntries: 2,
    });
    const load = (x: number) => provider.requestTileGeometry(x, 0, 2);
    for (const x of [0, 1, 0, 2]) await load(x);
    const before = source.reads.length;
    await load(0);
    expect(source.reads.length - before).toBe(0);
    await load(1);
    expect(source.reads.length - before).toBe(1);
  });

  it("aborts the fetch only when nobody wants the tile any more", async () => {
    const { provider, source } = await open(pyramidArchive(2), { stitchEdges: false });
    source.pause();
    const [first, second] = [new AbortController(), new AbortController()];
    const a = provider.requestTileGeometry(1, 1, 2, undefined, first.signal);
    const b = provider.requestTileGeometry(1, 1, 2, undefined, second.signal);
    await vi.waitFor(() => expect(source.reads.at(-1)?.length).toBeGreaterThan(200));
    first.abort();
    await expect(a).rejects.toMatchObject({ name: "AbortError" });
    expect(source.aborted).toBe(0);
    second.abort();
    await expect(b).rejects.toMatchObject({ name: "AbortError" });
    expect(source.aborted).toBe(1);
    source.resume();
    await expect(grid(provider, 2, 1, 1)).resolves.toHaveLength(65 * 65);
  });

  it("honours cancellation through Cesium's Request", async () => {
    const { provider, source } = await open(pyramidArchive(2));
    source.pause();
    const request = globeRequest();
    const result = provider.requestTileGeometry(1, 1, 2, request);
    request.cancelFunction();
    await expect(result).rejects.toMatchObject({ name: "AbortError" });
  });

  it("defers Cesium's requests when saturated, but never sampling", async () => {
    const { provider, source } = await open(pyramidArchive(2), { maxConcurrentRequests: 1 });
    source.pause();
    const first = provider.requestTileGeometry(0, 0, 2, globeRequest());
    expect(provider.requestTileGeometry(1, 0, 2, globeRequest())).toBeUndefined();
    const sampled = provider.requestTileGeometry(2, 0, 2);
    expect(sampled).toBeInstanceOf(Promise);
    source.resume();
    await Promise.all([first, sampled]);
    await expect(provider.requestTileGeometry(1, 0, 2, globeRequest())).resolves.toBeDefined();
  });

  it("rejects corrupt tiles without failing their neighbours", async () => {
    const tiles = pyramid(2).map((tile) =>
      tile.z === 2 && tile.x === 1 && tile.y === 1
        ? { ...tile, data: tile.data.slice(0, tile.data.length / 2) }
        : tile,
    );
    const { provider } = await open(buildArchive(tiles), { stitchEdges: true });
    await expect(provider.requestTileGeometry(1, 1, 2)).rejects.toThrow("Corrupt PNG");
    const neighbor = await grid(provider, 2, 2, 1);
    expect(neighbor.every(Number.isFinite)).toBe(true);
  });

  it("does not cache failures", async () => {
    const { provider, source } = await open(pyramidArchive(2), { stitchEdges: false });
    source.failNext = new Error("offline");
    await expect(provider.requestTileGeometry(0, 0, 2)).rejects.toThrow("offline");
    await expect(grid(provider, 2, 0, 0)).resolves.toHaveLength(65 * 65);
  });

  it("rejects cached and out-of-coverage results that are pending on destroy", async () => {
    const { provider } = await open(pyramidArchive(2, { bounds: [-180, 1, -1, 85] }));
    await provider.requestTileGeometry(0, 0, 2);
    const results = [
      provider.requestTileGeometry(0, 0, 2),
      provider.requestTileGeometry(0, 0, 2, globeRequest()),
      provider.requestTileGeometry(3, 3, 2),
    ];
    provider.destroy();
    for (const result of results) await expect(result).rejects.toThrow("destroyed");
  });

  it("cleans up on destroy", async () => {
    const workers: NodeWorker[] = [];
    const { provider, source } = await open(pyramidArchive(2), {
      createWorker: () => {
        const worker = new NodeWorker();
        workers.push(worker);
        return worker;
      },
    });
    await provider.requestTileGeometry(0, 0, 0);
    source.pause();
    const pending = provider.requestTileGeometry(1, 1, 2);
    await vi.waitFor(() => expect(source.reads.length).toBeGreaterThan(3));
    provider.destroy();
    provider.destroy();
    await expect(pending).rejects.toThrow("destroyed");
    expect(source.aborted).toBeGreaterThan(0);
    expect(workers.length).toBeGreaterThan(0);
    expect(workers.every((worker) => worker.terminated)).toBe(true);
    expect(provider.isDestroyed()).toBe(true);
    await expect(provider.requestTileGeometry(0, 0, 0)).rejects.toThrow("destroyed");
  });
});
