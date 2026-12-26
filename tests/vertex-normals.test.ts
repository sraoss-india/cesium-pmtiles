import {
  AttributeCompression,
  Cartesian2,
  Cartesian3,
  Cartographic,
  Math as CesiumMath,
  Ellipsoid,
  EllipsoidalOccluder,
  HeightmapTerrainData,
  QuantizedMeshTerrainData,
  Request,
  sampleTerrain,
  WebMercatorTilingScheme,
} from "cesium";
import { expect, it, vi } from "vitest";
import { PMTilesTerrainProvider, type PMTilesTerrainProviderOptions } from "../src/index.js";
import { horizonOcclusionPoint, octEncode } from "../src/smooth-mesh.js";
import { buildArchive, encodePng, type TileEntry } from "./fixtures/archive.js";
import { memoryArchive, NodeWorker } from "./fixtures/sources.js";
import { type ElevationField, pyramid, terrainTile } from "./fixtures/terrain.js";

const LEVEL = 10;
const [X, Y] = [759, 428];
const scheme = new WebMercatorTilingScheme();

/** Smooth hills, a few kilometres across and up to 1500 m high. */
const hills: ElevationField = (u, v) =>
  2000 + 900 * Math.sin(u * 40_000) * Math.cos(v * 33_000) + 600 * Math.sin((u + v) * 21_000);

/** A tile and all those around it. */
const block = (field: ElevationField): TileEntry[] =>
  [-1, 0, 1, 2].flatMap((dx) => [-1, 0, 1].map((dy) => terrainTile(LEVEL, X + dx, Y + dy, field)));

async function open(tiles: TileEntry[], options: PMTilesTerrainProviderOptions = {}) {
  const { archive } = memoryArchive(buildArchive(tiles));
  return PMTilesTerrainProvider.fromPMTiles(archive, { requestVertexNormals: true, ...options });
}

/** The parts of the terrain data that Cesium reads, in units. */
async function mesh(provider: PMTilesTerrainProvider, x = X, y = Y, level = LEVEL) {
  const request = level === 0 ? new Request({ throttle: false }) : undefined;
  const data = await provider.requestTileGeometry(x, y, level, request);
  expect(data).toBeInstanceOf(QuantizedMeshTerrainData);
  const raw = data as unknown as Record<string, never> & {
    _quantizedVertices: Uint16Array;
    _encodedNormals: Uint8Array;
    _indices: Uint16Array;
    _minimumHeight: number;
    _maximumHeight: number;
    _boundingSphere: { center: Cartesian3; radius: number };
    _horizonOcclusionPoint: Cartesian3;
  };
  const count = raw._quantizedVertices.length / 3;
  const { west, south, width, height } = scheme.tileXYToRectangle(x, y, level);
  const vertices = Array.from({ length: count }, (_, i) => {
    const [u, v, h] = [0, 1, 2].map(
      (k) => (raw._quantizedVertices[k * count + i] as number) / 32767,
    ) as [number, number, number];
    const range = raw._maximumHeight - raw._minimumHeight;
    return new Cartographic(west + u * width, south + v * height, raw._minimumHeight + h * range);
  });
  const normals = vertices.map((_, i) =>
    AttributeCompression.octDecode(
      raw._encodedNormals[i * 2] as number,
      raw._encodedNormals[i * 2 + 1] as number,
      new Cartesian3(),
    ),
  );
  return { data: data as QuantizedMeshTerrainData, raw, vertices, normals };
}

const degreesBetween = (a: Cartesian3, b: Cartesian3) =>
  CesiumMath.toDegrees(Cartesian3.angleBetween(a, b));
const worst = (values: number[]) => values.reduce((a, b) => Math.max(a, b), 0);

/** Normal of the field itself, from positions around a point. */
function trueNormal(field: ElevationField, { longitude, latitude }: Cartographic): Cartesian3 {
  const at = (dLon: number, dLat: number) => {
    const [lon, lat] = [longitude + dLon, latitude + dLat];
    const u = lon / CesiumMath.TWO_PI + 0.5;
    const v = 0.5 - Math.asinh(Math.tan(lat)) / CesiumMath.TWO_PI;
    return Cartesian3.fromRadians(lon, lat, field(u, v));
  };
  const step = 1e-6;
  const east = Cartesian3.subtract(at(step, 0), at(-step, 0), new Cartesian3());
  const north = Cartesian3.subtract(at(0, step), at(0, -step), new Cartesian3());
  const normal = Cartesian3.cross(east, north, new Cartesian3());
  return Cartesian3.normalize(normal, normal);
}

it("keeps heightmaps unless normals are requested", async () => {
  const provider = await open(block(hills), { requestVertexNormals: false });
  expect(provider.hasVertexNormals).toBe(false);
  expect(await provider.requestTileGeometry(X, Y, LEVEL)).toBeInstanceOf(HeightmapTerrainData);
  expect((await open(block(hills))).hasVertexNormals).toBe(true);
});

it.each([
  { gridSize: 65, stitchEdges: true },
  { gridSize: 65, stitchEdges: false },
  { gridSize: 257, stitchEdges: true },
])("has the normals of the surface itself: %o", async (options) => {
  const { vertices, normals } = await mesh(await open(block(hills), options));
  const { gridSize } = options;
  const errors = normals.map((n, i) => degreesBetween(n, trueNormal(hills, vertices[i] as never)));
  const tilts = normals.map((n, i) =>
    degreesBetween(n, Ellipsoid.WGS84.geodeticSurfaceNormalCartographic(vertices[i] as never)),
  );
  expect(worst(tilts)).toBeGreaterThan(25);
  const inside = errors.filter((_, i) => {
    const [row, column] = [Math.floor(i / gridSize), i % gridSize];
    return row > 0 && column > 0 && row < gridSize - 1 && column < gridSize - 1;
  });
  // Eight bits per component are good for about one degree.
  expect(worst(inside)).toBeLessThan(1.6);
  // Without the neighbours, normals at the edges come from one side only.
  expect(worst(errors)).toBeLessThan(options.stitchEdges ? 1.6 : 15);
});

it("points straight up on level ground, and does not divide by its height range", async () => {
  const { raw, vertices, normals } = await mesh(await open(block(() => 1234)));
  expect(raw._minimumHeight).toBe(raw._maximumHeight);
  expect(raw._minimumHeight).toBe(1234);
  for (const [i, normal] of normals.entries()) {
    const up = Ellipsoid.WGS84.geodeticSurfaceNormalCartographic(vertices[i] as Cartographic);
    expect(Cartesian3.magnitude(normal)).toBeCloseTo(1, 6);
    expect(degreesBetween(normal, up)).toBeLessThan(1);
    expect(vertices[i]?.height).toBe(1234);
  }
});

it("has the vertices, edges and height range of the heightmap", async () => {
  const [size, last] = [65, 64];
  const { raw, vertices } = await mesh(await open(block(hills)));
  const heightmap = await open(block(hills), { requestVertexNormals: false });
  const data = await heightmap.requestTileGeometry(X, Y, LEVEL);
  const heights = [...(data as unknown as { _buffer: Float32Array })._buffer];
  expect(raw._minimumHeight).toBe(Math.min(...heights));
  expect(raw._maximumHeight).toBe(Math.max(...heights));
  expect(worst(heights.map((h, i) => Math.abs(h - (vertices[i]?.height ?? 0))))).toBeLessThan(0.06);

  const line = Array.from({ length: size }, (_, i) => i);
  expect(raw).toMatchObject({
    _westIndices: line.map((i) => (last - i) * size),
    _southIndices: line.map((i) => last * size + i),
    _eastIndices: line.map((i) => (last - i) * size + last),
    _northIndices: line,
  });
  // Rows are evenly spaced in Web Mercator.
  const { south, north } = scheme.tileXYToRectangle(X, Y, LEVEL);
  const mercator = (latitude: number) => Math.asinh(Math.tan(latitude));
  const middle = (mercator(south) + mercator(north)) / 2;
  expect(mercator(vertices[32 * size]?.latitude ?? 0)).toBeCloseTo(middle, 6);

  // All triangles face outwards.
  const positions = vertices.map((vertex) => Cartographic.toCartesian(vertex));
  expect(raw._indices).toHaveLength(last * last * 6);
  for (let i = 0; i < raw._indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => positions[raw._indices[i + k] as number]) as never[];
    const ab = Cartesian3.subtract(b as never, a as never, new Cartesian3());
    const ac = Cartesian3.subtract(c as never, a as never, new Cartesian3());
    expect(Cartesian3.dot(Cartesian3.cross(ab, ac, new Cartesian3()), a as never)).toBeGreaterThan(
      0,
    );
  }
  const { center, radius } = raw._boundingSphere;
  // Quantisation may move vertices by a few centimetres.
  expect(worst(positions.map((p) => Cartesian3.distance(p, center)))).toBeLessThan(radius + 0.2);
});

it("matches normals and heights across tiles with stitchEdges", async () => {
  const provider = await open(block(hills), { stitchEdges: true });
  const [a, b] = [await mesh(provider), await mesh(provider, X + 1)];
  for (let row = 0; row < 65; row++) {
    const [east, west] = [row * 65 + 64, row * 65];
    expect(degreesBetween(a.normals[east] as never, b.normals[west] as never)).toBeLessThan(0.01);
    expect(a.vertices[east]?.height).toBeCloseTo(b.vertices[west]?.height as number, 0);
  }
});

it("keeps ellipsoidal heights below zero, across tiles and into areas without data", async () => {
  // From Hyderabad's height to London's within two tiles.
  const [low, high] = [-77.51, 45.55];
  const field: ElevationField = (u) => {
    const t = CesiumMath.clamp((u * 2 ** LEVEL - X) / 2, 0, 1);
    return low + (high - low) * t * t * (3 - 2 * t);
  };
  // The tile in the east exists, but is transparent.
  const tiles = block(field).filter(({ x, y }) => !(x === X + 1 && y === Y));
  const data = encodePng(256, 256, () => [0, 0, 0, 0], { alpha: true });
  tiles.push({ z: LEVEL, x: X + 1, y: Y, data });
  const warn = vi.spyOn(console, "warn");
  const provider = await open(tiles, {
    stitchEdges: true,
    fallbackHeight: (longitude) => field(longitude / 360 + 0.5, 0),
  });
  const [west, east] = [await mesh(provider), await mesh(provider, X + 1)];
  expect(warn).not.toHaveBeenCalled();
  warn.mockRestore();
  expect(west.raw._minimumHeight).toBeCloseTo(low, 1);
  expect(east.raw._maximumHeight).toBeCloseTo(high, 1);
  for (const { vertices, normals } of [west, east]) {
    for (const [i, vertex] of vertices.entries()) {
      const u = vertex.longitude / CesiumMath.TWO_PI + 0.5;
      expect(Math.abs(vertex.height - field(u, 0))).toBeLessThan(0.05);
      expect(degreesBetween(normals[i] as never, trueNormal(field, vertex))).toBeLessThan(1);
    }
  }
  for (let row = 0; row < 65; row++) {
    const [a, b] = [row * 65 + 64, row * 65];
    expect(degreesBetween(west.normals[a] as never, east.normals[b] as never)).toBeLessThan(0.01);
    const step = (west.vertices[a]?.height ?? 0) - (east.vertices[b]?.height ?? 0);
    expect(Math.abs(step)).toBeLessThan(0.01);
  }
});

it("gives workers no function, and gets the same heights and normals from them", async () => {
  const holes = encodePng(64, 64, (x, y) => ((x * y) % 7 < 3 ? [0, 0, 0] : [1, 134 + (x % 3), y]));
  const tiles = block(hills).map((tile) => ({ ...tile, data: holes }));
  const options = {
    encoding: "mapbox",
    stitchEdges: true,
    fallbackHeight: (longitude: number, latitude: number) => longitude - 5 * latitude,
  } as const;
  const jobs: unknown[] = [];
  const createWorker = () => {
    const worker = new NodeWorker();
    const post = worker.postMessage.bind(worker);
    worker.postMessage = (message) => {
      jobs.push(structuredClone(message));
      post(message);
    };
    return worker;
  };
  const threaded = await open(tiles, { ...options, createWorker, workerCount: 2 });
  const local = await open(tiles, { ...options, workerCount: 0 });
  const [a, b] = [await mesh(threaded), await mesh(local)];
  threaded.destroy();
  expect(jobs).toHaveLength(9);
  expect(a.raw._minimumHeight).toBeLessThan(0);
  expect(a.raw._quantizedVertices).toEqual(b.raw._quantizedVertices);
  expect(a.raw._encodedNormals).toEqual(b.raw._encodedNormals);
  expect([a.raw._minimumHeight, a.raw._maximumHeight]).toEqual([
    b.raw._minimumHeight,
    b.raw._maximumHeight,
  ]);
});

it("raises or lowers the placeholder root to fallbackHeight", async () => {
  const provider = await open(block(hills), { fallbackHeight: -77.51 });
  const { raw, vertices } = await mesh(provider, 0, 0, 0);
  expect(raw._minimumHeight).toBeCloseTo(-77.51, 4);
  expect(worst(vertices.map(({ height }) => Math.abs(height + 77.51)))).toBeLessThan(0.001);
});

it.each([
  { edge: "an interior edge", x: 3000 },
  { edge: "the antimeridian", x: 4095 },
])("matches normals across tiles of different resolution at $edge", async ({ x }) => {
  const [level, y, gridSize] = [12, 1700, 257];
  const field: ElevationField = (u, v) => 4000 + 2000 * Math.sin(2 * Math.PI * 4096 * (u + v));
  const columns = [x - 1, x, x + 1, x + 2].map((column) => column % 4096);
  // Each tile differs from the next one in both directions.
  const tiles = columns.flatMap((column, i) =>
    [-1, 0, 1, 2].map((dy) =>
      terrainTile(level, column, y + dy, field, (i + dy) % 2 === 0 ? 512 : 256),
    ),
  );
  const provider = await open(tiles, { gridSize, stitchEdges: true });
  const [, west, east] = columns as [number, number, number, number];
  const center = await mesh(provider, west, y, level);
  const right = await mesh(provider, east, y, level);
  const below = await mesh(provider, west, y + 1, level);
  const last = gridSize - 1;
  for (let i = 0; i < gridSize; i++) {
    for (const [a, b, other] of [
      [i * gridSize + last, i * gridSize, right],
      [last * gridSize + i, i, below],
    ] as const) {
      expect(degreesBetween(center.normals[a] as never, other.normals[b] as never)).toBeLessThan(
        0.01,
      );
      const heights = [center.vertices[a]?.height, other.vertices[b]?.height] as [number, number];
      expect(Math.abs(heights[0] - heights[1])).toBeLessThan(0.2);
    }
  }
});

it.each([
  [0, 0],
  [0, 500],
  [1, 500],
])(
  "has a finite occlusion point that is always visible at level %i, %i m",
  async (level, height) => {
    const provider = await open(pyramid(1, () => height));
    const { _horizonOcclusionPoint: point } = (await mesh(provider, 0, 0, level)).raw;
    expect([point.x, point.y, point.z].every(Number.isFinite)).toBe(true);
    for (const altitude of [2, 1000, 400_000, 3.6e7, 1e9]) {
      for (let longitude = -180; longitude < 180; longitude += 15) {
        for (let latitude = -90; latitude <= 90; latitude += 15) {
          const camera = Cartesian3.fromDegrees(longitude, latitude, altitude);
          const occluder = new EllipsoidalOccluder(Ellipsoid.WGS84, camera);
          // Cesium takes the point as scaled already, but either way it has to be visible.
          expect(occluder.isScaledSpacePointVisible(point)).toBe(true);
          expect(occluder.isPointVisible(point)).toBe(true);
        }
      }
    }
  },
);

it("works for the largest tiles, whether from the archive or made up", async () => {
  const world = await open(pyramid(1));
  const placeholder = await open(block(hills));
  for (const provider of [world, placeholder]) {
    const { raw, normals } = await mesh(provider, 0, 0, 0);
    expect(normals.every((n) => Math.abs(Cartesian3.magnitude(n) - 1) < 1e-6)).toBe(true);
    expect(raw._boundingSphere.radius).toBeLessThan(1.4e7);
    // Part of the tile is always in view, so it must never be taken to be behind the horizon.
    for (const [x, y, z] of [
      [2e7, 0, 0],
      [-2e7, 0, 0],
      [0, 2e7, 0],
      [0, 0, 2e7],
    ] as const) {
      const occluder = new EllipsoidalOccluder(Ellipsoid.WGS84, new Cartesian3(x, y, z));
      expect(occluder.isScaledSpacePointVisible(raw._horizonOcclusionPoint)).toBe(true);
    }
  }
  // Cesium fills the gap between the root and the archive's first level by upsampling.
  const root = (await mesh(world, 0, 0, 0)).data;
  const child = await root.upsample(scheme, 0, 0, 0, 1, 0, 1);
  expect(child?.wasCreatedByUpsampling()).toBe(true);
  const rectangle = scheme.tileXYToRectangle(1, 0, 1);
  const { longitude, latitude } = new Cartographic(rectangle.west + 1, rectangle.south + 0.5);
  expect(
    Math.abs(
      (child?.interpolateHeight(rectangle, longitude, latitude) ?? 0) -
        (root.interpolateHeight(scheme.tileXYToRectangle(0, 0, 0), longitude, latitude) as number),
    ),
  ).toBeLessThan(150);

  const { raw } = await mesh(placeholder);
  const above = Cartesian3.multiplyByScalar(raw._boundingSphere.center, 2, new Cartesian3());
  const behind = Cartesian3.negate(above, new Cartesian3());
  const visible = [above, behind].map((camera) =>
    new EllipsoidalOccluder(Ellipsoid.WGS84, camera).isScaledSpacePointVisible(
      raw._horizonOcclusionPoint,
    ),
  );
  expect(visible).toEqual([true, false]);
});

it("is sampled by Cesium with the heights of the surface", async () => {
  const { west, south, width, height } = scheme.tileXYToRectangle(X, Y, LEVEL);
  const points = [0.1, 0.37, 0.8].map(
    (f) => new Cartographic(west + f * width, south + (1 - f * f) * height),
  );
  const sampled = await sampleTerrain(await open(block(hills), { gridSize: 257 }), LEVEL, points);
  for (const { longitude, latitude, height: value } of sampled) {
    const u = longitude / CesiumMath.TWO_PI + 0.5;
    const v = 0.5 - Math.asinh(Math.tan(latitude)) / CesiumMath.TWO_PI;
    // Between vertices the mesh is flat, hence the tolerance.
    expect(Math.abs(value - hills(u, v))).toBeLessThan(6);
  }
});

it("encodes normals and finds horizon points exactly like Cesium", () => {
  for (let i = 0; i < 2000; i++) {
    const [z, angle] = [1 - i / 1000, i * 2.4];
    const r = Math.sqrt(1 - z * z);
    const normal = new Cartesian3(r * Math.cos(angle), r * Math.sin(angle), z);
    const { x, y } = AttributeCompression.octEncode(normal, new Cartesian2());
    expect(octEncode(normal)).toEqual([x, y]);
  }
  const occluder = new EllipsoidalOccluder(Ellipsoid.WGS84);
  for (const size of [0.01, 1, 20, 60, 100, 180]) {
    const positions = [-1, 0, 1].flatMap((dx) =>
      [-1, 0, 1].map((dy) =>
        Cartesian3.fromDegrees(60 + (dx * size) / 2, 20 + (dy * size) / 4, 4000 * dx * dy),
      ),
    );
    const center = Cartesian3.fromDegrees(60, 20);
    const own = horizonOcclusionPoint(center, positions);
    const cesium = occluder.computeHorizonCullingPoint(center, positions) as Cartesian3 | undefined;
    expect(own === undefined).toBe(cesium === undefined);
    if (own && cesium) {
      expect(Cartesian3.distance(own, cesium) / Cartesian3.magnitude(cesium)).toBeLessThan(1e-6);
    }
  }
});
