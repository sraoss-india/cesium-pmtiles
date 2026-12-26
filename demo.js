// @sraoss-india/cesium-pmtiles, MIT licence. See THIRD_PARTY_LICENSES.txt.

// examples/demo.js
import {
  DARK_THEME,
  LIGHT_THEME,
  PMTilesImageryProvider,
  PMTilesTerrainProvider
} from "@sraoss-india/cesium-pmtiles";
import * as Cesium from "cesium";

// examples/stats.js
var element = (id) => document.getElementById(id);
var stats = {
  requests: 0,
  bytes: 0,
  map: { tiles: 0, network: [], queued: [], work: [] },
  terrain: { tiles: 0, network: [], queued: [], work: [] }
};
var MAX_SAMPLES = 50;
function record(samples, duration) {
  samples.push(duration);
  if (samples.length > MAX_SAMPLES) {
    samples.shift();
  }
}
function timedWorkers(url, times) {
  return () => {
    const worker = new Worker(url);
    const post = worker.postMessage.bind(worker);
    let start2;
    worker.postMessage = (message) => {
      start2 = performance.now();
      post(message);
    };
    worker.addEventListener("message", ({ data }) => {
      if (data.type === "done") {
        record(times.work, performance.now() - start2);
      }
    });
    return worker;
  };
}
function countTiles(provider, method, times) {
  const original = provider[method].bind(provider);
  provider[method] = (...args) => {
    const result = original(...args);
    result?.then(
      (tile) => {
        times.tiles += tile ? 1 : 0;
      },
      () => {
      }
    );
    return result;
  };
  return provider;
}
function median(times) {
  const sorted = times.toSorted((a, b) => a - b);
  return sorted.length ? `${sorted[sorted.length >> 1].toFixed(0)} ms` : "\u2013";
}
function showStats(urls) {
  const nativeFetch = window.fetch;
  window.fetch = async (input, init) => {
    const response = await nativeFetch(input, init);
    if (response.status === 206) {
      stats.requests++;
      stats.bytes += Number(response.headers.get("Content-Length"));
    }
    return response;
  };
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      const times = { [urls.map]: stats.map, [urls.terrain]: stats.terrain }[entry.name];
      if (times) {
        record(times.network, entry.duration);
        if (entry.requestStart > 0) {
          record(times.queued, entry.requestStart - entry.startTime);
        }
      }
    }
  }).observe({ type: "resource" });
  setInterval(() => {
    element("requests").textContent = `${stats.requests} \xB7 ${(stats.bytes / 1e6).toFixed(1)} MB`;
    for (const name of ["map", "terrain"]) {
      const { tiles, network, queued, work } = stats[name];
      element(`${name}-tiles`).textContent = String(tiles);
      element(`${name}-network`).textContent = median(network);
      element(`${name}-queued`).textContent = median(queued);
      element(`${name}-work`).textContent = median(work);
    }
  }, 500);
}

// node_modules/pbf/index.js
var SHIFT_LEFT_32 = (1 << 16) * (1 << 16);
var SHIFT_RIGHT_32 = 1 / SHIFT_LEFT_32;
var utf8TextDecoder = new TextDecoder();
var PBF_VARINT = 0;
var PBF_FIXED64 = 1;
var PBF_BYTES = 2;
var PBF_FIXED32 = 5;
var PbfWriter = class {
  /**
   * @param {Uint8Array | ArrayBuffer} [buf]
   */
  constructor(buf = new Uint8Array(16)) {
    this.buf = ArrayBuffer.isView(buf) ? buf : new Uint8Array(buf);
    this.dataView = new DataView(this.buf.buffer, this.buf.byteOffset, this.buf.byteLength);
    this.pos = 0;
    this.length = this.buf.length;
  }
  /**
   * @param {number} tag
   * @param {number} type
   */
  writeTag(tag, type) {
    this.writeVarint(tag << 3 | type);
  }
  /** @param {number} min */
  realloc(min) {
    let length = this.length || 16;
    while (length < this.pos + min) length *= 2;
    if (length !== this.length) {
      const buf = new Uint8Array(length);
      buf.set(this.buf);
      this.buf = buf;
      this.dataView = new DataView(buf.buffer);
      this.length = length;
    }
  }
  finish() {
    this.length = this.pos;
    this.pos = 0;
    return this.buf.subarray(0, this.length);
  }
  /** @param {number} val */
  writeFixed32(val) {
    this.realloc(4);
    this.dataView.setInt32(this.pos, val, true);
    this.pos += 4;
  }
  /** @param {number} val */
  writeSFixed32(val) {
    this.realloc(4);
    this.dataView.setInt32(this.pos, val, true);
    this.pos += 4;
  }
  /** @param {number} val */
  writeFixed64(val) {
    this.realloc(8);
    this.dataView.setInt32(this.pos, val & -1, true);
    this.dataView.setInt32(this.pos + 4, Math.floor(val * SHIFT_RIGHT_32), true);
    this.pos += 8;
  }
  /** @param {number} val */
  writeSFixed64(val) {
    this.realloc(8);
    this.dataView.setInt32(this.pos, val & -1, true);
    this.dataView.setInt32(this.pos + 4, Math.floor(val * SHIFT_RIGHT_32), true);
    this.pos += 8;
  }
  /** @param {number} val */
  writeVarint(val) {
    val = +val || 0;
    if (val >= 0 && val < 128) {
      if (this.pos >= this.length) this.realloc(1);
      this.buf[this.pos++] = val;
      return;
    }
    if (val > 268435455 || val < 0) {
      writeBigVarint(val, this);
      return;
    }
    this.realloc(4);
    while (val > 127) {
      this.buf[this.pos++] = val & 127 | 128;
      val >>>= 7;
    }
    this.buf[this.pos++] = val;
  }
  /** @param {number} val */
  writeSVarint(val) {
    this.writeVarint(val < 0 ? -val * 2 - 1 : val * 2);
  }
  /** @param {boolean} val */
  writeBoolean(val) {
    this.writeVarint(+val);
  }
  /** @param {string} str */
  writeString(str) {
    str = String(str);
    this.realloc(str.length * 4);
    this.pos++;
    const startPos = this.pos;
    this.pos = writeUtf8(this.buf, str, this.pos);
    const len = this.pos - startPos;
    if (len >= 128) makeRoomForExtraLength(startPos, len, this);
    this.pos = startPos - 1;
    this.writeVarint(len);
    this.pos += len;
  }
  /** @param {number} val */
  writeFloat(val) {
    this.realloc(4);
    this.dataView.setFloat32(this.pos, val, true);
    this.pos += 4;
  }
  /** @param {number} val */
  writeDouble(val) {
    this.realloc(8);
    this.dataView.setFloat64(this.pos, val, true);
    this.pos += 8;
  }
  /** @param {Uint8Array} buffer */
  writeBytes(buffer) {
    const len = buffer.length;
    this.writeVarint(len);
    this.realloc(len);
    this.buf.set(buffer, this.pos);
    this.pos += len;
  }
  /**
   * @template T
   * @param {(obj: T, pbf: PbfWriter) => void} fn
   * @param {T} obj
   */
  writeRawMessage(fn, obj) {
    this.pos++;
    const startPos = this.pos;
    fn(obj, this);
    const len = this.pos - startPos;
    if (len >= 128) makeRoomForExtraLength(startPos, len, this);
    this.pos = startPos - 1;
    this.writeVarint(len);
    this.pos += len;
  }
  /**
   * @template T
   * @param {number} tag
   * @param {(obj: T, pbf: PbfWriter) => void} fn
   * @param {T} obj
   */
  writeMessage(tag, fn, obj) {
    this.writeTag(tag, PBF_BYTES);
    this.writeRawMessage(fn, obj);
  }
  /**
   * @param {number} tag
   * @param {number[]} arr
   */
  writePackedVarint(tag, arr) {
    if (arr.length) this.writeMessage(tag, writePackedVarint, arr);
  }
  /**
   * @param {number} tag
   * @param {number[]} arr
   */
  writePackedSVarint(tag, arr) {
    if (arr.length) this.writeMessage(tag, writePackedSVarint, arr);
  }
  /**
   * @param {number} tag
   * @param {boolean[]} arr
   */
  writePackedBoolean(tag, arr) {
    if (arr.length) this.writeMessage(tag, writePackedBoolean, arr);
  }
  /**
   * @param {number} tag
   * @param {number[]} arr
   */
  writePackedFloat(tag, arr) {
    if (arr.length) this.writeMessage(tag, writePackedFloat, arr);
  }
  /**
   * @param {number} tag
   * @param {number[]} arr
   */
  writePackedDouble(tag, arr) {
    if (arr.length) this.writeMessage(tag, writePackedDouble, arr);
  }
  /**
   * @param {number} tag
   * @param {number[]} arr
   */
  writePackedFixed32(tag, arr) {
    if (arr.length) this.writeMessage(tag, writePackedFixed32, arr);
  }
  /**
   * @param {number} tag
   * @param {number[]} arr
   */
  writePackedSFixed32(tag, arr) {
    if (arr.length) this.writeMessage(tag, writePackedSFixed32, arr);
  }
  /**
   * @param {number} tag
   * @param {number[]} arr
   */
  writePackedFixed64(tag, arr) {
    if (arr.length) this.writeMessage(tag, writePackedFixed64, arr);
  }
  /**
   * @param {number} tag
   * @param {number[]} arr
   */
  writePackedSFixed64(tag, arr) {
    if (arr.length) this.writeMessage(tag, writePackedSFixed64, arr);
  }
  /**
   * @param {number} tag
   * @param {Uint8Array} buffer
   */
  writeBytesField(tag, buffer) {
    this.writeTag(tag, PBF_BYTES);
    this.writeBytes(buffer);
  }
  /**
   * @param {number} tag
   * @param {number} val
   */
  writeFixed32Field(tag, val) {
    this.writeTag(tag, PBF_FIXED32);
    this.writeFixed32(val);
  }
  /**
   * @param {number} tag
   * @param {number} val
   */
  writeSFixed32Field(tag, val) {
    this.writeTag(tag, PBF_FIXED32);
    this.writeSFixed32(val);
  }
  /**
   * @param {number} tag
   * @param {number} val
   */
  writeFixed64Field(tag, val) {
    this.writeTag(tag, PBF_FIXED64);
    this.writeFixed64(val);
  }
  /**
   * @param {number} tag
   * @param {number} val
   */
  writeSFixed64Field(tag, val) {
    this.writeTag(tag, PBF_FIXED64);
    this.writeSFixed64(val);
  }
  /**
   * @param {number} tag
   * @param {number} val
   */
  writeVarintField(tag, val) {
    this.writeTag(tag, PBF_VARINT);
    this.writeVarint(val);
  }
  /**
   * @param {number} tag
   * @param {number} val
   */
  writeSVarintField(tag, val) {
    this.writeTag(tag, PBF_VARINT);
    this.writeSVarint(val);
  }
  /**
   * @param {number} tag
   * @param {string} str
   */
  writeStringField(tag, str) {
    this.writeTag(tag, PBF_BYTES);
    this.writeString(str);
  }
  /**
   * @param {number} tag
   * @param {number} val
   */
  writeFloatField(tag, val) {
    this.writeTag(tag, PBF_FIXED32);
    this.writeFloat(val);
  }
  /**
   * @param {number} tag
   * @param {number} val
   */
  writeDoubleField(tag, val) {
    this.writeTag(tag, PBF_FIXED64);
    this.writeDouble(val);
  }
  /**
   * @param {number} tag
   * @param {boolean} val
   */
  writeBooleanField(tag, val) {
    this.writeVarintField(tag, +val);
  }
};
function writeBigVarint(val, pbf) {
  let low, high;
  if (val >= 0) {
    low = val % 4294967296 | 0;
    high = val / 4294967296 | 0;
  } else {
    low = ~(-val % 4294967296);
    high = ~(-val / 4294967296);
    if (low ^ 4294967295) {
      low = low + 1 | 0;
    } else {
      low = 0;
      high = high + 1 | 0;
    }
  }
  if (val >= 18446744073709552e3 || val < -18446744073709552e3) {
    throw new Error("Given varint doesn't fit into 10 bytes");
  }
  pbf.realloc(10);
  writeBigVarintLow(low, high, pbf);
  writeBigVarintHigh(high, pbf);
}
function writeBigVarintLow(low, high, pbf) {
  pbf.buf[pbf.pos++] = low & 127 | 128;
  low >>>= 7;
  pbf.buf[pbf.pos++] = low & 127 | 128;
  low >>>= 7;
  pbf.buf[pbf.pos++] = low & 127 | 128;
  low >>>= 7;
  pbf.buf[pbf.pos++] = low & 127 | 128;
  low >>>= 7;
  pbf.buf[pbf.pos] = low & 127;
}
function writeBigVarintHigh(high, pbf) {
  const lsb = (high & 7) << 4;
  pbf.buf[pbf.pos++] |= lsb | ((high >>>= 3) ? 128 : 0);
  if (!high) return;
  pbf.buf[pbf.pos++] = high & 127 | ((high >>>= 7) ? 128 : 0);
  if (!high) return;
  pbf.buf[pbf.pos++] = high & 127 | ((high >>>= 7) ? 128 : 0);
  if (!high) return;
  pbf.buf[pbf.pos++] = high & 127 | ((high >>>= 7) ? 128 : 0);
  if (!high) return;
  pbf.buf[pbf.pos++] = high & 127 | ((high >>>= 7) ? 128 : 0);
  if (!high) return;
  pbf.buf[pbf.pos++] = high & 127;
}
function makeRoomForExtraLength(startPos, len, pbf) {
  const extraLen = len <= 16383 ? 1 : len <= 2097151 ? 2 : len <= 268435455 ? 3 : 4;
  pbf.realloc(extraLen);
  pbf.buf.copyWithin(startPos + extraLen, startPos, pbf.pos);
}
function writePackedVarint(arr, pbf) {
  const n = arr.length;
  let buf = pbf.buf, pos = pbf.pos, limit = pbf.length;
  for (let i = 0; i < n; i++) {
    let val = arr[i];
    if (val < 0 || pos + 10 > limit) {
      pbf.pos = pos;
      pbf.writeVarint(val);
      buf = pbf.buf;
      pos = pbf.pos;
      limit = pbf.length;
      continue;
    }
    while (val > 127) {
      buf[pos++] = val % 128 | 128;
      val = Math.floor(val / 128);
    }
    buf[pos++] = val;
  }
  pbf.pos = pos;
}
function writePackedSVarint(arr, pbf) {
  for (let i = 0; i < arr.length; i++) pbf.writeSVarint(arr[i]);
}
function writePackedFloat(arr, pbf) {
  for (let i = 0; i < arr.length; i++) pbf.writeFloat(arr[i]);
}
function writePackedDouble(arr, pbf) {
  for (let i = 0; i < arr.length; i++) pbf.writeDouble(arr[i]);
}
function writePackedBoolean(arr, pbf) {
  for (let i = 0; i < arr.length; i++) pbf.writeBoolean(arr[i]);
}
function writePackedFixed32(arr, pbf) {
  for (let i = 0; i < arr.length; i++) pbf.writeFixed32(arr[i]);
}
function writePackedSFixed32(arr, pbf) {
  for (let i = 0; i < arr.length; i++) pbf.writeSFixed32(arr[i]);
}
function writePackedFixed64(arr, pbf) {
  for (let i = 0; i < arr.length; i++) pbf.writeFixed64(arr[i]);
}
function writePackedSFixed64(arr, pbf) {
  for (let i = 0; i < arr.length; i++) pbf.writeSFixed64(arr[i]);
}
function writeUtf8(buf, str, pos) {
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    if (c >= 128) return writeUtf8From(buf, str, pos, i);
    buf[pos++] = c;
  }
  return pos;
}
function writeUtf8From(buf, str, pos, i) {
  let lead;
  for (let c; i < str.length; i++) {
    c = str.charCodeAt(i);
    if (c > 55295 && c < 57344) {
      if (lead) {
        if (c < 56320) {
          buf[pos++] = 239;
          buf[pos++] = 191;
          buf[pos++] = 189;
          lead = c;
          continue;
        } else {
          c = (lead - 55296 << 10 | c - 56320) + 65536;
          lead = null;
        }
      } else {
        if (c > 56319) {
          buf[pos++] = 239;
          buf[pos++] = 191;
          buf[pos++] = 189;
        } else {
          lead = c;
        }
        continue;
      }
    } else if (lead) {
      buf[pos++] = 239;
      buf[pos++] = 191;
      buf[pos++] = 189;
      lead = null;
    }
    if (c < 128) {
      buf[pos++] = c;
    } else {
      if (c < 2048) {
        buf[pos++] = c >> 6 | 192;
      } else {
        if (c < 65536) {
          buf[pos++] = c >> 12 | 224;
        } else {
          buf[pos++] = c >> 18 | 240;
          buf[pos++] = c >> 12 & 63 | 128;
        }
        buf[pos++] = c >> 6 & 63 | 128;
      }
      buf[pos++] = c & 63 | 128;
    }
  }
  if (lead) {
    buf[pos++] = 239;
    buf[pos++] = 191;
    buf[pos++] = 189;
  }
  return pos;
}

// examples/synthetic.js
var TILE_TYPES = { mvt: 1, png: 2 };
var EXTENT = 4096;
var CELL_ZOOM = 11;
function syntheticArchive(name, tileType, maxZoom, getTile) {
  const header = {
    tileType,
    minZoom: 0,
    maxZoom,
    minLon: -180,
    minLat: -85.0511287,
    maxLon: 180,
    maxLat: 85.0511287
  };
  return {
    source: { getKey: () => `synthetic ${name}` },
    getHeader: async () => header,
    getMetadata: async () => ({ attribution: `Synthetic ${name}` }),
    getZxy: async (z, x, y) => ({ data: await getTile(z, x, y) })
  };
}
function elevation(u, v) {
  const [x, y] = [u * 2 ** CELL_ZOOM * 2 * Math.PI, v * 2 ** CELL_ZOOM * 2 * Math.PI];
  const ridges = (2 + Math.cos(x) + Math.cos(y)) / 4;
  const detail = Math.sin(x * 3.1 + Math.sin(y * 2.3)) * Math.cos(y * 3.7 - x) * 0.15;
  return 200 + 1800 * ridges ** 2 * (1 + detail);
}
function syntheticTerrain() {
  const size = 256;
  return syntheticArchive("terrain", TILE_TYPES.png, 14, async (z, x, y) => {
    const canvas = new OffscreenCanvas(size, size);
    const context = canvas.getContext("2d");
    const image = context.createImageData(size, size);
    for (let row = 0, p = 0; row < size; row++) {
      for (let column = 0; column < size; column++, p += 4) {
        const u = (x + (column + 0.5) / size) / 2 ** z;
        const v = (y + (row + 0.5) / size) / 2 ** z;
        const value = Math.round((elevation(u, v) + 32768) * 256);
        image.data.set([value >> 16, value >> 8 & 255, value & 255, 255], p);
      }
    }
    context.putImageData(image, 0, 0);
    return (await canvas.convertToBlob({ type: "image/png" })).arrayBuffer();
  });
}
var GEOMETRY_TYPES = { point: 1, line: 2, polygon: 3 };
function writeFeature({ type, points, tags }, pbf) {
  pbf.writePackedVarint(2, tags);
  pbf.writeVarintField(3, GEOMETRY_TYPES[type]);
  const commands = [];
  let [x, y] = [0, 0];
  points.forEach(([toX, toY], i) => {
    if (i < 2) {
      commands.push(i === 0 ? 9 : points.length - 1 << 3 | 2);
    }
    const [dx, dy] = [toX - x, toY - y];
    commands.push(dx << 1 ^ dx >> 31, dy << 1 ^ dy >> 31);
    [x, y] = [toX, toY];
  });
  if (type === "polygon") {
    commands.push(15);
  }
  pbf.writePackedVarint(4, commands);
}
function writeLayer([name, features], pbf) {
  const keys = [];
  const values = [];
  const indexIn = (list, item) => list.includes(item) ? list.indexOf(item) : list.push(item) - 1;
  pbf.writeVarintField(15, 2);
  pbf.writeStringField(1, name);
  for (const { properties, ...feature } of features) {
    const tags = Object.entries(properties).flatMap(([key, value]) => [
      indexIn(keys, key),
      indexIn(values, value)
    ]);
    pbf.writeMessage(2, writeFeature, { ...feature, tags });
  }
  for (const key of keys) pbf.writeStringField(3, key);
  for (const value of values) {
    pbf.writeMessage(4, (text, message) => message.writeStringField(1, text), value);
  }
  pbf.writeVarintField(5, EXTENT);
}
function town(cellX, cellY) {
  const layers = { water: [], landuse: [], buildings: [], roads: [], places: [], pois: [] };
  const add = (layer, type, points, properties) => layers[layer].push({ type, points, properties });
  const box = (left, top, right, bottom) => [
    [left, top],
    [right, top],
    [right, bottom],
    [left, bottom]
  ];
  const circle = (x, y, radius) => Array.from({ length: 24 }, (_, i) => {
    const angle = i / 12 * Math.PI;
    return [x + radius * Math.cos(angle), y + radius * Math.sin(angle)];
  });
  const across = (y) => [
    [0, y],
    [1, y]
  ];
  add("landuse", "polygon", box(0.05, 0.05, 0.3, 0.3), { kind: "forest" });
  add("landuse", "polygon", box(0.36, 0.36, 0.64, 0.64), { kind: "residential" });
  add("landuse", "polygon", circle(0.72, 0.36, 0.06), { kind: "park" });
  add("water", "polygon", circle(0.24, 0.62, 0.09), { kind: "lake" });
  add("water", "line", across(0.72), { kind: "river", name: "Synthetic River" });
  add("roads", "line", across(0.5), {
    kind: "highway",
    kind_detail: "motorway",
    shield_text: `A${(cellX + cellY) % 90}`
  });
  add("roads", "line", across(0.34), { kind: "rail", kind_detail: "rail" });
  for (let i = 0; i <= 6; i++) {
    const at = 0.38 + i * 0.04;
    const main = i === 3;
    const street = main ? { kind: "major_road", kind_detail: "primary", name: "Main Street" } : { kind: "minor_road", kind_detail: "residential", name: `${i + 1}th Street` };
    const [from, to] = main ? [0, 1] : [0.38, 0.62];
    add(
      "roads",
      "line",
      [
        [at, from],
        [at, to]
      ],
      street
    );
    if (!main) {
      add(
        "roads",
        "line",
        [
          [0.38, at],
          [0.62, at]
        ],
        { ...street, name: `Avenue ${i + 1}` }
      );
    }
  }
  for (let i = 0; i < 24; i++) {
    for (let j = 0; j < 24; j++) {
      if (i % 4 !== 3 && j % 4 !== 3) {
        const [x, y] = [0.3835 + i * 0.01, 0.3835 + j * 0.01];
        add("buildings", "polygon", box(x, y, x + 6e-3, y + 6e-3), { kind: "building" });
      }
    }
  }
  const name = `Town ${cellX}-${cellY}`;
  add("places", "point", [[0.52, 0.52]], { kind: "locality", kind_detail: "town", name });
  add("pois", "point", [[0.5, 0.34]], { kind: "station", name: "Central Station" });
  return layers;
}
function syntheticBasemap() {
  return syntheticArchive("basemap", TILE_TYPES.mvt, 14, async (z, x, y) => {
    const earth = [
      [-64, -64],
      [4160, -64],
      [4160, 4160],
      [-64, 4160]
    ];
    const layers = { earth: [{ type: "polygon", points: earth, properties: { kind: "earth" } }] };
    if (z >= CELL_ZOOM - 2) {
      const scale = 2 ** (CELL_ZOOM - z);
      const span = Math.max(1, scale);
      for (let cellX = Math.floor(x * scale); cellX < x * scale + span; cellX++) {
        for (let cellY = Math.floor(y * scale); cellY < y * scale + span; cellY++) {
          for (const [name, features] of Object.entries(town(cellX, cellY))) {
            if (name === "buildings" && z < 13) {
              continue;
            }
            const placed = features.map(({ points, ...feature }) => ({
              ...feature,
              points: points.map(([px, py]) => [
                Math.round(((cellX + px) / scale - x) * EXTENT),
                Math.round(((cellY + py) / scale - y) * EXTENT)
              ])
            }));
            layers[name] = [...layers[name] ?? [], ...placed];
          }
        }
      }
    }
    const pbf = new PbfWriter();
    for (const layer of Object.entries(layers)) {
      pbf.writeMessage(3, writeLayer, layer);
    }
    return pbf.finish().slice().buffer;
  });
}
function townLocation(cellX, cellY) {
  const count = 2 ** CELL_ZOOM;
  const latitude = Math.atan(Math.sinh(Math.PI * (1 - 2 * (cellY + 0.5) / count)));
  return [(cellX + 0.5) / count * 360 - 180, latitude * 180 / Math.PI];
}

// examples/demo.js
var parameters = new URLSearchParams(location.search);
var defaults = window.DEMO;
var element2 = (id) => document.getElementById(id);
var say = (text) => {
  element2("status").textContent = text;
};
function webAddress(text) {
  try {
    const { protocol, href } = new URL(text, location.href);
    return protocol === "http:" || protocol === "https:" ? href : void 0;
  } catch {
    return void 0;
  }
}
var form = document.forms[0];
var ADDRESS_FIELDS = { pmtiles: "map", terrain: "terrain" };
function checkAddresses() {
  const invalid = Object.keys(ADDRESS_FIELDS).filter((name) => {
    const field = form.elements[name];
    const usable = webAddress(field.value) !== void 0;
    field.setAttribute("aria-invalid", String(!usable));
    return !usable;
  });
  const names = invalid.map((name) => ADDRESS_FIELDS[name]).join(" and ");
  element2("problem").textContent = invalid.length ? `The address of the ${names} is not valid. Use a relative, http: or https: address.` : "";
  return invalid;
}
for (const name of [...Object.keys(ADDRESS_FIELDS), "encoding"]) {
  if (parameters.get(name)) {
    form.elements[name].value = parameters.get(name);
  }
}
var rejected = checkAddresses();
var addressOf = (name, fallback) => webAddress(!rejected.includes(name) && parameters.get(name) || fallback);
var mapUrl = addressOf("pmtiles", defaults.map);
var terrainUrl = addressOf("terrain", defaults.terrain);
form.elements.encoding.value ||= "terrarium";
form.addEventListener("submit", (event) => {
  const [first] = checkAddresses();
  if (first) {
    event.preventDefault();
    form.elements[first].focus();
  }
});
showStats({ map: mapUrl, terrain: terrainUrl });
Cesium.CreditDisplay.cesiumCredit = new Cesium.Credit(
  '<a href="https://cesium.com/platform/cesiumjs/" target="_blank">CesiumJS</a>',
  true
);
var widget = new Cesium.CesiumWidget("globe", {
  baseLayer: false,
  skyBox: false
});
var { scene, camera } = widget;
scene.globe.depthTestAgainstTerrain = true;
var onScreen = (html) => html && new Cesium.Credit(html, true);
var MAP_CREDIT = '<a href="https://www.openstreetmap.org/copyright" target="_blank">\xA9 OpenStreetMap contributors</a>, <a href="https://protomaps.com" target="_blank">Protomaps</a>, <a href="https://esa-worldcover.org/" target="_blank">\xA9 ESA WorldCover</a>';
var { TRANSPARENT } = Cesium.Color;
scene.imageryLayers.addImageryProvider(
  new Cesium.GridImageryProvider({
    cells: 1,
    color: TRANSPARENT,
    glowColor: TRANSPARENT,
    backgroundColor: TRANSPARENT
  })
);
var relief = new Cesium.Material({
  fabric: {
    uniforms: { highlight: 0, shadow: 0 },
    source: `
      czm_material czm_getMaterial(czm_materialInput materialInput) {
        czm_material material = czm_getDefaultMaterial(materialInput);
        vec3 position = -materialInput.positionToEyeEC;
        vec3 up = normalize(czm_normal3D * normalize((czm_inverseView3D * vec4(position, 1.0)).xyz));
        vec3 west = normalize(cross(up, czm_normal3D * vec3(0.0, 0.0, 1.0)));
        vec3 north = cross(west, up);
        float light = dot(materialInput.normalEC, normalize(up + 0.7 * (north + west))) - 0.71;
        material.diffuse = vec3(step(0.0, light));
        material.alpha = clamp(light > 0.0 ? highlight * light : -shadow * light, 0.0, 0.4);
        return material;
      }`
  }
});
var generated = { map: parameters.has("offline"), terrain: parameters.has("offline") };
var basemap;
var terrain;
async function openBasemap() {
  const options = {
    vectorTheme: element2("theme").value,
    language: "en",
    credit: mapUrl === new URL(defaults.map, location.href).href ? onScreen(MAP_CREDIT) : void 0,
    createWorker: timedWorkers(defaults.worker, stats.map)
  };
  return generated.map ? PMTilesImageryProvider.fromPMTiles(syntheticBasemap(), {
    ...options,
    credit: "Generated map"
  }) : PMTilesImageryProvider.fromUrl(mapUrl, options);
}
async function openTerrain() {
  const options = {
    encoding: form.elements.encoding.value,
    gridSize: Number(element2("gridSize").value),
    stitchEdges: element2("stitchEdges").checked,
    requestVertexNormals: element2("relief").checked,
    credit: terrainUrl === new URL(defaults.terrain, location.href).href ? onScreen(defaults.terrainCredit) : void 0,
    createWorker: timedWorkers(defaults.worker, stats.terrain)
  };
  const provider = generated.terrain ? await PMTilesTerrainProvider.fromPMTiles(syntheticTerrain(), {
    ...options,
    credit: "Generated terrain"
  }) : await PMTilesTerrainProvider.fromUrl(terrainUrl, options);
  return countTiles(provider, "requestTileGeometry", stats.terrain);
}
function reportErrors(provider) {
  provider.errorEvent.addEventListener((error) => {
    if (provider === basemap || provider === terrain) {
      say(`Tile error: ${error.message}`);
    }
  });
  return provider;
}
async function viewLoaded() {
  const deadline = performance.now() + 1e4;
  let frames = 0;
  while (performance.now() < deadline && (frames < 3 || !scene.globe.tilesLoaded)) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
    frames++;
  }
}
var basemapLayer;
async function useBasemap(provider) {
  const dark = element2("theme").value === "dark";
  const { earth } = dark ? DARK_THEME : LIGHT_THEME;
  scene.globe.baseColor = Cesium.Color.fromCssColorString(earth);
  Object.assign(
    relief.uniforms,
    dark ? { highlight: 0.6, shadow: 0.9 } : { highlight: 0.7, shadow: 0.65 }
  );
  const previous = basemap;
  const previousLayer = basemapLayer;
  basemap = reportErrors(countTiles(provider, "requestImage", stats.map));
  basemapLayer = scene.imageryLayers.addImageryProvider(basemap);
  if (previous) {
    await viewLoaded();
    scene.imageryLayers.remove(previousLayer);
    previous.destroy();
  }
}
async function showBasemap() {
  await useBasemap(await openBasemap());
}
async function changeTheme() {
  await useBasemap(basemap.withVectorTheme(element2("theme").value));
}
async function showTerrain() {
  const previous = terrain;
  terrain = element2("terrain").checked ? reportErrors(await openTerrain()) : void 0;
  widget.terrainProvider = terrain ?? new Cesium.EllipsoidTerrainProvider();
  previous?.destroy();
}
function flyTo({ longitude, latitude, height = 0, heading = 0, pitch = -35, range }, duration = 2) {
  camera.flyToBoundingSphere(
    new Cesium.BoundingSphere(Cesium.Cartesian3.fromDegrees(longitude, latitude, height)),
    {
      offset: new Cesium.HeadingPitchRange(
        Cesium.Math.toRadians(heading),
        Cesium.Math.toRadians(pitch),
        range
      ),
      duration
    }
  );
}
var PLACES = {
  // The town and its mountain railway.
  Darjeeling: {
    longitude: 88.258,
    latitude: 27.029,
    height: 2100,
    heading: 8,
    pitch: -45,
    range: 5200
  },
  Everest: {
    longitude: 86.925,
    latitude: 27.988,
    height: 7800,
    heading: 60,
    pitch: -14,
    range: 17e3
  },
  Kanchenjunga: {
    longitude: 88.147,
    latitude: 27.703,
    height: 7300,
    heading: 35,
    pitch: -14,
    range: 19e3
  },
  Matterhorn: {
    longitude: 7.6586,
    latitude: 45.9766,
    height: 3800,
    heading: 200,
    pitch: -14,
    range: 9e3
  },
  "Grand Canyon": { longitude: -112.1, latitude: 36.09, height: 1500, pitch: -25, range: 14e3 },
  "New Delhi": { longitude: 77.2167, latitude: 28.63, height: 200, range: 12e3 },
  Florence: { longitude: 11.2558, latitude: 43.7731, height: 50, range: 9e3 }
};
function presets() {
  if (generated.map) {
    const [longitude, latitude] = townLocation(1040, 700);
    return {
      Town: { longitude, latitude, range: 11e3 },
      Streets: { longitude, latitude, range: 2e3, pitch: -60 },
      Region: { longitude, latitude, range: 7e4 }
    };
  }
  const { minLon, maxLon, minLat, maxLat } = basemap.header;
  const views = Object.fromEntries(
    Object.entries(PLACES).filter(
      ([, { longitude, latitude }]) => longitude > minLon && longitude < maxLon && latitude > minLat && latitude < maxLat
    )
  );
  if (Object.keys(views).length === 0) {
    views.Map = {
      longitude: (minLon + maxLon) / 2,
      latitude: (minLat + maxLat) / 2,
      range: Math.max(3e3, (maxLat - minLat) * 111e3 * 1.6)
    };
  }
  const [first] = Object.values(views);
  views["Straight down"] = { ...first, heading: 0, pitch: -90, range: 1.4 * first.range };
  return views;
}
function handle(id, event, action) {
  element2(id).addEventListener(event, () => {
    Promise.resolve(action()).catch((error) => say(error.message));
  });
}
handle("theme", "change", changeTheme);
for (const id of ["terrain", "relief", "stitchEdges", "gridSize"]) {
  handle(id, "change", showTerrain);
}
handle("relief", "change", showRelief);
handle("exaggeration", "input", () => {
  const value = Number(element2("exaggeration").value);
  if ("verticalExaggeration" in scene) {
    scene.verticalExaggeration = value;
  } else {
    scene.globe.terrainExaggeration = value;
  }
});
function showRelief() {
  scene.globe.material = element2("relief").checked ? relief : void 0;
}
showRelief();
async function showOrGenerate(name, show) {
  try {
    await show();
    return generated[name] ? `Showing a generated ${name}.` : "";
  } catch (error) {
    if (generated[name]) {
      throw error;
    }
    console.warn(error);
    generated[name] = true;
    await show();
    return `Showing a generated ${name} instead. ${error.message}`;
  }
}
async function start() {
  const messages = await Promise.all([
    showOrGenerate("map", showBasemap),
    showOrGenerate("terrain", showTerrain)
  ]);
  say(messages.filter(Boolean).join(" "));
  element2("theme").disabled = basemap.header.tileType !== TILE_TYPES.mvt;
  const places = Object.entries(presets());
  for (const [name, view] of places) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    button.addEventListener("click", () => flyTo(view));
    element2("presets").append(button);
  }
  flyTo(places[0][1], 0);
}
start().then(
  () => {
    window.demo = { widget, stats, generated, flyTo };
  },
  (error) => say(error.message)
);
