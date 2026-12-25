/**
 * Deterministic PNG and PMTiles v3 writers for tests. Deliberately independent
 * of the library sources, so that encoding and decoding cannot share a bug.
 */
import { crc32, deflateSync, gzipSync } from "node:zlib";

export type Rgba = readonly [number, number, number, number?];
export type PixelFunction = (column: number, row: number) => Rgba;

function pngChunk(type: string, data: Uint8Array): Buffer {
  const chunk = Buffer.alloc(data.length + 12);
  chunk.writeUInt32BE(data.length, 0);
  chunk.write(type, 4, "latin1");
  chunk.set(data, 8);
  chunk.writeUInt32BE(crc32(chunk.subarray(4, data.length + 8)), data.length + 8);
  return chunk;
}

export interface PngOptions {
  /** Raw scanlines to encode instead of 8-bit RGB(A) pixels. */
  raw?: { colorType: number; bitDepth: number; rows: Uint8Array[] };
  palette?: number[];
  transparency?: number[];
  alpha?: boolean;
  interlaced?: boolean;
}

/** Encodes a PNG, cycling through all five scanline filters. */
export function encodePng(
  width: number,
  height: number,
  pixel: PixelFunction,
  options: PngOptions = {},
): Uint8Array<ArrayBuffer> {
  const channels = options.alpha ? 4 : 3;
  const colorType = options.raw?.colorType ?? (options.alpha ? 6 : 2);
  const bitDepth = options.raw?.bitDepth ?? 8;
  const rows =
    options.raw?.rows ??
    Array.from({ length: height }, (_, y) => {
      const row = new Uint8Array(width * channels);
      for (let x = 0; x < width; x++) {
        const [r, g, b, a = 255] = pixel(x, y);
        row.set(options.alpha ? [r, g, b, a] : [r, g, b], x * channels);
      }
      return row;
    });
  const samples = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType] ?? 1;
  const bpp = Math.max(1, (samples * bitDepth) >> 3);

  const filtered = rows.map((row, y) => {
    const filter = y % 5;
    const up = rows[y - 1];
    const out = Buffer.alloc(row.length + 1);
    out[0] = filter;
    for (let i = 0; i < row.length; i++) {
      const a = row[i - bpp] ?? 0;
      const b = up?.[i] ?? 0;
      const c = i >= bpp ? (up?.[i - bpp] ?? 0) : 0;
      const p = a + b - c;
      const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
      const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      const prediction = [0, a, b, (a + b) >> 1, paeth][filter] as number;
      out[i + 1] = ((row[i] as number) - prediction) & 0xff;
    }
    return out;
  });

  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([bitDepth, colorType, 0, 0, options.interlaced ? 1 : 0], 8);
  const compressed = deflateSync(Buffer.concat(filtered));
  const middle = compressed.length >> 1;
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      pngChunk("IHDR", header),
      ...(options.palette ? [pngChunk("PLTE", Uint8Array.from(options.palette))] : []),
      ...(options.transparency ? [pngChunk("tRNS", Uint8Array.from(options.transparency))] : []),
      // Split, because real encoders emit several IDAT chunks.
      pngChunk("IDAT", compressed.subarray(0, middle)),
      pngChunk("IDAT", compressed.subarray(middle)),
      pngChunk("IEND", new Uint8Array()),
    ]),
  );
}

export function terrariumPixel(elevation: number): Rgba {
  const value = Math.round((elevation + 32768) * 256);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

export function mapboxPixel(elevation: number): Rgba {
  const value = Math.round((elevation + 10000) * 10);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

export interface TileEntry {
  z: number;
  x: number;
  y: number;
  data: Uint8Array;
}

export interface ArchiveOptions {
  /** 1 MVT, 2 PNG, 3 JPEG, 4 WebP. Defaults to PNG. */
  tileType?: number;
  minZoom?: number;
  maxZoom?: number;
  /** West, south, east, north in degrees. Defaults to the whole world. */
  bounds?: [number, number, number, number];
  metadata?: Record<string, unknown>;
  /** Gzip the directories, metadata and tiles. */
  gzip?: boolean;
  /** Put tile entries into leaf directories of this many entries. */
  leafSize?: number;
}

/** Hilbert-curve tile ID, from the PMTiles v3 specification. */
function tileId(z: number, x: number, y: number): number {
  let id = (4 ** z - 1) / 3;
  let [tx, ty] = [x, y];
  for (let s = 2 ** (z - 1); s >= 1; s /= 2) {
    const rx = (tx & s) > 0 ? 1 : 0;
    const ry = (ty & s) > 0 ? 1 : 0;
    id += s * s * ((3 * rx) ^ ry);
    if (ry === 0) {
      if (rx === 1) {
        tx = s - 1 - (tx & (s - 1));
        ty = s - 1 - (ty & (s - 1));
      }
      [tx, ty] = [ty, tx];
    }
  }
  return id;
}

interface DirectoryEntry {
  id: number;
  offset: number;
  length: number;
  runLength: number;
}

function encodeDirectory(entries: DirectoryEntry[]): Buffer {
  const bytes: number[] = [];
  const varint = (value: number) => {
    let rest = value;
    while (rest >= 0x80) {
      bytes.push((rest % 0x80) | 0x80);
      rest = Math.floor(rest / 0x80);
    }
    bytes.push(rest);
  };
  varint(entries.length);
  entries.forEach((entry, i) => {
    varint(entry.id - (entries[i - 1]?.id ?? 0));
  });
  for (const entry of entries) varint(entry.runLength);
  for (const entry of entries) varint(entry.length);
  for (const entry of entries) varint(entry.offset + 1);
  return Buffer.from(bytes);
}

/** Writes a complete, clustered PMTiles v3 archive. */
export function buildArchive(
  tiles: TileEntry[],
  options: ArchiveOptions = {},
): Uint8Array<ArrayBuffer> {
  const compress = (data: Uint8Array) => (options.gzip ? gzipSync(data) : Buffer.from(data));
  const sorted = tiles
    .map((tile) => ({ id: tileId(tile.z, tile.x, tile.y), data: compress(tile.data) }))
    .sort((a, b) => a.id - b.id);
  let tileBytes = 0;
  const entries = sorted.map(({ id, data }): DirectoryEntry => {
    const entry = { id, offset: tileBytes, length: data.length, runLength: 1 };
    tileBytes += data.length;
    return entry;
  });

  let rootEntries = entries;
  const leaves: Buffer[] = [];
  if (options.leafSize) {
    rootEntries = [];
    let offset = 0;
    for (let i = 0; i < entries.length; i += options.leafSize) {
      const group = entries.slice(i, i + options.leafSize);
      const leaf = compress(encodeDirectory(group));
      leaves.push(leaf);
      rootEntries.push({
        id: (group[0] as DirectoryEntry).id,
        offset,
        length: leaf.length,
        runLength: 0,
      });
      offset += leaf.length;
    }
  }

  const root = compress(encodeDirectory(rootEntries));
  const metadata = compress(Buffer.from(JSON.stringify(options.metadata ?? {})));
  const leafData = Buffer.concat(leaves);
  const zooms = tiles.map(({ z }) => z);
  const [west, south, east, north] = options.bounds ?? [-180, -85.0511287, 180, 85.0511287];

  const header = Buffer.alloc(127);
  header.write("PMTiles", 0, "latin1");
  header[7] = 3;
  let position = header.length;
  [root, metadata, leafData, { length: tileBytes }].forEach(({ length }, i) => {
    header.writeBigUInt64LE(BigInt(position), 8 + i * 16);
    header.writeBigUInt64LE(BigInt(length), 16 + i * 16);
    position += length;
  });
  for (const offset of [72, 80, 88]) {
    header.writeBigUInt64LE(BigInt(tiles.length), offset);
  }
  const compression = options.gzip ? 2 : 1;
  header.set([1, compression, compression, options.tileType ?? 2], 96);
  header[100] = options.minZoom ?? Math.min(...zooms);
  header[101] = options.maxZoom ?? Math.max(...zooms);
  [west, south, east, north].forEach((degrees, i) => {
    header.writeInt32LE(Math.round(degrees * 1e7), 102 + i * 4);
  });
  header[118] = header[100] as number;

  return new Uint8Array(
    Buffer.concat([header, root, metadata, leafData, ...sorted.map(({ data }) => data)]),
  );
}
