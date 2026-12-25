import type { RgbaImage } from "./worker-protocol.js";

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const MAX_DIMENSION = 8192;

const IHDR = 0x49484452;
const PLTE = 0x504c5445;
const TRNS = 0x74524e53;
const IDAT = 0x49444154;
const IEND = 0x49454e44;

const CRC_TABLE = /* @__PURE__ */ (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array, start: number, end: number): number {
  let c = 0xffffffff;
  for (let i = start; i < end; i++) {
    c = (CRC_TABLE[(c ^ (bytes[i] as number)) & 0xff] as number) ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export interface PngStructure {
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
  interlaced: boolean;
  palette: Uint8Array | undefined;
  transparency: Uint8Array | undefined;
  imageData: Uint8Array<ArrayBuffer>[];
}

export function isPng(bytes: Uint8Array): boolean {
  return bytes.length >= 8 && SIGNATURE.every((value, i) => bytes[i] === value);
}

/**
 * Walks the chunk list, verifying lengths, checksums and the end marker.
 *
 * A partially decoded file would surface as bogus elevations.
 */
export function parsePng(bytes: Uint8Array<ArrayBuffer>): PngStructure {
  if (!isPng(bytes)) {
    throw new Error("Not a PNG image");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let png: PngStructure | undefined;
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset);
    const type = view.getUint32(offset + 4);
    const start = offset + 8;
    const end = start + length;
    if (end + 4 > bytes.length) {
      break;
    }
    if (crc32(bytes, offset + 4, end) !== view.getUint32(end)) {
      throw new Error("Corrupt PNG: checksum mismatch");
    }
    if (type === IHDR) {
      if (length !== 13 || png) {
        throw new Error("Corrupt PNG: invalid header");
      }
      png = {
        width: view.getUint32(start),
        height: view.getUint32(start + 4),
        bitDepth: view.getUint8(start + 8),
        colorType: view.getUint8(start + 9),
        interlaced: view.getUint8(start + 12) !== 0,
        palette: undefined,
        transparency: undefined,
        imageData: [],
      };
      if (
        png.width === 0 ||
        png.height === 0 ||
        png.width > MAX_DIMENSION ||
        png.height > MAX_DIMENSION
      ) {
        throw new Error(`Unsupported PNG dimensions ${png.width}x${png.height}`);
      }
    } else if (!png) {
      throw new Error("Corrupt PNG: missing header");
    } else if (type === PLTE) {
      png.palette = bytes.subarray(start, end);
    } else if (type === TRNS) {
      png.transparency = bytes.subarray(start, end);
    } else if (type === IDAT) {
      png.imageData.push(bytes.subarray(start, end));
    } else if (type === IEND) {
      if (png.imageData.length === 0) {
        throw new Error("Corrupt PNG: no image data");
      }
      return png;
    }
    offset = end + 4;
  }
  throw new Error("Corrupt PNG: unexpected end of data");
}

/** Inflates into a buffer of known size, so malformed input cannot over-allocate. */
async function inflate(
  parts: Uint8Array<ArrayBuffer>[],
  expected: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new DecompressionStream("deflate");
  const writer = stream.writable.getWriter();
  const written = (async () => {
    for (const part of parts) {
      await writer.write(part);
    }
    await writer.close();
  })();
  // The read side reports the same failure; avoid an unhandled rejection here.
  written.catch(() => {});

  const out = new Uint8Array(expected);
  const reader = stream.readable.getReader();
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    if (length + value.length > expected) {
      reader.cancel().catch(() => {});
      throw new Error("Corrupt PNG: too much image data");
    }
    out.set(value, length);
    length += value.length;
  }
  if (length !== expected) {
    throw new Error("Corrupt PNG: too little image data");
  }
  return out;
}

/** Reverses scanline filters in place, leaving filter bytes where they are. */
function unfilter(data: Uint8Array, rowBytes: number, height: number, bpp: number): void {
  const stride = rowBytes + 1;
  for (let y = 0; y < height; y++) {
    const start = y * stride + 1;
    const end = start + rowBytes;
    const filter = data[start - 1] as number;
    const hasUp = y > 0;
    switch (filter) {
      case 0:
        break;
      case 1:
        for (let i = start + bpp; i < end; i++) {
          data[i] = (data[i] as number) + (data[i - bpp] as number);
        }
        break;
      case 2:
        if (hasUp) {
          for (let i = start; i < end; i++) {
            data[i] = (data[i] as number) + (data[i - stride] as number);
          }
        }
        break;
      case 3:
        for (let i = start; i < end; i++) {
          const left = i - start >= bpp ? (data[i - bpp] as number) : 0;
          const up = hasUp ? (data[i - stride] as number) : 0;
          data[i] = (data[i] as number) + ((left + up) >> 1);
        }
        break;
      case 4:
        for (let i = start; i < end; i++) {
          const inRow = i - start >= bpp;
          const a = inRow ? (data[i - bpp] as number) : 0;
          const b = hasUp ? (data[i - stride] as number) : 0;
          const c = inRow && hasUp ? (data[i - stride - bpp] as number) : 0;
          const pa = Math.abs(b - c);
          const pb = Math.abs(a - c);
          const pc = Math.abs(a + b - 2 * c);
          data[i] = (data[i] as number) + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
        }
        break;
      default:
        throw new Error("Corrupt PNG: unknown filter");
    }
  }
}

const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

/**
 * Dependency-free PNG decoder. Unlike a canvas, it returns the exact pixels in any browser.
 * Supports every non-interlaced colour type at up to 8 bits per channel.
 */
export async function decodePng(bytes: Uint8Array<ArrayBuffer>): Promise<RgbaImage> {
  const png = parsePng(bytes);
  const { width, height, bitDepth, colorType, palette, transparency } = png;
  const channels = CHANNELS[colorType];
  const validDepth =
    bitDepth === 8 ||
    ((colorType === 0 || colorType === 3) && (bitDepth === 1 || bitDepth === 2 || bitDepth === 4));
  if (channels === undefined || !validDepth || png.interlaced) {
    throw new Error("Unsupported PNG: interlaced, 16-bit, or unknown colour type");
  }
  if (colorType === 3 && !palette) {
    throw new Error("Corrupt PNG: missing palette");
  }

  const rowBytes = Math.ceil((width * channels * bitDepth) / 8);
  const raw = await inflate(png.imageData, (rowBytes + 1) * height);
  unfilter(raw, rowBytes, height, Math.max(1, (channels * bitDepth) >> 3));

  const out = new Uint8ClampedArray(width * height * 4);
  // Colour-key transparency for greyscale and RGB images (16-bit big-endian samples).
  const key =
    transparency && colorType === 0
      ? [transparency[1]]
      : transparency && colorType === 2
        ? [transparency[1], transparency[3], transparency[5]]
        : undefined;
  const mask = (1 << bitDepth) - 1;
  const greyScale = 255 / mask;

  let o = 0;
  for (let y = 0; y < height; y++) {
    let p = y * (rowBytes + 1) + 1;
    if (colorType === 2) {
      for (let x = 0; x < width; x++, p += 3, o += 4) {
        const r = raw[p] as number;
        const g = raw[p + 1] as number;
        const b = raw[p + 2] as number;
        out[o] = r;
        out[o + 1] = g;
        out[o + 2] = b;
        out[o + 3] = key && r === key[0] && g === key[1] && b === key[2] ? 0 : 255;
      }
    } else if (colorType === 6) {
      out.set(raw.subarray(p, p + rowBytes), o);
      o += rowBytes;
    } else if (colorType === 4) {
      for (let x = 0; x < width; x++, p += 2, o += 4) {
        out.fill(raw[p] as number, o, o + 3);
        out[o + 3] = raw[p + 1] as number;
      }
    } else {
      for (let x = 0; x < width; x++, o += 4) {
        const bit = x * bitDepth;
        const sample = ((raw[p + (bit >> 3)] as number) >> (8 - bitDepth - (bit & 7))) & mask;
        if (colorType === 3) {
          const colours = palette as Uint8Array;
          if (sample * 3 + 2 >= colours.length) {
            throw new Error("Corrupt PNG: palette index out of range");
          }
          out[o] = colours[sample * 3] as number;
          out[o + 1] = colours[sample * 3 + 1] as number;
          out[o + 2] = colours[sample * 3 + 2] as number;
          out[o + 3] = transparency?.[sample] ?? 255;
        } else {
          out.fill(sample * greyScale, o, o + 3);
          out[o + 3] = key && sample === key[0] ? 0 : 255;
        }
      }
    }
  }
  return { data: out, width, height };
}
