import { describe, expect, it } from "vitest";
import {
  DEFAULT_ELEVATION_GUARDS,
  decodeElevations,
  decodeElevationsChecked,
  decodeMapboxTerrainRgb,
  decodeTerrarium,
  resolveElevationDecoder,
  resolveElevationGuards,
} from "../src/encoding.js";
import { decodePng, parsePng } from "../src/png.js";
import { encodePng, mapboxPixel, type Rgba, terrariumPixel } from "./fixtures/archive.js";

const ELEVATIONS = [-9999.9, -430.5, -100, -0.1, 0, 0.1, 12.34, 1000.123, 8848, 8848.86];

const rgba = (...pixels: Rgba[]) =>
  Uint8Array.from(pixels.flatMap(([r, g, b, a = 255]) => [r, g, b, a]));

describe("elevation encodings", () => {
  it("decodes documented reference pixels exactly", () => {
    expect(decodeTerrarium(128, 0, 0)).toBe(0);
    expect(decodeTerrarium(127, 156, 0)).toBe(-100);
    expect(decodeTerrarium(162, 144, 128)).toBe(8848.5);
    expect(decodeMapboxTerrainRgb(1, 134, 160)).toBe(0);
    expect(decodeMapboxTerrainRgb(0, 0, 0)).toBe(-10000);
  });

  it.each([
    ["terrarium", terrariumPixel, 0.004],
    ["mapbox", mapboxPixel, 0.1],
  ] as const)("round-trips %s elevations", (encoding, pack, tolerance) => {
    const heights = decodeElevations(
      rgba(...ELEVATIONS.map(pack)),
      encoding,
      DEFAULT_ELEVATION_GUARDS,
    );
    ELEVATIONS.forEach((elevation, i) => {
      expect(Math.abs((heights[i] as number) - elevation)).toBeLessThanOrEqual(tolerance);
    });
  });

  it("replaces out-of-range, transparent and non-finite samples", () => {
    const guards = resolveElevationGuards({ noDataHeight: -1 });
    const pixels = rgba([0, 0, 0], [255, 255, 255], [128, 5, 0, 0], [128, 5, 0, 254], [128, 5, 0]);
    expect([...decodeElevations(pixels, "terrarium", guards)]).toEqual([-1, -1, -1, -1, 5]);
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect([...decodeElevations(rgba([1, 2, 3]), () => bad, guards)]).toEqual([-1]);
    }
  });

  it("treats 0 m as an elevation, not as no-data", () => {
    const guards = { noDataHeight: -77 };
    for (const [encoding, pack] of [
      ["terrarium", terrariumPixel],
      ["mapbox", mapboxPixel],
    ] as const) {
      const pixels = rgba(pack(0), [1, 2, 3, 0]);
      expect([...decodeElevations(pixels, encoding, guards)]).toEqual([0, -77]);
    }
  });

  it("treats black as no-data in the mapbox encoding, and nothing close to it", () => {
    const pixels = rgba([0, 0, 0], [0, 0, 1], [0, 1, 0]);
    const guards = { noDataHeight: -77 };
    const heights = [...decodeElevations(pixels, "mapbox", guards)];
    [-77, -9999.9, -9974.4].forEach((expected, i) => {
      expect(heights[i]).toBeCloseTo(expected, 2);
    });
    // The decoder itself, as a custom encoding, has no such exception.
    expect(decodeElevations(pixels, decodeMapboxTerrainRgb, guards)[0]).toBe(-10000);
  });

  it("notices when no opaque pixel is plausible", () => {
    const suspicious = (encoding: "terrarium" | "mapbox", ...pixels: Rgba[]) =>
      decodeElevationsChecked(rgba(...pixels), encoding, DEFAULT_ELEVATION_GUARDS).allOutOfRange;
    const heights = [0, 500, 8848];
    expect(suspicious("mapbox", ...heights.map(terrariumPixel))).toBe(true);
    expect(suspicious("terrarium", ...heights.map(mapboxPixel))).toBe(true);
    expect(suspicious("terrarium", ...heights.map(terrariumPixel))).toBe(false);
    expect(suspicious("mapbox", ...heights.map(mapboxPixel))).toBe(false);
    // One good pixel among no-data, or nothing but transparency, is normal.
    expect(suspicious("terrarium", [0, 0, 0], terrariumPixel(5))).toBe(false);
    expect(suspicious("terrarium", [0, 0, 0, 0])).toBe(false);
    expect(suspicious("mapbox", [0, 0, 0])).toBe(false);
  });

  it("rejects unknown encodings, listing the accepted ones", () => {
    for (const name of ["terrain-rgb", "Terrarium", "constructor", "", null, 7]) {
      const decode = () => resolveElevationDecoder(name as "mapbox");
      expect(decode).toThrow(RangeError);
      expect(decode).toThrow(/"terrarium", "mapbox" or a function/);
    }
    expect(resolveElevationDecoder("mapbox")).toBe(decodeMapboxTerrainRgb);
  });

  it("supports custom decoders and custom limits", () => {
    const guards = resolveElevationGuards({ minElevation: 0, maxElevation: 100 });
    const heights = decodeElevations(rgba([50, 0, 0], [101, 0, 0]), (r) => r, guards);
    expect([...heights]).toEqual([50, 0]);
  });

  it("stays finite at the limits of 32-bit floats", () => {
    const limit = 3.4028234663852886e38;
    const guards = { minElevation: -limit, maxElevation: limit, noDataHeight: 1 };
    for (const [value, expected] of [
      [limit, limit],
      [-limit, -limit],
      [1e39, 1],
      [-1e39, 1],
    ] as const) {
      expect([...decodeElevations(rgba([0, 0, 0]), () => value, guards)]).toEqual([expected]);
    }
  });

  it("rejects guards that could leak non-finite heights", () => {
    expect(() => resolveElevationGuards({ noDataHeight: Number.NaN })).toThrow(RangeError);
    expect(() => resolveElevationGuards({ noDataHeight: "0" as never })).toThrow(RangeError);
    // Finite as a double, but Infinity once stored in a Float32Array.
    for (const name of ["noDataHeight", "minElevation", "maxElevation"] as const) {
      for (const value of [1e40, -1e40]) {
        expect(() => resolveElevationGuards({ [name]: value })).toThrow(RangeError);
        expect(() => decodeElevations(rgba([1, 2, 3]), "mapbox", { [name]: value })).toThrow(
          RangeError,
        );
      }
    }
    expect(() => resolveElevationGuards({ minElevation: 5, maxElevation: 5 })).toThrow(RangeError);
  });
});

describe("built-in PNG decoder", () => {
  const noise = (column: number, row: number): Rgba => [
    (column * 37 + row * 11) & 255,
    (column * row) & 255,
    (column ^ row) & 255,
    (column * 5) & 255,
  ];

  it.each([false, true])("decodes all scanline filters (alpha: %s)", async (alpha) => {
    const { data, width, height } = await decodePng(encodePng(33, 21, noise, { alpha }));
    expect([width, height]).toEqual([33, 21]);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const [r, g, b, a] = noise(x, y);
        const at = (y * width + x) * 4;
        expect([...data.subarray(at, at + 4)]).toEqual([r, g, b, alpha ? a : 255]);
      }
    }
  });

  it("decodes greyscale, grey-alpha and palette images", async () => {
    const decode = async (options: Parameters<typeof encodePng>[3], width: number) => [
      ...(await decodePng(encodePng(width, 1, () => [0, 0, 0], options))).data,
    ];
    expect(
      await decode({ raw: { colorType: 0, bitDepth: 4, rows: [Uint8Array.of(0x0f, 0x80)] } }, 3),
    ).toEqual([0, 0, 0, 255, 255, 255, 255, 255, 136, 136, 136, 255]);
    expect(
      await decode({ raw: { colorType: 4, bitDepth: 8, rows: [Uint8Array.of(9, 200)] } }, 1),
    ).toEqual([9, 9, 9, 200]);
    expect(
      await decode(
        {
          raw: { colorType: 3, bitDepth: 1, rows: [Uint8Array.of(0b01000000)] },
          palette: [1, 2, 3, 4, 5, 6],
          transparency: [0],
        },
        2,
      ),
    ).toEqual([1, 2, 3, 0, 4, 5, 6, 255]);
  });

  it("rejects truncated files at every length", async () => {
    const png = encodePng(4, 4, noise);
    for (let length = 0; length < png.length; length++) {
      expect(() => parsePng(png.slice(0, length))).toThrow();
    }
  });

  it("rejects a flipped bit anywhere after the signature", () => {
    const png = encodePng(4, 4, noise);
    for (let i = 8; i < png.length; i++) {
      const corrupt = png.slice();
      corrupt[i] = (corrupt[i] as number) ^ 1;
      expect(() => parsePng(corrupt)).toThrow();
    }
  });

  it("rejects image data that does not match the header, and unsupported variants", async () => {
    const rows = [new Uint8Array(12)];
    const raw = { colorType: 2, bitDepth: 8, rows };
    const reject = (width: number, height: number, options: Parameters<typeof encodePng>[3]) =>
      expect(decodePng(encodePng(width, height, noise, options))).rejects;
    await reject(4, 2, { raw }).toThrow("too little");
    await reject(3, 1, { raw }).toThrow("too much");
    await reject(4, 1, { raw, interlaced: true }).toThrow("Unsupported");
    await reject(2, 1, { raw: { ...raw, bitDepth: 16 } }).toThrow("Unsupported");
  });
});
