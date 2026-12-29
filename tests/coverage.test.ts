import { Math as CesiumMath, Rectangle, WebMercatorTilingScheme } from "cesium";
import type { Header } from "pmtiles";
import { describe, expect, it } from "vitest";
import { ArchiveCoverage } from "../src/coverage.js";

function header(bounds: [number, number, number, number]): Header {
  const [minLon, minLat, maxLon, maxLat] = bounds;
  return {
    specVersion: 3,
    rootDirectoryOffset: 0,
    rootDirectoryLength: 0,
    jsonMetadataOffset: 0,
    jsonMetadataLength: 0,
    leafDirectoryOffset: 0,
    leafDirectoryLength: 0,
    tileDataOffset: 0,
    tileDataLength: 0,
    numAddressedTiles: 0,
    numTileEntries: 0,
    numTileContents: 0,
    clustered: true,
    internalCompression: 1,
    tileCompression: 1,
    tileType: 2,
    minZoom: 0,
    maxZoom: 14,
    minLon,
    minLat,
    maxLon,
    maxLat,
    centerZoom: 0,
    centerLon: 0,
    centerLat: 0,
  };
}

describe("ArchiveCoverage", () => {
  it.each<[string, [number, number, number, number]]>([
    ["full world ±90°", [-180, -90, 180, 90]],
    [
      "exact Mercator overshoot ±85.0511287798066°",
      [-180, -85.0511287798066, 180, 85.0511287798066],
    ],
    ["unspecified [0, 0, 0, 0]", [0, 0, 0, 0]],
    ["antimeridian crossing", [170, -90, -170, 90]],
  ])("clamps %s within WebMercatorTilingScheme.rectangle (0-ULP parity)", (_name, bounds) => {
    const scheme = new WebMercatorTilingScheme();
    const coverage = new ArchiveCoverage(header(bounds), scheme);
    expect(coverage.tilingScheme).toBe(scheme);
    const max = scheme.rectangle;
    const rect = coverage.rectangle;
    expect(rect.west).toBeGreaterThanOrEqual(max.west);
    expect(rect.east).toBeLessThanOrEqual(max.east);
    expect(rect.south).toBeGreaterThanOrEqual(max.south);
    expect(rect.north).toBeLessThanOrEqual(max.north);
    for (const corner of [
      Rectangle.southwest(rect),
      Rectangle.southeast(rect),
      Rectangle.northwest(rect),
      Rectangle.northeast(rect),
    ]) {
      expect(scheme.positionToTileXY(corner, 14)).toBeDefined();
    }
    for (const level of [0, 1, 2, 5, 10, 14]) {
      const last = 2 ** level - 1;
      for (const range of coverage.rangesAtLevel(level)) {
        expect(range.startX).toBeGreaterThanOrEqual(0);
        expect(range.startX).toBeLessThanOrEqual(range.endX);
        expect(range.endX).toBeLessThanOrEqual(last);
        expect(range.startY).toBeGreaterThanOrEqual(0);
        expect(range.startY).toBeLessThanOrEqual(range.endY);
        expect(range.endY).toBeLessThanOrEqual(last);
      }
    }
  });

  it("matches tilingScheme.rectangle bit-for-bit for full-world and unspecified bounds", () => {
    const scheme = new WebMercatorTilingScheme();
    for (const bounds of [
      [-180, -90, 180, 90],
      [0, 0, 0, 0],
    ] as [number, number, number, number][]) {
      const coverage = new ArchiveCoverage(header(bounds), scheme);
      expect(coverage.rectangle).toEqual(scheme.rectangle);
      expect(Object.is(coverage.rectangle.west, scheme.rectangle.west)).toBe(true);
      expect(Object.is(coverage.rectangle.south, scheme.rectangle.south)).toBe(true);
      expect(Object.is(coverage.rectangle.east, scheme.rectangle.east)).toBe(true);
      expect(Object.is(coverage.rectangle.north, scheme.rectangle.north)).toBe(true);
    }
  });

  it("preserves antimeridian-crossing bounds and skips zero-width half-spans", () => {
    const crossing = new ArchiveCoverage(header([170, -90, -170, 90]));
    expect(crossing.rectangle.west).toBe(CesiumMath.toRadians(170));
    expect(crossing.rectangle.east).toBe(CesiumMath.toRadians(-170));
    expect(crossing.rangesAtLevel(4)).toHaveLength(2);

    const westOnly = new ArchiveCoverage(header([180, -10, -170, 10]));
    expect(westOnly.rangesAtLevel(4)).toEqual([{ startX: 0, endX: 0, startY: 7, endY: 8 }]);

    const eastOnly = new ArchiveCoverage(header([170, -10, -180, 10]));
    expect(eastOnly.rangesAtLevel(4)).toEqual([{ startX: 15, endX: 15, startY: 7, endY: 8 }]);
  });

  it("does not bleed across exact tile boundaries or fail on tiny sub-2e-7° spans", () => {
    const westernHemisphere = new ArchiveCoverage(header([-180, -85, 0, 85]));
    expect(westernHemisphere.rangesAtLevel(1)).toEqual([
      { startX: 0, endX: 0, startY: 0, endY: 1 },
    ]);

    // Quantized z=11 0/0 east edge rounds -179.82421875° up by 0.5e-7° (+float64 rounding).
    const z11Corner = new ArchiveCoverage(header([-180, 85.0359415, -179.8242187, 85.0511288]));
    expect(z11Corner.rangesAtLevel(11)).toEqual([{ startX: 0, endX: 0, startY: 0, endY: 0 }]);

    const tiny = new ArchiveCoverage(header([10, 20, 10 + 1e-7, 20 + 1e-7]));
    const [range] = tiny.rangesAtLevel(14);
    expect(range).toBeDefined();
    expect(range?.startX).toBe(range?.endX);
    expect(range?.startY).toBe(range?.endY);
  });

  it("includes edge tiles within one PMTiles E7 quantization step", () => {
    const polarEdge = new ArchiveCoverage(header([9.99, 81.99, 10.01, 82.0000005]));
    expect(polarEdge.intersects(8854641, 1285119, 24)).toBe(true);

    const primeMeridian = new ArchiveCoverage(header([-0.0000001, 80, 1, 81]));
    expect(primeMeridian.intersects(8388607, 1745774, 24)).toBe(true);

    const originCross = new ArchiveCoverage(header([-0.0000001, -0.0000001, 0.0000001, 0.0000001]));
    expect(originCross.rangesAtLevel(1)).toEqual([{ startX: 0, endX: 1, startY: 0, endY: 1 }]);
  });

  it.each<[string, [number, number, number, number]]>([
    ["north polar only", [-180, 86, 180, 90]],
    ["south polar only", [-180, -90, 180, -86]],
    ["zero-width wrap [180, -90, -180, 90]", [180, -90, -180, 90]],
    ["equal non-zero longitudes", [10, -10, 10, 10]],
    ["equal latitudes", [-10, 20, 10, 20]],
  ])("rejects degenerate %s bounds", (_name, bounds) => {
    expect(() => new ArchiveCoverage(header(bounds))).toThrow("Invalid PMTiles header");
  });
});
