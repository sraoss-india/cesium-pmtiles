/** Converts the 8-bit channels of one opaque pixel to an elevation in metres. */
export type ElevationDecoder = (r: number, g: number, b: number) => number;

/** Built-in encodings that can run inside a Web Worker. */
export type BuiltInElevationEncoding = "terrarium" | "mapbox";

/**
 * How elevations are packed into RGB pixels. A callback cannot be sent to a
 * worker, so custom decoders run on the calling thread (image decoding itself
 * still happens in the worker).
 */
export type ElevationEncoding = BuiltInElevationEncoding | ElevationDecoder;

/** Which elevations are plausible, and what replaces the others. */
export interface ElevationGuards {
  /** Elevations below this (metres) are treated as no-data. */
  minElevation: number;
  /** Elevations above this (metres) are treated as no-data. */
  maxElevation: number;
  /** Height substituted for no-data, out-of-range and non-finite samples. */
  noDataHeight: number;
}

/** From below the deepest ocean trench to above the highest summit. */
export const DEFAULT_ELEVATION_GUARDS: Readonly<ElevationGuards> = {
  minElevation: -12000,
  maxElevation: 10000,
  noDataHeight: 0,
};

/** Terrarium: `(R * 256 + G + B / 256) - 32768`, 1/256 m resolution. */
export function decodeTerrarium(r: number, g: number, b: number): number {
  return r * 256 + g + b / 256 - 32768;
}

/** Mapbox Terrain-RGB: `-10000 + (R * 65536 + G * 256 + B) * 0.1`, 0.1 m resolution. */
export function decodeMapboxTerrainRgb(r: number, g: number, b: number): number {
  return -10000 + (r * 65536 + g * 256 + b) * 0.1;
}

const BUILT_IN_DECODERS: Readonly<Record<BuiltInElevationEncoding, ElevationDecoder>> = {
  terrarium: decodeTerrarium,
  mapbox: decodeMapboxTerrainRgb,
};

/** Looks up the decoder of an encoding, rejecting unknown names from untyped callers. */
export function resolveElevationDecoder(encoding: ElevationEncoding): ElevationDecoder {
  if (typeof encoding === "function") {
    return encoding;
  }
  if (!Object.hasOwn(BUILT_IN_DECODERS, encoding)) {
    const accepted = Object.keys(BUILT_IN_DECODERS).map((name) => `"${name}"`);
    throw new RangeError(
      `Unknown encoding ${JSON.stringify(encoding)}; expected ${accepted.join(", ")} or a function (r, g, b) => metres`,
    );
  }
  return BUILT_IN_DECODERS[encoding];
}

/** Heights are stored as 32-bit floats, where larger numbers become Infinity. */
export function assertFiniteHeight(name: string, height: number): void {
  // Math.fround would turn "" or false into 0.
  if (typeof height !== "number" || !Number.isFinite(Math.fround(height))) {
    throw new RangeError(`${name} must be a finite 32-bit floating point number`);
  }
}

/** Fills in defaults and rejects guards that could let non-finite heights through. */
export function resolveElevationGuards(options: Partial<ElevationGuards> = {}): ElevationGuards {
  const guards: ElevationGuards = {
    minElevation: options.minElevation ?? DEFAULT_ELEVATION_GUARDS.minElevation,
    maxElevation: options.maxElevation ?? DEFAULT_ELEVATION_GUARDS.maxElevation,
    noDataHeight: options.noDataHeight ?? DEFAULT_ELEVATION_GUARDS.noDataHeight,
  };
  for (const [name, value] of Object.entries(guards)) {
    assertFiniteHeight(name, value);
  }
  if (guards.minElevation >= guards.maxElevation) {
    throw new RangeError("minElevation must be less than maxElevation");
  }
  return guards;
}

/**
 * Decodes RGBA pixels to elevations. The result never contains `NaN` or
 * `Infinity`.
 *
 * Pixels that are not fully opaque are no-data: canvas storage is
 * premultiplied, so their colour channels cannot be recovered exactly. Black is
 * no-data in the `"mapbox"` encoding, where it stands for exactly -10000 m; pass
 * `decodeMapboxTerrainRgb` itself as the encoding to keep it.
 */
export function decodeElevations(
  rgba: Uint8Array | Uint8ClampedArray,
  encoding: ElevationEncoding,
  guards: Partial<ElevationGuards> = {},
): Float32Array<ArrayBuffer> {
  return decodeElevationsChecked(rgba, encoding, resolveElevationGuards(guards)).heights;
}

export interface CheckedElevations {
  heights: Float32Array<ArrayBuffer>;
  /** There is data, but not one plausible elevation, which suggests the wrong encoding. */
  allOutOfRange: boolean;
}

/**
 * {@link decodeElevations}, plus a check for a mismatched encoding. The guards are
 * not validated: a `noDataHeight` of `NaN` marks the pixels to fill in later.
 */
export function decodeElevationsChecked(
  rgba: Uint8Array | Uint8ClampedArray,
  encoding: ElevationEncoding,
  { minElevation, maxElevation, noDataHeight }: ElevationGuards,
): CheckedElevations {
  const count = rgba.length >> 2;
  const heights = new Float32Array(count);
  const decode = resolveElevationDecoder(encoding);
  const blackIsNoData = encoding === "mapbox";
  let opaque = 0;
  let valid = 0;
  for (let i = 0, p = 0; i < count; i++, p += 4) {
    let height = noDataHeight;
    const r = rgba[p] as number;
    const g = rgba[p + 1] as number;
    const b = rgba[p + 2] as number;
    if (rgba[p + 3] === 255 && !(blackIsNoData && r === 0 && g === 0 && b === 0)) {
      opaque++;
      const h = decode(r, g, b);
      // NaN fails both comparisons, so it is replaced as well.
      if (h >= minElevation && h <= maxElevation) {
        valid++;
        height = h;
      }
    }
    heights[i] = height;
  }
  return { heights, allOutOfRange: opaque > 0 && valid === 0 };
}
