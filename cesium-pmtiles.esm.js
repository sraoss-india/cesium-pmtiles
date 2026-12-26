// @sraoss-india/cesium-pmtiles, MIT licence. See THIRD_PARTY_LICENSES.txt.

// node_modules/@mapbox/point-geometry/index.js
function Point(x3, y2) {
  this.x = x3;
  this.y = y2;
}
Point.prototype = {
  /**
   * Clone this point, returning a new point that can be modified
   * without affecting the old one.
   * @return {Point} the clone
   */
  clone() {
    return new Point(this.x, this.y);
  },
  /**
   * Add this point's x & y coordinates to another point,
   * yielding a new point.
   * @param {Point} p the other point
   * @return {Point} output point
   */
  add(p) {
    return this.clone()._add(p);
  },
  /**
   * Subtract this point's x & y coordinates to from point,
   * yielding a new point.
   * @param {Point} p the other point
   * @return {Point} output point
   */
  sub(p) {
    return this.clone()._sub(p);
  },
  /**
   * Multiply this point's x & y coordinates by point,
   * yielding a new point.
   * @param {Point} p the other point
   * @return {Point} output point
   */
  multByPoint(p) {
    return this.clone()._multByPoint(p);
  },
  /**
   * Divide this point's x & y coordinates by point,
   * yielding a new point.
   * @param {Point} p the other point
   * @return {Point} output point
   */
  divByPoint(p) {
    return this.clone()._divByPoint(p);
  },
  /**
   * Multiply this point's x & y coordinates by a factor,
   * yielding a new point.
   * @param {number} k factor
   * @return {Point} output point
   */
  mult(k) {
    return this.clone()._mult(k);
  },
  /**
   * Divide this point's x & y coordinates by a factor,
   * yielding a new point.
   * @param {number} k factor
   * @return {Point} output point
   */
  div(k) {
    return this.clone()._div(k);
  },
  /**
   * Rotate this point around the 0, 0 origin by an angle a,
   * given in radians
   * @param {number} a angle to rotate around, in radians
   * @return {Point} output point
   */
  rotate(a) {
    return this.clone()._rotate(a);
  },
  /**
   * Rotate this point around p point by an angle a,
   * given in radians
   * @param {number} a angle to rotate around, in radians
   * @param {Point} p Point to rotate around
   * @return {Point} output point
   */
  rotateAround(a, p) {
    return this.clone()._rotateAround(a, p);
  },
  /**
   * Multiply this point by a 4x1 transformation matrix
   * @param {[number, number, number, number]} m transformation matrix
   * @return {Point} output point
   */
  matMult(m) {
    return this.clone()._matMult(m);
  },
  /**
   * Calculate this point but as a unit vector from 0, 0, meaning
   * that the distance from the resulting point to the 0, 0
   * coordinate will be equal to 1 and the angle from the resulting
   * point to the 0, 0 coordinate will be the same as before.
   * @return {Point} unit vector point
   */
  unit() {
    return this.clone()._unit();
  },
  /**
   * Compute a perpendicular point, where the new y coordinate
   * is the old x coordinate and the new x coordinate is the old y
   * coordinate multiplied by -1
   * @return {Point} perpendicular point
   */
  perp() {
    return this.clone()._perp();
  },
  /**
   * Return a version of this point with the x & y coordinates
   * rounded to integers.
   * @return {Point} rounded point
   */
  round() {
    return this.clone()._round();
  },
  /**
   * Return the magnitude of this point: this is the Euclidean
   * distance from the 0, 0 coordinate to this point's x and y
   * coordinates.
   * @return {number} magnitude
   */
  mag() {
    return Math.sqrt(this.x * this.x + this.y * this.y);
  },
  /**
   * Judge whether this point is equal to another point, returning
   * true or false.
   * @param {Point} other the other point
   * @return {boolean} whether the points are equal
   */
  equals(other) {
    return this.x === other.x && this.y === other.y;
  },
  /**
   * Calculate the distance from this point to another point
   * @param {Point} p the other point
   * @return {number} distance
   */
  dist(p) {
    return Math.sqrt(this.distSqr(p));
  },
  /**
   * Calculate the distance from this point to another point,
   * without the square root step. Useful if you're comparing
   * relative distances.
   * @param {Point} p the other point
   * @return {number} distance
   */
  distSqr(p) {
    const dx = p.x - this.x, dy = p.y - this.y;
    return dx * dx + dy * dy;
  },
  /**
   * Get the angle from the 0, 0 coordinate to this point, in radians
   * coordinates.
   * @return {number} angle
   */
  angle() {
    return Math.atan2(this.y, this.x);
  },
  /**
   * Get the angle from this point to another point, in radians
   * @param {Point} b the other point
   * @return {number} angle
   */
  angleTo(b2) {
    return Math.atan2(this.y - b2.y, this.x - b2.x);
  },
  /**
   * Get the angle between this point and another point, in radians
   * @param {Point} b the other point
   * @return {number} angle
   */
  angleWith(b2) {
    return this.angleWithSep(b2.x, b2.y);
  },
  /**
   * Find the angle of the two vectors, solving the formula for
   * the cross product a x b = |a||b|sin(θ) for θ.
   * @param {number} x the x-coordinate
   * @param {number} y the y-coordinate
   * @return {number} the angle in radians
   */
  angleWithSep(x3, y2) {
    return Math.atan2(
      this.x * y2 - this.y * x3,
      this.x * x3 + this.y * y2
    );
  },
  /** @param {[number, number, number, number]} m */
  _matMult(m) {
    const x3 = m[0] * this.x + m[1] * this.y, y2 = m[2] * this.x + m[3] * this.y;
    this.x = x3;
    this.y = y2;
    return this;
  },
  /** @param {Point} p */
  _add(p) {
    this.x += p.x;
    this.y += p.y;
    return this;
  },
  /** @param {Point} p */
  _sub(p) {
    this.x -= p.x;
    this.y -= p.y;
    return this;
  },
  /** @param {number} k */
  _mult(k) {
    this.x *= k;
    this.y *= k;
    return this;
  },
  /** @param {number} k */
  _div(k) {
    this.x /= k;
    this.y /= k;
    return this;
  },
  /** @param {Point} p */
  _multByPoint(p) {
    this.x *= p.x;
    this.y *= p.y;
    return this;
  },
  /** @param {Point} p */
  _divByPoint(p) {
    this.x /= p.x;
    this.y /= p.y;
    return this;
  },
  _unit() {
    this._div(this.mag());
    return this;
  },
  _perp() {
    const y2 = this.y;
    this.y = this.x;
    this.x = -y2;
    return this;
  },
  /** @param {number} angle */
  _rotate(angle) {
    const cos = Math.cos(angle), sin = Math.sin(angle), x3 = cos * this.x - sin * this.y, y2 = sin * this.x + cos * this.y;
    this.x = x3;
    this.y = y2;
    return this;
  },
  /**
   * @param {number} angle
   * @param {Point} p
   */
  _rotateAround(angle, p) {
    const cos = Math.cos(angle), sin = Math.sin(angle), x3 = p.x + cos * (this.x - p.x) - sin * (this.y - p.y), y2 = p.y + sin * (this.x - p.x) + cos * (this.y - p.y);
    this.x = x3;
    this.y = y2;
    return this;
  },
  _round() {
    this.x = Math.round(this.x);
    this.y = Math.round(this.y);
    return this;
  },
  constructor: Point
};
Point.convert = function(p) {
  if (p instanceof Point) {
    return (
      /** @type {Point} */
      p
    );
  }
  if (Array.isArray(p)) {
    return new Point(+p[0], +p[1]);
  }
  if (p.x !== void 0 && p.y !== void 0) {
    return new Point(+p.x, +p.y);
  }
  throw new Error("Expected [x, y] or {x, y} point format");
};

// node_modules/@mapbox/vector-tile/index.js
var VectorTileFeature = class {
  /**
   * @param {PbfReader} pbf
   * @param {number} end
   * @param {number} extent
   * @param {string[]} keys
   * @param {(number | string | boolean)[]} values
   */
  constructor(pbf, end, extent, keys, values) {
    this.properties = /* @__PURE__ */ Object.create(null);
    this.extent = extent;
    this.type = 0;
    this.id = void 0;
    this._pbf = pbf;
    this._geometry = -1;
    this._keys = keys;
    this._values = values;
    while (pbf.pos < end) {
      const tag = pbf.readVarint();
      if (tag === 8) this.id = pbf.readVarint();
      else if (tag === 18) {
        const tagsEnd = pbf.readVarint() + pbf.pos;
        while (pbf.pos < tagsEnd) {
          const key = keys[pbf.readVarint()];
          const value = values[pbf.readVarint()];
          this.properties[key] = value;
        }
      } else if (tag === 24) this.type = /** @type {0 | 1 | 2 | 3} */
      pbf.readVarint();
      else if (tag === 34) {
        this._geometry = pbf.pos;
        pbf.skip(tag);
      } else pbf.skip(tag);
    }
  }
  loadGeometry() {
    if (this._geometry < 0) throw new Error("feature has no geometry");
    const pbf = this._pbf;
    pbf.pos = this._geometry;
    const end = pbf.readVarint() + pbf.pos;
    const lines = [];
    let line;
    let cmd = 1;
    let length = 0;
    let x3 = 0;
    let y2 = 0;
    while (pbf.pos < end) {
      if (length <= 0) {
        const cmdLen = pbf.readVarint();
        cmd = cmdLen & 7;
        length = cmdLen >> 3;
        if (length === 0) continue;
      }
      length--;
      if (cmd === 1) {
        x3 += pbf.readSVarint();
        y2 += pbf.readSVarint();
        if (line) lines.push(line);
        line = [new Point(x3, y2)];
      } else if (cmd === 2) {
        x3 += pbf.readSVarint();
        y2 += pbf.readSVarint();
        if (line) line.push(new Point(x3, y2));
      } else if (cmd === 7) {
        if (line) {
          line.push(line[0].clone());
        }
      } else {
        throw new Error(`unknown command ${cmd}`);
      }
    }
    if (line) lines.push(line);
    return lines;
  }
  bbox() {
    if (this._geometry < 0) throw new Error("feature has no geometry");
    const pbf = this._pbf;
    pbf.pos = this._geometry;
    const end = pbf.readVarint() + pbf.pos;
    let cmd = 1, length = 0, x3 = 0, y2 = 0, x1 = Infinity, x22 = -Infinity, y1 = Infinity, y22 = -Infinity;
    while (pbf.pos < end) {
      if (length <= 0) {
        const cmdLen = pbf.readVarint();
        cmd = cmdLen & 7;
        length = cmdLen >> 3;
        if (length === 0) continue;
      }
      length--;
      if (cmd === 1 || cmd === 2) {
        x3 += pbf.readSVarint();
        y2 += pbf.readSVarint();
        if (x3 < x1) x1 = x3;
        if (x3 > x22) x22 = x3;
        if (y2 < y1) y1 = y2;
        if (y2 > y22) y22 = y2;
      } else if (cmd !== 7) {
        throw new Error(`unknown command ${cmd}`);
      }
    }
    return [x1, y1, x22, y22];
  }
  /**
   * @param {number} x
   * @param {number} y
   * @param {number} z
   * @return {Feature}
   */
  toGeoJSON(x3, y2, z2) {
    const size = this.extent * Math.pow(2, z2), x0 = this.extent * x3, y0 = this.extent * y2, vtCoords = this.loadGeometry();
    function projectPoint(p) {
      return [
        (p.x + x0) * 360 / size - 180,
        360 / Math.PI * Math.atan(Math.exp((1 - (p.y + y0) * 2 / size) * Math.PI)) - 90
      ];
    }
    function projectLine(line) {
      return line.map(projectPoint);
    }
    let geometry;
    if (this.type === 1) {
      const points = [];
      for (const line of vtCoords) {
        points.push(line[0]);
      }
      const coordinates = projectLine(points);
      geometry = points.length === 1 ? { type: "Point", coordinates: coordinates[0] } : { type: "MultiPoint", coordinates };
    } else if (this.type === 2) {
      const coordinates = vtCoords.map(projectLine);
      geometry = coordinates.length === 1 ? { type: "LineString", coordinates: coordinates[0] } : { type: "MultiLineString", coordinates };
    } else if (this.type === 3) {
      const polygons = classifyRings(vtCoords);
      const coordinates = [];
      for (const polygon of polygons) {
        coordinates.push(polygon.map(projectLine));
      }
      geometry = coordinates.length === 1 ? { type: "Polygon", coordinates: coordinates[0] } : { type: "MultiPolygon", coordinates };
    } else {
      throw new Error("unknown feature type");
    }
    const result = {
      type: "Feature",
      geometry,
      properties: this.properties
    };
    if (this.id != null) {
      result.id = this.id;
    }
    return result;
  }
};
VectorTileFeature.types = ["Unknown", "Point", "LineString", "Polygon"];
function classifyRings(rings) {
  const len = rings.length;
  if (len <= 1) return [rings];
  const polygons = [];
  let polygon, ccw;
  for (let i2 = 0; i2 < len; i2++) {
    const area = signedArea(rings[i2]);
    if (area === 0) continue;
    if (ccw === void 0) ccw = area < 0;
    if (ccw === area < 0) {
      if (polygon) polygons.push(polygon);
      polygon = [rings[i2]];
    } else if (polygon) {
      polygon.push(rings[i2]);
    }
  }
  if (polygon) polygons.push(polygon);
  return polygons;
}
function signedArea(ring) {
  let sum = 0;
  for (let i2 = 0, len = ring.length, j2 = len - 1, p1, p2; i2 < len; j2 = i2++) {
    p1 = ring[i2];
    p2 = ring[j2];
    sum += (p2.x - p1.x) * (p1.y + p2.y);
  }
  return sum;
}
var VectorTileLayer = class {
  /**
   * @param {PbfReader} pbf
   * @param {number} [end]
   */
  constructor(pbf, end) {
    this.version = 1;
    this.name = "";
    this.extent = 4096;
    this.length = 0;
    this._pbf = pbf;
    this._keys = [];
    this._values = [];
    this._features = [];
    if (end === void 0) end = pbf.length;
    while (pbf.pos < end) {
      const tag = pbf.readVarint();
      if (tag === 10) this.name = pbf.readString();
      else if (tag === 18) {
        this._features.push(pbf.pos);
        pbf.skip(tag);
      } else if (tag === 26) this._keys.push(pbf.readString());
      else if (tag === 34) this._values.push(readValueMessage(pbf));
      else if (tag === 40) this.extent = pbf.readVarint();
      else if (tag === 120) this.version = pbf.readVarint();
      else pbf.skip(tag);
    }
    this.length = this._features.length;
  }
  /** return feature `i` from this layer as a `VectorTileFeature`
   * @param {number} i
   */
  feature(i2) {
    if (i2 < 0 || i2 >= this._features.length) throw new Error("feature index out of bounds");
    this._pbf.pos = this._features[i2];
    const end = this._pbf.readVarint() + this._pbf.pos;
    return new VectorTileFeature(this._pbf, end, this.extent, this._keys, this._values);
  }
};
function readValueMessage(pbf) {
  let value = null;
  const end = pbf.readVarint() + pbf.pos;
  while (pbf.pos < end) {
    const tag = pbf.readVarint();
    value = tag === 10 ? pbf.readString() : tag === 21 ? pbf.readFloat() : tag === 25 ? pbf.readDouble() : tag === 32 ? pbf.readVarint(true) : tag === 40 ? pbf.readVarint() : tag === 48 ? pbf.readSVarint() : tag === 56 ? pbf.readBoolean() : (pbf.skip(tag), null);
  }
  if (value == null) {
    throw new Error("unknown feature value");
  }
  return value;
}
var VectorTile = class {
  /**
   * @param {PbfReader} pbf
   * @param {number} [end]
   */
  constructor(pbf, end = pbf.length) {
    const layers = /* @__PURE__ */ Object.create(null);
    while (pbf.pos < end) {
      const tag = pbf.readVarint();
      if (tag === 26) {
        const layer = new VectorTileLayer(pbf, pbf.readVarint() + pbf.pos);
        if (layer.length) layers[layer.name] = layer;
      } else pbf.skip(tag);
    }
    this.layers = layers;
  }
};

// node_modules/pbf/index.js
var SHIFT_LEFT_32 = (1 << 16) * (1 << 16);
var SHIFT_RIGHT_32 = 1 / SHIFT_LEFT_32;
var TEXT_DECODER_MIN_LENGTH = 12;
var TEXT_DECODER_MIN_LENGTH_NON_ASCII = 32;
var utf8TextDecoder = new TextDecoder();
var PBF_VARINT = 0;
var PBF_FIXED64 = 1;
var PBF_BYTES = 2;
var PBF_FIXED32 = 5;
var PbfReader = class {
  /**
   * @param {Uint8Array | ArrayBuffer} buf
   */
  constructor(buf) {
    this.buf = ArrayBuffer.isView(buf) ? buf : new Uint8Array(buf);
    this.dataView = new DataView(this.buf.buffer, this.buf.byteOffset, this.buf.byteLength);
    this.pos = 0;
    this.type = 0;
    this._valueStart = -1;
    this.length = this.buf.length;
  }
  /**
   * @template T
   * @param {(tag: number, result: T, pbf: PbfReader) => void} readField
   * @param {T} result
   * @param {number} [end]
   */
  readFields(readField, result, end = this.length) {
    let field;
    while (field = this.nextField(end)) {
      readField(field, result, this);
    }
    return result;
  }
  /**
   * @template T
   * @param {(tag: number, result: T, pbf: PbfReader) => void} readField
   * @param {T} result
   */
  readMessage(readField, result) {
    return this.readFields(readField, result, this.readVarint() + this.pos);
  }
  readFixed32() {
    const val = this.dataView.getUint32(this.pos, true);
    this.pos += 4;
    return val;
  }
  readSFixed32() {
    const val = this.dataView.getInt32(this.pos, true);
    this.pos += 4;
    return val;
  }
  // 64-bit int handling is based on github.com/dpw/node-buffer-more-ints (MIT-licensed)
  readFixed64() {
    const val = this.dataView.getUint32(this.pos, true) + this.dataView.getUint32(this.pos + 4, true) * SHIFT_LEFT_32;
    this.pos += 8;
    return val;
  }
  readSFixed64() {
    const val = this.dataView.getUint32(this.pos, true) + this.dataView.getInt32(this.pos + 4, true) * SHIFT_LEFT_32;
    this.pos += 8;
    return val;
  }
  readFloat() {
    const val = this.dataView.getFloat32(this.pos, true);
    this.pos += 4;
    return val;
  }
  readDouble() {
    const val = this.dataView.getFloat64(this.pos, true);
    this.pos += 8;
    return val;
  }
  /**
   * @param {boolean} [isSigned]
   */
  readVarint(isSigned) {
    const buf = this.buf;
    const b0 = buf[this.pos++];
    if (b0 < 128) return b0;
    let val = b0 & 127, b2;
    b2 = buf[this.pos++];
    val |= (b2 & 127) << 7;
    if (b2 < 128) return val;
    b2 = buf[this.pos++];
    val |= (b2 & 127) << 14;
    if (b2 < 128) return val;
    b2 = buf[this.pos++];
    val |= (b2 & 127) << 21;
    if (b2 < 128) return val;
    b2 = buf[this.pos];
    val |= (b2 & 15) << 28;
    return readVarintRemainder(val, isSigned, this);
  }
  readSVarint() {
    const num = this.readVarint();
    if (num < 4294967296) return num >>> 1 ^ -(num & 1);
    return num % 2 === 1 ? (num + 1) / -2 : num / 2;
  }
  readBoolean() {
    return Boolean(this.readVarint());
  }
  readString() {
    const end = this.readVarint() + this.pos;
    const pos = this.pos;
    this.pos = end;
    const len = end - pos;
    if (len >= (this.buf[pos] < 128 ? TEXT_DECODER_MIN_LENGTH : TEXT_DECODER_MIN_LENGTH_NON_ASCII)) {
      return utf8TextDecoder.decode(this.buf.subarray(pos, end));
    }
    return readUtf8(this.buf, pos, end);
  }
  readBytes() {
    const end = this.readVarint() + this.pos, buffer = this.buf.subarray(this.pos, end);
    this.pos = end;
    return buffer;
  }
  // verbose for performance reasons; doesn't affect gzipped size
  /**
   * @param {number[]} [arr]
   * @param {boolean} [isSigned]
   */
  readPackedVarint(arr = [], isSigned) {
    const end = this.readPackedEnd();
    const buf = this.buf;
    let pos = this.pos;
    while (pos < end) {
      const b0 = buf[pos];
      if (b0 < 128) {
        arr.push(b0);
        pos++;
        continue;
      }
      const b1 = buf[pos + 1];
      if (b1 < 128) {
        arr.push(b0 & 127 | b1 << 7);
        pos += 2;
        continue;
      }
      this.pos = pos;
      arr.push(this.readVarint(isSigned));
      pos = this.pos;
    }
    this.pos = pos;
    return arr;
  }
  /** @param {number[]} [arr] */
  readPackedSVarint(arr = []) {
    const end = this.readPackedEnd();
    while (this.pos < end) arr.push(this.readSVarint());
    return arr;
  }
  /** @param {boolean[]} [arr] */
  readPackedBoolean(arr = []) {
    const end = this.readPackedEnd();
    while (this.pos < end) arr.push(this.readBoolean());
    return arr;
  }
  /** @param {number[]} [arr] */
  readPackedFloat(arr = []) {
    const end = this.readPackedEnd();
    while (this.pos < end) arr.push(this.readFloat());
    return arr;
  }
  /** @param {number[]} [arr] */
  readPackedDouble(arr = []) {
    const end = this.readPackedEnd();
    while (this.pos < end) arr.push(this.readDouble());
    return arr;
  }
  /** @param {number[]} [arr] */
  readPackedFixed32(arr = []) {
    const end = this.readPackedEnd();
    while (this.pos < end) arr.push(this.readFixed32());
    return arr;
  }
  /** @param {number[]} [arr] */
  readPackedSFixed32(arr = []) {
    const end = this.readPackedEnd();
    while (this.pos < end) arr.push(this.readSFixed32());
    return arr;
  }
  /** @param {number[]} [arr] */
  readPackedFixed64(arr = []) {
    const end = this.readPackedEnd();
    while (this.pos < end) arr.push(this.readFixed64());
    return arr;
  }
  /** @param {number[]} [arr] */
  readPackedSFixed64(arr = []) {
    const end = this.readPackedEnd();
    while (this.pos < end) arr.push(this.readSFixed64());
    return arr;
  }
  readPackedEnd() {
    return this.type === PBF_BYTES ? this.readVarint() + this.pos : this.pos + 1;
  }
  /**
   * Advance to the next field. Returns the field number, or 0 at end-of-message.
   * @param {number} [end]
   */
  nextField(end = this.length) {
    if (this.pos === this._valueStart) this.skip(this.type);
    if (this.pos >= end) return 0;
    const tag = this.readVarint();
    this.type = tag & 7;
    this._valueStart = this.pos;
    return tag >>> 3;
  }
  /** @param {number} val */
  skip(val) {
    const type = val & 7;
    if (type === PBF_VARINT) while (this.buf[this.pos++] > 127) {
    }
    else if (type === PBF_BYTES) this.pos = this.readVarint() + this.pos;
    else if (type === PBF_FIXED32) this.pos += 4;
    else if (type === PBF_FIXED64) this.pos += 8;
    else throw new Error(`Unimplemented type: ${type}`);
  }
};
function readVarintRemainder(l, s, p) {
  const buf = p.buf;
  let h2, b2;
  b2 = buf[p.pos++];
  h2 = (b2 & 112) >> 4;
  if (b2 < 128) return toNum(l, h2, s);
  b2 = buf[p.pos++];
  h2 |= (b2 & 127) << 3;
  if (b2 < 128) return toNum(l, h2, s);
  b2 = buf[p.pos++];
  h2 |= (b2 & 127) << 10;
  if (b2 < 128) return toNum(l, h2, s);
  b2 = buf[p.pos++];
  h2 |= (b2 & 127) << 17;
  if (b2 < 128) return toNum(l, h2, s);
  b2 = buf[p.pos++];
  h2 |= (b2 & 127) << 24;
  if (b2 < 128) return toNum(l, h2, s);
  b2 = buf[p.pos++];
  h2 |= (b2 & 1) << 31;
  if (b2 < 128) return toNum(l, h2, s);
  throw new Error("Expected varint not more than 10 bytes");
}
function toNum(low, high, isSigned) {
  return isSigned ? high * 4294967296 + (low >>> 0) : (high >>> 0) * 4294967296 + (low >>> 0);
}
function readUtf8(buf, pos, end) {
  let str = "";
  for (let i2 = pos; i2 < end; i2++) {
    let c = buf[i2];
    if (c > 127) {
      const b1 = buf[i2 + 1] ^ 128;
      const b2 = buf[i2 + 2] ^ 128;
      if (c >= 194 && c < 224 && b1 < 64 && i2 + 1 < end) {
        c = (c & 31) << 6 | b1;
        i2++;
      } else if ((c & 240) === 224 && b1 < 64 && b2 < 64 && i2 + 2 < end && (c = (c & 15) << 12 | b1 << 6 | b2) >= 2048 && (c < 55296 || c > 57343)) {
        i2 += 2;
      } else {
        return utf8TextDecoder.decode(buf.subarray(pos, end));
      }
    }
    str += String.fromCharCode(c);
  }
  return str;
}

// dist/shared-2PX73BAL.js
function projectGeometry(feature, view) {
  const scale = view.size * view.magnification / feature.extent;
  const left = view.offsetX * view.size;
  const top = view.offsetY * view.size;
  if (!(feature.extent > 0) || ![feature.extent, scale, left, top].every(Number.isFinite)) {
    return [];
  }
  return feature.loadGeometry().map((ring) => ring.map(({ x: x3, y: y2 }) => ({ x: x3 * scale - left, y: y2 * scale - top })));
}
var MARGIN = 32;
function misses(vertices, size) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const { x: x3, y: y2 } of vertices) {
    minX = Math.min(minX, x3);
    minY = Math.min(minY, y2);
    maxX = Math.max(maxX, x3);
    maxY = Math.max(maxY, y2);
  }
  return maxX < -MARGIN || maxY < -MARGIN || minX > size + MARGIN || minY > size + MARGIN;
}
function tracePath(path, feature, view) {
  const closed = feature.type === 3;
  const minStep = 0.25 / view.pixelRatio;
  for (const vertices of projectGeometry(feature, view)) {
    const first = vertices[0];
    if (!first || misses(vertices, view.size)) {
      continue;
    }
    path.moveTo(first.x, first.y);
    let previous = first;
    const last = vertices.length - 1;
    for (let i2 = 1; i2 <= last; i2++) {
      const vertex = vertices[i2];
      const step = Math.abs(vertex.x - previous.x) + Math.abs(vertex.y - previous.y);
      if (step >= minStep || i2 === last) {
        path.lineTo(vertex.x, vertex.y);
        previous = vertex;
      }
    }
    if (closed) {
      path.closePath();
    }
  }
}
function clipLine(vertices, size) {
  const runs = [];
  let run = [];
  for (let i2 = 1; i2 < vertices.length; i2++) {
    const a = vertices[i2 - 1];
    const b2 = vertices[i2];
    const dx = b2.x - a.x;
    const dy = b2.y - a.y;
    let enter = 0;
    let leave = 1;
    for (const [delta, distance] of [
      [-dx, a.x],
      [dx, size - a.x],
      [-dy, a.y],
      [dy, size - a.y]
    ]) {
      if (delta === 0) {
        if (distance < 0) {
          leave = -1;
        }
      } else if (delta < 0) {
        enter = Math.max(enter, distance / delta);
      } else {
        leave = Math.min(leave, distance / delta);
      }
    }
    if (enter > leave) {
      continue;
    }
    if (enter > 0 || run.length === 0) {
      run = [{ x: a.x + dx * enter, y: a.y + dy * enter }];
      runs.push(run);
    }
    run.push({ x: a.x + dx * leave, y: a.y + dy * leave });
    if (leave < 1) {
      run = [];
    }
  }
  return runs;
}
function interpolate(stops, zoom, base = 1.6) {
  let [lowZoom, lowValue] = stops[0];
  if (zoom <= lowZoom) {
    return lowValue;
  }
  for (const [highZoom, highValue] of stops) {
    if (zoom <= highZoom) {
      const t = (base ** (zoom - lowZoom) - 1) / (base ** (highZoom - lowZoom) - 1);
      return lowValue + (highValue - lowValue) * t;
    }
    [lowZoom, lowValue] = [highZoom, highValue];
  }
  return lowValue;
}
var PADDING = 2;
var MARKER_SIZE = 6;
var LINE_HEIGHT = 1.15;
var WRAP_EMS = 9;
var MAX_LINE_ATTEMPTS = 24;
var LabelPlacer = class {
  #context;
  #size;
  #fontFamily;
  #halo;
  #boxes = [];
  constructor(context, size, fontFamily, halo) {
    this.#context = context;
    this.#size = size;
    this.#fontFamily = fontFamily;
    this.#halo = halo;
  }
  placeAll(labels) {
    const context = this.#context;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.lineJoin = "round";
    context.setLineDash([]);
    const seen = /* @__PURE__ */ new Set();
    for (const label of [...labels].sort((a, b2) => a.priority - b2.priority)) {
      const key = `${label.kind}/${label.text}`;
      if (!label.text || seen.has(key)) {
        continue;
      }
      context.font = `${label.italic ? "italic " : ""}${label.fontWeight} ${label.fontSize}px ${this.#fontFamily}`;
      const placed = label.kind === "point" ? this.#placePoint(label) : label.kind === "line" ? this.#placeAlongLine(label) : this.#placeShield(label);
      if (placed) {
        seen.add(key);
      }
    }
  }
  #placePoint(label) {
    const { anchor, fontSize, marker } = label;
    const size = this.#size;
    if (anchor.x < 0 || anchor.y < 0 || anchor.x >= size || anchor.y >= size) {
      return false;
    }
    const lines = this.#wrap(label.text, fontSize * WRAP_EMS);
    const width = Math.max(...lines.map((line) => this.#context.measureText(line).width));
    const lineHeight = fontSize * LINE_HEIGHT;
    const markerSpace = marker ? MARKER_SIZE + 2 : 0;
    const height = lines.length * lineHeight + markerSpace;
    const halfWidth = width / 2 + PADDING;
    const halfHeight = height / 2 + PADDING;
    if (halfWidth * 2 > size || halfHeight * 2 > size) {
      return false;
    }
    const x3 = Math.min(Math.max(anchor.x, halfWidth), size - halfWidth);
    const wantedY = marker ? anchor.y - MARKER_SIZE / 2 + height / 2 : anchor.y;
    const y2 = Math.min(Math.max(wantedY, halfHeight), size - halfHeight);
    const box = {
      left: x3 - halfWidth,
      top: y2 - halfHeight,
      right: x3 + halfWidth,
      bottom: y2 + halfHeight
    };
    if (!this.#claim([box])) {
      return false;
    }
    const top = y2 - height / 2;
    if (marker) {
      const half = MARKER_SIZE / 2;
      const markerX = Math.min(Math.max(anchor.x, half + 1), size - half - 1);
      this.#context.fillStyle = this.#halo;
      this.#context.fillRect(markerX - half - 1, top - 1, MARKER_SIZE + 2, MARKER_SIZE + 2);
      this.#context.fillStyle = marker;
      this.#context.fillRect(markerX - half, top, MARKER_SIZE, MARKER_SIZE);
    }
    lines.forEach((line, i2) => {
      this.#drawText(line, x3, top + markerSpace + (i2 + 0.5) * lineHeight, label);
    });
    return true;
  }
  #placeAlongLine(label) {
    const { fontSize } = label;
    const width = this.#context.measureText(label.text).width + PADDING * 2;
    return this.#tryPositions(label.lines, width, (start, middle, end) => {
      const chord = Math.hypot(end.x - start.x, end.y - start.y);
      const sag = Math.abs(
        (end.x - start.x) * (middle.y - start.y) - (end.y - start.y) * (middle.x - start.x)
      ) / chord;
      if (chord < width * 0.97 || sag > fontSize * 0.3) {
        return false;
      }
      const boxes = [];
      const half = fontSize * 0.6 + PADDING / 2;
      const count = Math.max(2, Math.ceil(width / fontSize));
      for (let i2 = 0; i2 <= count; i2++) {
        const x3 = start.x + (end.x - start.x) * i2 / count;
        const y2 = start.y + (end.y - start.y) * i2 / count;
        boxes.push({ left: x3 - half, top: y2 - half, right: x3 + half, bottom: y2 + half });
      }
      if (!this.#claim(boxes)) {
        return false;
      }
      let angle = Math.atan2(end.y - start.y, end.x - start.x);
      if (Math.abs(angle) > Math.PI / 2) {
        angle += Math.PI;
      }
      const context = this.#context;
      context.save();
      try {
        context.translate((start.x + end.x) / 2, (start.y + end.y) / 2);
        context.rotate(angle);
        this.#drawText(label.text, 0, 0, label);
      } finally {
        context.restore();
      }
      return true;
    });
  }
  #placeShield(label) {
    const width = this.#context.measureText(label.text).width + 6;
    const height = label.fontSize + 4;
    return this.#tryPositions(label.lines, 1, (_start, { x: x3, y: y2 }) => {
      const left = x3 - width / 2;
      const top = y2 - height / 2;
      const box = {
        left: left - 1,
        top: top - 1,
        right: left + width + 1,
        bottom: top + height + 1
      };
      if (!this.#claim([box])) {
        return false;
      }
      const context = this.#context;
      context.fillStyle = label.fill;
      context.fillRect(left, top, width, height);
      context.strokeStyle = label.outline;
      context.lineWidth = 1;
      context.strokeRect(left, top, width, height);
      context.fillStyle = label.color;
      context.fillText(label.text, x3, y2 + 0.5);
      return true;
    });
  }
  /** Offers stretches of the given length, the middle of the longest line first. */
  #tryPositions(lines, length, accept) {
    const runs = lines.flatMap((line) => clipLine(line, this.#size)).map((run) => new Polyline(run)).filter((run) => run.length >= length).sort((a, b2) => b2.length - a.length);
    let attempts = 0;
    for (const run of runs) {
      const slack = (run.length - length) / 2;
      const step = Math.max(length / 2, 12);
      for (let shift = 0; shift <= slack; shift = shift > 0 ? -shift : step - shift) {
        if (++attempts > MAX_LINE_ATTEMPTS) {
          return false;
        }
        const center = run.length / 2 + shift;
        const half = length / 2;
        if (accept(run.at(center - half), run.at(center), run.at(center + half))) {
          return true;
        }
      }
    }
    return false;
  }
  /** Reserves space, unless it is taken or leaves the tile. */
  #claim(boxes) {
    const free = boxes.every(
      (box) => box.left >= 0 && box.top >= 0 && box.right <= this.#size && box.bottom <= this.#size && !this.#boxes.some(
        (other) => box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top
      )
    );
    if (free) {
      this.#boxes.push(...boxes);
    }
    return free;
  }
  #wrap(text, maxWidth) {
    const lines = [];
    let line = "";
    for (const word of text.split(/\s+/)) {
      const longer = line ? `${line} ${word}` : word;
      if (line && this.#context.measureText(longer).width > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = longer;
      }
    }
    lines.push(line);
    return lines;
  }
  #drawText(text, x3, y2, { color, fontSize }) {
    const context = this.#context;
    context.strokeStyle = this.#halo;
    context.lineWidth = Math.max(2, fontSize / 4);
    context.strokeText(text, x3, y2);
    context.fillStyle = color;
    context.fillText(text, x3, y2);
  }
};
var Polyline = class {
  length;
  #vertices;
  #distances = [0];
  constructor(vertices) {
    this.#vertices = vertices;
    let length = 0;
    for (let i2 = 1; i2 < vertices.length; i2++) {
      const a = vertices[i2 - 1];
      const b2 = vertices[i2];
      length += Math.hypot(b2.x - a.x, b2.y - a.y);
      this.#distances.push(length);
    }
    this.length = length;
  }
  at(distance) {
    const next = this.#distances.findIndex((d2) => d2 >= distance);
    const end = next < 0 ? this.#vertices.length - 1 : Math.max(next, 1);
    const a = this.#vertices[end - 1];
    const b2 = this.#vertices[end];
    const from = this.#distances[end - 1];
    const span = this.#distances[end] - from;
    const t = span > 0 ? Math.min(Math.max((distance - from) / span, 0), 1) : 0;
    return { x: a.x + (b2.x - a.x) * t, y: a.y + (b2.y - a.y) * t };
  }
};
var REQUIRED_LAYERS = ["earth", "roads"];
function property(properties, key) {
  return properties[`pmap:${key}`] ?? properties[key];
}
function textProperty(properties, key) {
  const value = property(properties, key);
  return value === void 0 ? "" : String(value);
}
function numberProperty(properties, key) {
  const value = Number(property(properties, key) ?? Number.NaN);
  return Number.isFinite(value) ? value : void 0;
}
var ROAD_BY_DETAIL = /* @__PURE__ */ new Map([
  ["motorway", "motorway"],
  ["trunk", "trunk"],
  ["primary", "primary"],
  ["secondary", "secondary"],
  ["tertiary", "secondary"],
  ["residential", "local"],
  ["unclassified", "local"],
  ["living_street", "local"],
  ["road", "local"],
  ["service", "service"]
]);
var ROAD_BY_KIND = /* @__PURE__ */ new Map([
  ["highway", "motorway"],
  ["major_road", "primary"],
  ["medium_road", "secondary"],
  ["minor_road", "local"],
  ["path", "path"],
  ["other", "path"]
]);
var RAILWAY_TAGS = /* @__PURE__ */ new Set([
  "rail",
  "narrow_gauge",
  "light_rail",
  "subway",
  "tram",
  "monorail",
  "funicular",
  "preserved"
]);
function classifyLine(properties) {
  const kind = textProperty(properties, "kind");
  const detail = textProperty(properties, "kind_detail").replace(/_link$/, "");
  if (kind === "rail" || RAILWAY_TAGS.has(textProperty(properties, "railway"))) {
    return textProperty(properties, "service") ? "railService" : "rail";
  }
  if (kind === "ferry") {
    return "ferry";
  }
  if (detail === "runway" || detail === "taxiway") {
    return detail;
  }
  return ROAD_BY_KIND.has(kind) ? ROAD_BY_DETAIL.get(detail) ?? ROAD_BY_KIND.get(kind) : void 0;
}
function isLink(properties) {
  return Boolean(property(properties, "is_link")) || Number(property(properties, "link") ?? 0) > 0 || textProperty(properties, "kind_detail").endsWith("_link");
}
function elevationOf(properties) {
  const level = Number(properties["pmap:level"] ?? 0);
  if (level < 0 || property(properties, "is_tunnel")) {
    return -1;
  }
  return level > 0 || property(properties, "is_bridge") ? 1 : 0;
}
var LAND_FILLS = [
  ["reserve", ["nature_reserve", "national_park", "protected_area"]],
  ["residential", ["residential", "urban_area", "neighbourhood"]],
  ["farmland", ["farmland", "farmyard", "orchard", "vineyard"]],
  ["scrub", ["scrub", "heath", "shrub", "grassland"]],
  ["sand", ["sand", "beach", "barren", "desert", "bare_rock", "scree"]],
  ["forest", ["forest", "wood"]],
  ["wetland", ["wetland", "marsh"]],
  ["glacier", ["glacier"]],
  ["military", ["military", "naval_base", "airfield"]],
  ["aerodrome", ["aerodrome"]],
  ["industrial", ["industrial", "railway", "quarry", "port", "landfill"]],
  ["commercial", ["commercial", "retail"]],
  ["institution", ["school", "university", "college", "kindergarten", "hospital"]],
  [
    "park",
    [
      "park",
      "garden",
      "grass",
      "meadow",
      "village_green",
      "recreation_ground",
      "golf_course",
      "allotments",
      "cemetery",
      "playground",
      "pitch",
      "zoo"
    ]
  ],
  ["pedestrian", ["pedestrian", "footway", "platform", "pier", "dam"]],
  ["runway", ["runway", "taxiway", "apron"]]
];
var LAND_FILL_ORDER = LAND_FILLS.map(([key]) => key);
var FILL_BY_KIND = new Map(
  LAND_FILLS.flatMap(([key, kinds]) => kinds.map((kind) => [kind, key]))
);
function classifyLand(properties) {
  return FILL_BY_KIND.get(textProperty(properties, "kind"));
}
function classifyBoundary(properties) {
  const kind = textProperty(properties, "kind");
  const level = numberProperty(properties, "min_admin_level") ?? numberProperty(properties, "kind_detail");
  if (kind === "country" || level !== void 0 && level <= 2) {
    return "country";
  }
  return kind === "region" || level !== void 0 && level <= 4 ? "region" : "local";
}
function classifyPlace(properties) {
  const kind = textProperty(properties, "kind");
  switch (kind) {
    case "country":
    case "neighbourhood":
      return kind;
    case "region":
    case "state":
      return "region";
    case "city":
    case "town":
    case "village":
      return kind;
    case "locality": {
      const detail = textProperty(properties, "kind_detail");
      return detail === "city" || detail === "town" ? detail : "village";
    }
    default:
      return void 0;
  }
}
var POI_MIN_ZOOM = /* @__PURE__ */ new Map([
  ["station", 11],
  ["train_station", 11],
  ["halt", 12],
  ["aerodrome", 10],
  ["national_park", 9],
  ["peak", 12],
  ["fort", 14],
  ["park", 14],
  ["university", 14],
  ["hospital", 15],
  ["college", 15],
  ["stadium", 15],
  ["bus_station", 15]
]);
function poiMinZoom(kind) {
  return POI_MIN_ZOOM.get(kind);
}
function isStation(kind) {
  return kind === "station" || kind === "train_station" || kind === "halt";
}
var ROAD_WIDTHS = {
  motorway: [
    [3, 0.5],
    [8, 1.5],
    [12, 3],
    [15, 7],
    [18, 20]
  ],
  trunk: [
    [5, 0.5],
    [8, 1.3],
    [12, 2.6],
    [15, 6.5],
    [18, 18]
  ],
  primary: [
    [7, 0.6],
    [10, 1.2],
    [12, 2.1],
    [15, 5.5],
    [18, 16]
  ],
  secondary: [
    [8, 0.4],
    [12, 1.5],
    [15, 4.5],
    [18, 14]
  ],
  local: [
    [11, 0.4],
    [13, 1],
    [15, 3],
    [18, 11]
  ],
  service: [
    [13, 0.5],
    [15, 1.6],
    [18, 7]
  ],
  path: [
    [13, 0.6],
    [15, 1],
    [18, 2.5]
  ]
};
var CASING_WIDTH = [
  [9, 0],
  [11, 0.4],
  [15, 0.8],
  [18, 1.4]
];
var ROAD_ORDER = [
  "service",
  "local",
  "secondary",
  "primary",
  "trunk",
  "motorway"
];
var LINK_WIDTH_RATIO = 0.65;
var TUNNEL_OPACITY = 0.45;
var RAIL_WIDTH = [
  [9, 0.7],
  [13, 1.2],
  [16, 1.8],
  [18, 3]
];
var RAIL_TIES_ZOOM = 10;
var RAIL_BAND_ZOOM = 14;
var RIVER_WIDTH = [
  [8, 0.5],
  [12, 1.4],
  [15, 3.5],
  [18, 10]
];
var STREAM_WIDTH = [
  [12, 0.5],
  [15, 1.4],
  [18, 4]
];
var AEROWAY_WIDTHS = {
  runway: [
    [9, 1],
    [12, 4],
    [15, 20],
    [18, 90]
  ],
  taxiway: [
    [12, 0.7],
    [15, 5],
    [18, 24]
  ]
};
var BUILDING_ZOOM = 12.5;
var BUILDING_OUTLINE_ZOOM = 14;
var PLACE_STYLES = {
  country: {
    priority: 0,
    size: [
      [1, 10],
      [6, 15]
    ],
    weight: 600,
    from: 0,
    to: 7
  },
  city: {
    priority: 10,
    size: [
      [4, 10.5],
      [9, 14],
      [14, 18]
    ],
    weight: 600,
    from: 3,
    to: 17
  },
  region: {
    priority: 25,
    size: [
      [4, 9.5],
      [8, 12]
    ],
    weight: 500,
    from: 4,
    to: 8
  },
  town: {
    priority: 30,
    size: [
      [7, 10],
      [12, 13],
      [15, 15]
    ],
    weight: 600,
    from: 6,
    to: 18
  },
  village: {
    priority: 60,
    size: [
      [10, 9.5],
      [15, 12.5]
    ],
    weight: 500,
    from: 10,
    to: 20
  },
  neighbourhood: {
    priority: 70,
    size: [
      [12, 9.5],
      [16, 12]
    ],
    weight: 500,
    from: 12,
    to: 20
  }
};
var MAX_POPULATION_RANK = 20;
var LARGE_CITY_RANK = 12;
var LARGE_CITY_EXTRA_SIZE = 1.5;
var STATION_LABEL = { priority: 22, fontSize: 11, fontWeight: 600 };
var POI_LABEL = { priority: 80, fontSize: 10, fontWeight: 400 };
var WATER_LABEL = { priority: 45, fontSize: 11, fontWeight: 500 };
var WATERWAY_LABEL = { priority: 55, fontSize: 10.5, fontWeight: 500 };
var WATERWAY_LABEL_ZOOM = 11;
var SHIELD_LABEL = { priority: 35, fontSize: 8.5, fontWeight: 600 };
var SHIELD_ZOOM = 7;
var MAX_SHIELD_LENGTH = 8;
var MAX_SHIELD_ROAD_RANK = 3;
var ROAD_LABEL = { priority: 50, fontSize: 10.5, fontWeight: 500 };
var MINOR_ROAD_LABEL = { ...ROAD_LABEL, fontSize: 9.5 };
var MAX_LARGE_LABEL_ROAD_RANK = 4;
var ROAD_LABEL_ZOOMS = {
  motorway: 11,
  trunk: 11,
  primary: 12,
  secondary: 13,
  local: 14,
  service: 16
};
function renderVectorTile(context, bytes, options) {
  const { theme, level, tileSize, pixelRatio, language, offset } = options;
  const { layers } = new VectorTile(
    new PbfReader(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes))
  );
  const zoom = level + Math.log2(tileSize / 512);
  const frame = {
    context,
    theme,
    zoom,
    language,
    view: {
      size: tileSize,
      magnification: 2 ** (offset?.levels ?? 0),
      offsetX: offset?.x ?? 0,
      offsetY: offset?.y ?? 0,
      pixelRatio
    }
  };
  context.save();
  try {
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.lineJoin = "round";
    context.clearRect(0, 0, tileSize, tileSize);
    context.fillStyle = theme.background;
    context.fillRect(0, 0, tileSize, tileSize);
    fillLayer(frame, layers.earth, theme.earth);
    drawLand(frame, [layers.landcover, layers.natural, layers.landuse]);
    drawWater(frame, layers);
    const lines = collectLines([layers.roads, layers.transit]);
    drawAeroways(frame, lines);
    drawRoads(frame, lines, -1);
    drawBuildings(frame, layers.buildings);
    drawRoads(frame, lines, 0);
    drawRoads(frame, lines, 1);
    drawBoundaries(frame, layers.boundaries);
    const labels = [
      ...placeLabels(frame, layers.places),
      ...poiLabels(frame, layers.pois),
      ...waterLabels(frame, layers),
      ...roadLabels(frame, lines)
    ];
    new LabelPlacer(context, tileSize, theme.fontFamily, theme.labelHalo).placeAll(labels);
  } finally {
    context.restore();
  }
}
function* featuresOf(layer) {
  for (let i2 = 0; i2 < (layer?.length ?? 0); i2++) {
    yield layer.feature(i2);
  }
}
function groupBy(items, keyOf) {
  const groups = /* @__PURE__ */ new Map();
  for (const item of items) {
    const key = keyOf(item);
    if (key !== void 0) {
      const group = groups.get(key);
      if (group) {
        group.push(item);
      } else {
        groups.set(key, [item]);
      }
    }
  }
  return groups;
}
function pathOf(features, view) {
  const path = new Path2D();
  for (const feature of features) {
    tracePath(path, feature, view);
  }
  return path;
}
function isPolygon(feature) {
  return feature.type === 3;
}
function isLine(feature) {
  return feature.type === 2;
}
function polygonsOf(layer) {
  return [...featuresOf(layer)].filter(isPolygon);
}
function fillLayer({ context, view }, layer, color) {
  const polygons = polygonsOf(layer);
  if (polygons.length > 0) {
    context.fillStyle = color;
    context.fill(pathOf(polygons, view));
  }
}
function stroke({ context }, path, { color, width, dash, cap }) {
  context.strokeStyle = color;
  context.lineWidth = width;
  context.lineCap = cap ?? "butt";
  context.setLineDash(dash ?? []);
  context.stroke(path);
}
function drawLand(frame, layers) {
  const { context, theme, view } = frame;
  const groups = groupBy(layers.flatMap(polygonsOf), ({ properties }) => classifyLand(properties));
  for (const key of LAND_FILL_ORDER) {
    const group = groups.get(key);
    if (group) {
      context.fillStyle = theme[key];
      context.fill(pathOf(group, view));
    }
  }
}
function drawWater(frame, layers) {
  const { theme, view, zoom } = frame;
  const waterways = [layers.water, layers.physical_line].flatMap(
    (layer) => [...featuresOf(layer)].filter(isLine)
  );
  const groups = groupBy(
    waterways,
    ({ properties }) => ["river", "canal"].includes(textProperty(properties, "kind")) ? "river" : "stream"
  );
  for (const [key, widths] of [
    ["stream", STREAM_WIDTH],
    ["river", RIVER_WIDTH]
  ]) {
    const group = groups.get(key);
    if (group && zoom >= widths[0][0]) {
      stroke(frame, pathOf(group, view), {
        color: theme.waterway,
        width: interpolate(widths, zoom),
        cap: "round"
      });
    }
  }
  fillLayer(frame, layers.water, theme.water);
}
function collectLines(layers) {
  const lines = [];
  for (const feature of layers.flatMap((layer) => [...featuresOf(layer)])) {
    const line = isLine(feature) ? classifyLine(feature.properties) : void 0;
    if (line) {
      lines.push({ feature, line, elevation: elevationOf(feature.properties) });
    }
  }
  return lines;
}
function drawAeroways(frame, lines) {
  for (const key of ["taxiway", "runway"]) {
    const group = lines.filter(({ line }) => line === key).map(({ feature }) => feature);
    if (group.length > 0) {
      stroke(frame, pathOf(group, frame.view), {
        color: frame.theme.runway,
        width: interpolate(AEROWAY_WIDTHS[key], frame.zoom)
      });
    }
  }
}
function drawRoads(frame, lines, elevation) {
  const { context, theme, view, zoom } = frame;
  const groups = groupBy(
    lines.filter((line) => line.elevation === elevation),
    ({ feature, line }) => isLink(feature.properties) ? `${line}/link` : line
  );
  if (groups.size === 0) {
    return;
  }
  const featuresIn = (key) => groups.get(key)?.map(({ feature }) => feature);
  const tunnel = elevation < 0;
  context.save();
  try {
    if (tunnel) {
      context.globalAlpha = TUNNEL_OPACITY;
    }
    const roads = ROAD_ORDER.flatMap((road) => {
      const widths = ROAD_WIDTHS[road];
      if (zoom < widths[0][0]) {
        return [];
      }
      return [`${road}/link`, road].flatMap((key) => {
        const group = featuresIn(key);
        const width = interpolate(widths, zoom) * (key === road ? 1 : LINK_WIDTH_RATIO);
        return group ? [{ path: pathOf(group, view), width, road }] : [];
      });
    });
    const casing = interpolate(CASING_WIDTH, zoom);
    if (casing > 0) {
      for (const { path, width, road } of roads) {
        const key = road === "service" ? "local" : road;
        const style = { color: theme[`${key}Casing`], width: width + casing * 2 };
        stroke(frame, path, tunnel ? { ...style, dash: [4, 2] } : style);
      }
    }
    for (const { path, width, road } of roads) {
      const key = road === "service" ? "local" : road;
      const color = casing > 0 ? theme[key] : theme[road === "secondary" ? "secondaryCasing" : key];
      stroke(frame, path, { color, width, cap: elevation === 0 ? "round" : "butt" });
    }
    const paths = featuresIn("path");
    const pathWidths = ROAD_WIDTHS.path;
    if (paths && zoom >= pathWidths[0][0]) {
      const width = interpolate(pathWidths, zoom);
      stroke(frame, pathOf(paths, view), {
        color: theme.path,
        width,
        dash: [width * 3, width * 2]
      });
    }
    const ferries = featuresIn("ferry");
    if (ferries) {
      stroke(frame, pathOf(ferries, view), { color: theme.ferry, width: 1, dash: [4, 3] });
    }
    drawRailway(frame, featuresIn("railService"), 0.6);
    drawRailway(frame, featuresIn("rail"), 1);
  } finally {
    context.restore();
  }
}
function drawRailway(frame, features, emphasis) {
  if (!features) {
    return;
  }
  const { theme, view, zoom } = frame;
  const path = pathOf(features, view);
  const width = interpolate(RAIL_WIDTH, zoom) * emphasis;
  if (zoom >= RAIL_BAND_ZOOM && emphasis === 1) {
    const band = width + 1.6;
    stroke(frame, path, { color: theme.railway, width: band });
    stroke(frame, path, { color: theme.railwayGap, width: band - 1.4, dash: [7, 7] });
    return;
  }
  stroke(frame, path, { color: theme.railway, width });
  if (zoom >= RAIL_TIES_ZOOM) {
    const tie = Math.max(0.9, width * 0.8);
    stroke(frame, path, { color: theme.railway, width: width + 3.2 * emphasis, dash: [tie, 5] });
  }
}
function drawBuildings(frame, layer) {
  const { context, theme, view, zoom } = frame;
  if (zoom < BUILDING_ZOOM) {
    return;
  }
  const polygons = polygonsOf(layer);
  if (polygons.length === 0) {
    return;
  }
  const path = pathOf(polygons, view);
  context.fillStyle = theme.building;
  context.fill(path);
  if (zoom >= BUILDING_OUTLINE_ZOOM) {
    stroke(frame, path, { color: theme.buildingOutline, width: 0.6 });
  }
}
function drawBoundaries(frame, layer) {
  const { theme, view, zoom } = frame;
  const groups = groupBy(
    [...featuresOf(layer)].filter(isLine),
    ({ properties }) => classifyBoundary(properties)
  );
  const styles = [
    ["local", { color: theme.boundaryRegion, width: 0.6, dash: [2, 3] }, 8],
    [
      "region",
      { color: theme.boundaryRegion, width: zoom < 6 ? 0.7 : 1.1, dash: [6, 2, 1.5, 2] },
      3
    ],
    [
      "country",
      { color: theme.boundaryCountry, width: zoom < 6 ? 1.1 : 1.8, dash: [8, 2, 2, 2] },
      0
    ]
  ];
  for (const [key, style, minZoom] of styles) {
    const group = groups.get(key);
    if (group && zoom >= minZoom) {
      stroke(frame, pathOf(group, view), style);
    }
  }
}
function nameOf(properties, language) {
  const translated = language ? textProperty(properties, `name:${language}`) : "";
  return (translated || textProperty(properties, "name")).trim();
}
function isDue(properties, zoom) {
  return (numberProperty(properties, "min_zoom") ?? 0) <= zoom + 1;
}
function* pointsOf({ view }, layer) {
  for (const feature of featuresOf(layer)) {
    const anchor = feature.type === 1 ? projectGeometry(feature, view)[0]?.[0] : void 0;
    if (anchor) {
      yield { properties: feature.properties, anchor };
    }
  }
}
function* placeLabels(frame, layer) {
  const { theme, zoom, language } = frame;
  for (const { properties, anchor } of pointsOf(frame, layer)) {
    const place = classifyPlace(properties);
    if (!place || !isDue(properties, zoom)) {
      continue;
    }
    const { priority, size, weight, from, to } = PLACE_STYLES[place];
    if (zoom < from || zoom > to) {
      continue;
    }
    const rank = numberProperty(properties, "population_rank") ?? 0;
    const minor = place === "village" || place === "neighbourhood" || place === "region";
    yield {
      kind: "point",
      text: nameOf(properties, language),
      priority: priority + (MAX_POPULATION_RANK - Math.min(rank, MAX_POPULATION_RANK)) / 2,
      fontSize: interpolate(size, zoom, 1.01) + (place === "city" && rank >= LARGE_CITY_RANK ? LARGE_CITY_EXTRA_SIZE : 0),
      fontWeight: weight,
      color: minor ? theme.labelMinor : theme.labelPlace,
      anchor
    };
  }
}
function* poiLabels(frame, layer) {
  const { theme, zoom, language } = frame;
  for (const { properties, anchor } of pointsOf(frame, layer)) {
    const kind = textProperty(properties, "kind");
    const minZoom = poiMinZoom(kind);
    if (minZoom === void 0 || zoom < minZoom) {
      continue;
    }
    const station = isStation(kind);
    const color = station ? theme.labelStation : theme.labelMinor;
    yield {
      kind: "point",
      text: nameOf(properties, language),
      ...station ? STATION_LABEL : POI_LABEL,
      color,
      anchor,
      marker: color
    };
  }
}
function* waterLabels(frame, layers) {
  const { theme, zoom, language, view } = frame;
  const style = { italic: true, color: theme.labelWater };
  for (const layer of [layers.water, layers.physical_point]) {
    for (const { properties, anchor } of pointsOf(frame, layer)) {
      const kind = textProperty(properties, "kind");
      const relevant = ["ocean", "sea", "bay", "strait", "fjord", "lake", "water"].includes(kind);
      if (relevant && isDue(properties, zoom)) {
        const text = nameOf(properties, language);
        yield { ...style, kind: "point", text, ...WATER_LABEL, anchor };
      }
    }
  }
  if (zoom < WATERWAY_LABEL_ZOOM) {
    return;
  }
  for (const layer of [layers.water, layers.physical_line]) {
    for (const feature of featuresOf(layer)) {
      const text = isLine(feature) ? nameOf(feature.properties, language) : "";
      if (text) {
        const lines = projectGeometry(feature, view);
        yield { ...style, kind: "line", text, ...WATERWAY_LABEL, lines };
      }
    }
  }
}
function* roadLabels(frame, lines) {
  const { theme, view, zoom, language } = frame;
  for (const { feature, line } of lines) {
    const nameZoom = ROAD_LABEL_ZOOMS[line];
    if (nameZoom === void 0) {
      continue;
    }
    const { properties } = feature;
    const rank = ROAD_ORDER.length - ROAD_ORDER.indexOf(line);
    const shield = textProperty(properties, "shield_text") || textProperty(properties, "ref");
    if (shield && shield.length <= MAX_SHIELD_LENGTH && rank <= MAX_SHIELD_ROAD_RANK && zoom >= SHIELD_ZOOM) {
      yield {
        kind: "shield",
        text: shield,
        ...SHIELD_LABEL,
        priority: SHIELD_LABEL.priority + rank,
        color: theme.shieldText,
        fill: theme.shield,
        outline: theme.shieldOutline,
        lines: projectGeometry(feature, view)
      };
    }
    const text = zoom >= nameZoom ? nameOf(properties, language) : "";
    if (text) {
      yield {
        kind: "line",
        text,
        ...rank <= MAX_LARGE_LABEL_ROAD_RANK ? ROAD_LABEL : MINOR_ROAD_LABEL,
        priority: ROAD_LABEL.priority + rank,
        color: theme.labelRoad,
        lines: projectGeometry(feature, view)
      };
    }
  }
}

// dist/shared-NJFSGZ6Z.js
import { Credit } from "cesium";

// node_modules/fflate/esm/browser.js
var u8 = Uint8Array;
var u16 = Uint16Array;
var i32 = Int32Array;
var fleb = new u8([
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  1,
  1,
  1,
  1,
  2,
  2,
  2,
  2,
  3,
  3,
  3,
  3,
  4,
  4,
  4,
  4,
  5,
  5,
  5,
  5,
  0,
  /* unused */
  0,
  0,
  /* impossible */
  0
]);
var fdeb = new u8([
  0,
  0,
  0,
  0,
  1,
  1,
  2,
  2,
  3,
  3,
  4,
  4,
  5,
  5,
  6,
  6,
  7,
  7,
  8,
  8,
  9,
  9,
  10,
  10,
  11,
  11,
  12,
  12,
  13,
  13,
  /* unused */
  0,
  0
]);
var clim = new u8([16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]);
var freb = function(eb, start) {
  var b2 = new u16(31);
  for (var i2 = 0; i2 < 31; ++i2) {
    b2[i2] = start += 1 << eb[i2 - 1];
  }
  var r = new i32(b2[30]);
  for (var i2 = 1; i2 < 30; ++i2) {
    for (var j2 = b2[i2]; j2 < b2[i2 + 1]; ++j2) {
      r[j2] = j2 - b2[i2] << 5 | i2;
    }
  }
  return { b: b2, r };
};
var _a = freb(fleb, 2);
var fl = _a.b;
var revfl = _a.r;
fl[28] = 258, revfl[258] = 28;
var _b = freb(fdeb, 0);
var fd = _b.b;
var revfd = _b.r;
var rev = new u16(32768);
for (i = 0; i < 32768; ++i) {
  x = (i & 43690) >> 1 | (i & 21845) << 1;
  x = (x & 52428) >> 2 | (x & 13107) << 2;
  x = (x & 61680) >> 4 | (x & 3855) << 4;
  rev[i] = ((x & 65280) >> 8 | (x & 255) << 8) >> 1;
}
var x;
var i;
var hMap = (function(cd, mb, r) {
  var s = cd.length;
  var i2 = 0;
  var l = new u16(mb);
  for (; i2 < s; ++i2) {
    if (cd[i2])
      ++l[cd[i2] - 1];
  }
  var le = new u16(mb);
  for (i2 = 1; i2 < mb; ++i2) {
    le[i2] = le[i2 - 1] + l[i2 - 1] << 1;
  }
  var co;
  if (r) {
    co = new u16(1 << mb);
    var rvb = 15 - mb;
    for (i2 = 0; i2 < s; ++i2) {
      if (cd[i2]) {
        var sv = i2 << 4 | cd[i2];
        var r_1 = mb - cd[i2];
        var v2 = le[cd[i2] - 1]++ << r_1;
        for (var m = v2 | (1 << r_1) - 1; v2 <= m; ++v2) {
          co[rev[v2] >> rvb] = sv;
        }
      }
    }
  } else {
    co = new u16(s);
    for (i2 = 0; i2 < s; ++i2) {
      if (cd[i2]) {
        co[i2] = rev[le[cd[i2] - 1]++] >> 15 - cd[i2];
      }
    }
  }
  return co;
});
var flt = new u8(288);
for (i = 0; i < 144; ++i)
  flt[i] = 8;
var i;
for (i = 144; i < 256; ++i)
  flt[i] = 9;
var i;
for (i = 256; i < 280; ++i)
  flt[i] = 7;
var i;
for (i = 280; i < 288; ++i)
  flt[i] = 8;
var i;
var fdt = new u8(32);
for (i = 0; i < 32; ++i)
  fdt[i] = 5;
var i;
var flrm = /* @__PURE__ */ hMap(flt, 9, 1);
var fdrm = /* @__PURE__ */ hMap(fdt, 5, 1);
var max = function(a) {
  var m = a[0];
  for (var i2 = 1; i2 < a.length; ++i2) {
    if (a[i2] > m)
      m = a[i2];
  }
  return m;
};
var bits = function(d2, p, m) {
  var o = p / 8 | 0;
  return (d2[o] | d2[o + 1] << 8) >> (p & 7) & m;
};
var bits16 = function(d2, p) {
  var o = p / 8 | 0;
  return (d2[o] | d2[o + 1] << 8 | d2[o + 2] << 16) >> (p & 7);
};
var shft = function(p) {
  return (p + 7) / 8 | 0;
};
var slc = function(v2, s, e) {
  if (s == null || s < 0)
    s = 0;
  if (e == null || e > v2.length)
    e = v2.length;
  return new u8(v2.subarray(s, e));
};
var ec = [
  "unexpected EOF",
  "invalid block type",
  "invalid length/literal",
  "invalid distance",
  "stream finished",
  "no stream handler",
  ,
  // determined by compression function
  "no callback",
  "invalid UTF-8 data",
  "invalid extra field",
  "date not in range 1980-2099",
  "filename too long",
  "stream finishing",
  "invalid zip data",
  // determined by unknown compression method
  "comment too long"
];
var err = function(ind, msg, nt) {
  var e = new Error(msg || ec[ind]);
  e.code = ind;
  if (Error.captureStackTrace)
    Error.captureStackTrace(e, err);
  if (!nt)
    throw e;
  return e;
};
var inflt = function(dat, st, buf, dict) {
  var sl = dat.length, dl = dict ? dict.length : 0, tbts = sl * 8;
  var noBuf = !buf, fst = st.i;
  var resize = noBuf || fst != 2;
  var final = st.f || 0, pos = st.p || 0, bt = st.b || 0, lm = st.l, dm = st.d, lbt = st.m, dbt = st.n;
  if (!sl || final && !lm)
    return noBuf ? new u8(0) : buf.subarray(0, st.b || 0);
  if (noBuf)
    buf = new u8(sl * 3);
  var cbuf = function(l2) {
    var bl = buf.length;
    if (l2 > bl) {
      var nbuf = new u8(Math.max(bl * 2, l2));
      nbuf.set(buf);
      buf = nbuf;
    }
  };
  do {
    if (!lm) {
      final = bits(dat, pos, 1);
      var type = bits(dat, pos + 1, 3);
      pos += 3;
      if (!type) {
        var s = shft(pos) + 4, l = dat[s - 4] | dat[s - 3] << 8, t = s + l;
        if (t > sl) {
          if (fst)
            err(0);
          break;
        }
        if (resize)
          cbuf(bt + l);
        buf.set(dat.subarray(s, Math.min(t, s + buf.length - bt)), bt);
        st.b = bt += l, st.p = pos = t * 8, st.f = final;
        continue;
      } else if (type == 1)
        lm = flrm, dm = fdrm, lbt = 9, dbt = 5;
      else if (type == 2) {
        var hLit = bits(dat, pos, 31) + 257, hcLen = bits(dat, pos + 10, 15) + 4;
        var tl = hLit + bits(dat, pos + 5, 31) + 1;
        pos += 14;
        var ldt = new u8(tl);
        var clt = new u8(19);
        for (var i2 = 0; i2 < hcLen; ++i2) {
          clt[clim[i2]] = bits(dat, pos + i2 * 3, 7);
        }
        pos += hcLen * 3;
        var clb = max(clt), clbmsk = (1 << clb) - 1;
        var clm = hMap(clt, clb, 1);
        for (var i2 = 0; i2 < tl; ) {
          var r = clm[bits(dat, pos, clbmsk)];
          pos += r & 15;
          var s = r >> 4;
          if (s < 16) {
            ldt[i2++] = s;
          } else {
            var c = 0, n = 0;
            if (s == 16)
              n = 3 + bits(dat, pos, 3), pos += 2, c = ldt[i2 - 1];
            else if (s == 17)
              n = 3 + bits(dat, pos, 7), pos += 3;
            else if (s == 18)
              n = 11 + bits(dat, pos, 127), pos += 7;
            while (n--)
              ldt[i2++] = c;
          }
        }
        var lt = ldt.subarray(0, hLit), dt = ldt.subarray(hLit);
        lbt = max(lt);
        dbt = max(dt);
        lm = hMap(lt, lbt, 1);
        dm = hMap(dt, dbt, 1);
      } else
        err(1);
      if (pos > tbts) {
        if (fst)
          err(0);
        break;
      }
    }
    if (resize)
      cbuf(bt + 131072);
    var lms = (1 << lbt) - 1, dms = (1 << dbt) - 1;
    var lpos = pos;
    for (; ; lpos = pos) {
      var c = lm[bits16(dat, pos) & lms], sym = c >> 4;
      pos += c & 15;
      if (pos > tbts) {
        if (fst)
          err(0);
        break;
      }
      if (!c)
        err(2);
      if (sym < 256)
        buf[bt++] = sym;
      else if (sym == 256) {
        lpos = pos, lm = null;
        break;
      } else {
        var add = sym - 254;
        if (sym > 264) {
          var i2 = sym - 257, b2 = fleb[i2];
          add = bits(dat, pos, (1 << b2) - 1) + fl[i2];
          pos += b2;
        }
        var d2 = dm[bits16(dat, pos) & dms], dsym = d2 >> 4;
        if (!d2)
          err(3);
        pos += d2 & 15;
        var dt = fd[dsym];
        if (dsym > 3) {
          var b2 = fdeb[dsym];
          dt += bits16(dat, pos) & (1 << b2) - 1, pos += b2;
        }
        if (pos > tbts) {
          if (fst)
            err(0);
          break;
        }
        if (resize)
          cbuf(bt + 131072);
        var end = bt + add;
        if (bt < dt) {
          var shift = dl - dt, dend = Math.min(dt, end);
          if (shift + bt < 0)
            err(3);
          for (; bt < dend; ++bt)
            buf[bt] = dict[shift + bt];
        }
        for (; bt < end; ++bt)
          buf[bt] = buf[bt - dt];
      }
    }
    st.l = lm, st.p = lpos, st.b = bt, st.f = final;
    if (lm)
      final = 1, st.m = lbt, st.d = dm, st.n = dbt;
  } while (!final && (resize || bt < buf.length));
  return bt != buf.length && noBuf ? slc(buf, 0, bt) : buf.subarray(0, bt);
};
var et = /* @__PURE__ */ new u8(0);
var gzs = function(d2) {
  if (d2[0] != 31 || d2[1] != 139 || d2[2] != 8)
    err(6, "invalid gzip data");
  var flg = d2[3];
  var st = 10;
  if (flg & 4)
    st += (d2[10] | d2[11] << 8) + 2;
  for (var zs = (flg >> 3 & 1) + (flg >> 4 & 1); zs > 0; zs -= !d2[st++])
    ;
  return st + (flg & 2);
};
var gzl = function(d2) {
  var l = d2.length;
  return (d2[l - 4] | d2[l - 3] << 8 | d2[l - 2] << 16 | d2[l - 1] << 24) >>> 0;
};
var zls = function(d2, dict) {
  if ((d2[0] & 15) != 8 || d2[0] >> 4 > 7 || (d2[0] << 8 | d2[1]) % 31)
    err(6, "invalid zlib data");
  if ((d2[1] >> 5 & 1) == +!dict)
    err(6, "invalid zlib data: " + (d2[1] & 32 ? "need" : "unexpected") + " dictionary");
  return (d2[1] >> 3 & 4) + 2;
};
function inflateSync(data, opts) {
  return inflt(data, { i: 2 }, opts && opts.out, opts && opts.dictionary);
}
function gunzipSync(data, opts) {
  var st = gzs(data), sc = data.length - st - 8, su = gzl(data);
  if (sc < 0 || su > sc * 1032)
    err(6, "invalid gzip data");
  return inflt(data.subarray(st, -8), { i: 2 }, opts && opts.out || new u8(su), opts && opts.dictionary);
}
function unzlibSync(data, opts) {
  return inflt(data.subarray(zls(data, opts && opts.dictionary), -4), { i: 2 }, opts && opts.out, opts && opts.dictionary);
}
function decompressSync(data, opts) {
  return data[0] == 31 && data[1] == 139 && data[2] == 8 ? gunzipSync(data, opts) : (data[0] & 15) != 8 || data[0] >> 4 > 7 || (data[0] << 8 | data[1]) % 31 ? inflateSync(data, opts) : unzlibSync(data, opts);
}
var td = typeof TextDecoder != "undefined" && /* @__PURE__ */ new TextDecoder();
var tds = 0;
try {
  td.decode(et, { stream: true });
  tds = 1;
} catch (e) {
}

// node_modules/pmtiles/dist/esm/index.js
var j = Object.defineProperty;
var S = Math.pow;
var d = (o, t) => j(o, "name", { value: t, configurable: true });
var h = (o, t, e) => new Promise((r, n) => {
  var s = (c) => {
    try {
      a(e.next(c));
    } catch (l) {
      n(l);
    }
  }, i2 = (c) => {
    try {
      a(e.throw(c));
    } catch (l) {
      n(l);
    }
  }, a = (c) => c.done ? r(c.value) : Promise.resolve(c.value).then(s, i2);
  a((e = e.apply(o, t)).next());
});
var re = d((o, t) => {
  let e = false, r = "", n = L.GridLayer.extend({ createTile: d((s, i2) => {
    let a = document.createElement("img"), c = new AbortController(), l = c.signal;
    return a.cancel = () => {
      c.abort();
    }, e || (o.getHeader().then((u) => {
      u.tileType === 1 || u.tileType === 6 ? console.error("Error: archive contains vector tiles, but leafletRasterLayer is for displaying raster tiles. See https://github.com/protomaps/PMTiles/tree/main/js for details.") : u.tileType === 2 ? r = "image/png" : u.tileType === 3 ? r = "image/jpeg" : u.tileType === 4 ? r = "image/webp" : u.tileType === 5 && (r = "image/avif");
    }), e = true), o.getZxy(s.z, s.x, s.y, l).then((u) => {
      if (u) {
        let m = new Blob([u.data], { type: r }), g = window.URL.createObjectURL(m);
        a.src = g;
      } else a.style.display = "none";
      a.cancel = void 0, i2(void 0, a);
    }).catch((u) => {
      if (u.name !== "AbortError") throw u;
    }), a;
  }, "createTile"), _removeTile: d(function(s) {
    let i2 = this._tiles[s];
    i2 && (i2.el.cancel && i2.el.cancel(), i2.el.src && window.URL.revokeObjectURL(i2.el.src), i2.el.width = 0, i2.el.height = 0, i2.el.deleted = true, L.DomUtil.remove(i2.el), delete this._tiles[s], this.fire("tileunload", { tile: i2.el, coords: this._keyToTileCoords(s) }));
  }, "_removeTile") });
  return new n(t);
}, "leafletRasterLayer");
var z = d((o) => (t, e) => {
  if (e instanceof AbortController) return o(t, e);
  let r = new AbortController();
  return o(t, r).then((n) => e(void 0, n.data, n.cacheControl || "", n.expires || ""), (n) => e(n)).catch((n) => e(n)), { cancel: d(() => r.abort(), "cancel") };
}, "v3compat");
var A = class A2 {
  constructor(t) {
    this.tilev4 = d((t2, e) => h(this, null, function* () {
      if (t2.type === "json") {
        let g = t2.url.substr(10), p = this.tiles.get(g);
        if (p || (p = new w(g), this.tiles.set(g, p)), this.metadata) {
          let K = yield p.getTileJson(t2.url);
          return e.signal.throwIfAborted(), { data: K };
        }
        let f = yield p.getHeader();
        return e.signal.throwIfAborted(), (f.minLon >= f.maxLon || f.minLat >= f.maxLat) && console.error(`Bounds of PMTiles archive ${f.minLon},${f.minLat},${f.maxLon},${f.maxLat} are not valid.`), { data: { tiles: [`${t2.url}/{z}/{x}/{y}`], minzoom: f.minZoom, maxzoom: f.maxZoom, bounds: [f.minLon, f.minLat, f.maxLon, f.maxLat] } };
      }
      let r = new RegExp(/pmtiles:\/\/(.+)\/(\d+)\/(\d+)\/(\d+)/), n = t2.url.match(r);
      if (!n) throw new Error("Invalid PMTiles protocol URL");
      let s = n[1], i2 = this.tiles.get(s);
      i2 || (i2 = new w(s), this.tiles.set(s, i2));
      let a = n[2], c = n[3], l = n[4], u = yield i2 == null ? void 0 : i2.getZxy(+a, +c, +l, e.signal);
      if (e.signal.throwIfAborted(), u) return { data: new Uint8Array(u.data), cacheControl: u.cacheControl, expires: u.expires };
      let m = yield i2.getHeader();
      if (m.tileType === 1 || m.tileType === 6) {
        if (this.errorOnMissingTile) throw new Error("Tile not found.");
        return { data: new Uint8Array() };
      }
      return { data: null };
    }), "tilev4");
    this.tile = z(this.tilev4);
    this.tiles = /* @__PURE__ */ new Map(), this.metadata = (t == null ? void 0 : t.metadata) || false, this.errorOnMissingTile = (t == null ? void 0 : t.errorOnMissingTile) || false;
  }
  add(t) {
    this.tiles.set(t.source.getKey(), t);
  }
  get(t) {
    return this.tiles.get(t);
  }
};
d(A, "Protocol");
function b(o, t) {
  return (t >>> 0) * 4294967296 + (o >>> 0);
}
d(b, "toNum");
function N(o, t) {
  let e = t.buf, r = e[t.pos++], n = (r & 112) >> 4;
  if (r < 128 || (r = e[t.pos++], n |= (r & 127) << 3, r < 128) || (r = e[t.pos++], n |= (r & 127) << 10, r < 128) || (r = e[t.pos++], n |= (r & 127) << 17, r < 128) || (r = e[t.pos++], n |= (r & 127) << 24, r < 128) || (r = e[t.pos++], n |= (r & 1) << 31, r < 128)) return b(o, n);
  throw new Error("Expected varint not more than 10 bytes");
}
d(N, "readVarintRemainder");
function x2(o) {
  let t = o.buf, e = t[o.pos++], r = e & 127;
  return e < 128 || (e = t[o.pos++], r |= (e & 127) << 7, e < 128) || (e = t[o.pos++], r |= (e & 127) << 14, e < 128) || (e = t[o.pos++], r |= (e & 127) << 21, e < 128) ? r : (e = t[o.pos], r |= (e & 15) << 28, N(r, o));
}
d(x2, "readVarint");
function I(o, t, e, r, n) {
  return n === 0 ? r !== 0 ? [o - 1 - e, o - 1 - t] : [e, t] : [t, e];
}
d(I, "rotate");
function q(o, t, e) {
  if (o > 26) throw new Error("Tile zoom level exceeds max safe number limit (26)");
  if (t >= 1 << o || e >= 1 << o) throw new Error("tile x/y outside zoom level bounds");
  let r = ((1 << o) * (1 << o) - 1) / 3, n = o - 1, [s, i2] = [t, e];
  for (let a = 1 << n; a > 0; a >>= 1) {
    let c = s & a, l = i2 & a;
    r += (3 * c ^ l) * (1 << n), [s, i2] = I(a, s, i2, c, l), n--;
  }
  return r;
}
d(q, "zxyToTileId");
function G(o) {
  let t = 3 * o + 1;
  return t < 4294967296 ? 31 - Math.clz32(t) : 63 - Math.clz32(t / 4294967296);
}
d(G, "tileIdToZ");
function ie(o) {
  let t = G(o) >> 1;
  if (t > 26) throw new Error("Tile zoom level exceeds max safe number limit (26)");
  let e = ((1 << t) * (1 << t) - 1) / 3, r = o - e, n = 0, s = 0, i2 = 1 << t;
  for (let a = 1; a < i2; a <<= 1) {
    let c = a & r / 2, l = a & (r ^ c);
    [n, s] = I(a, n, s, c, l), r = r / 2, n += c, s += l;
  }
  return [t, n, s];
}
d(ie, "tileIdToZxy");
var J = ((s) => (s[s.Unknown = 0] = "Unknown", s[s.None = 1] = "None", s[s.Gzip = 2] = "Gzip", s[s.Brotli = 3] = "Brotli", s[s.Zstd = 4] = "Zstd", s))(J || {});
function P(o, t) {
  return h(this, null, function* () {
    if (t === 1 || t === 0) return o;
    if (t === 2) {
      if (typeof globalThis.DecompressionStream == "undefined") return decompressSync(new Uint8Array(o));
      let e = new Response(o).body;
      if (!e) throw new Error("Failed to read response stream");
      let r = e.pipeThrough(new globalThis.DecompressionStream("gzip"));
      return new Response(r).arrayBuffer();
    }
    throw new Error("Compression method not supported");
  });
}
d(P, "defaultDecompress");
var O = ((a) => (a[a.Unknown = 0] = "Unknown", a[a.Mvt = 1] = "Mvt", a[a.Png = 2] = "Png", a[a.Jpeg = 3] = "Jpeg", a[a.Webp = 4] = "Webp", a[a.Avif = 5] = "Avif", a[a.Mlt = 6] = "Mlt", a))(O || {});
function _(o) {
  return o === 1 ? ".mvt" : o === 2 ? ".png" : o === 3 ? ".jpg" : o === 4 ? ".webp" : o === 5 ? ".avif" : o === 6 ? ".mlt" : "";
}
d(_, "tileTypeExt");
var Y = 127;
function Q(o, t) {
  let e = 0, r = o.length - 1;
  for (; e <= r; ) {
    let n = r + e >> 1, s = t - o[n].tileId;
    if (s > 0) e = n + 1;
    else if (s < 0) r = n - 1;
    else return o[n];
  }
  return r >= 0 && (o[r].runLength === 0 || t - o[r].tileId < o[r].runLength) ? o[r] : null;
}
d(Q, "findTile");
var T = class T2 {
  constructor(t) {
    this.file = t;
  }
  getKey() {
    return this.file.name;
  }
  getBytes(t, e) {
    return h(this, null, function* () {
      return { data: yield this.file.slice(t, t + e).arrayBuffer() };
    });
  }
};
d(T, "FileSource");
var D = class D2 {
  constructor(t, e = new Headers(), r = void 0) {
    var a, c;
    this.url = t, this.customHeaders = e, this.credentials = r, this.mustReload = false;
    let n = "";
    "navigator" in globalThis && (n = (c = (a = globalThis.navigator) == null ? void 0 : a.userAgent) != null ? c : "");
    let s = n.indexOf("Windows") > -1, i2 = /Chrome|Chromium|Edg|OPR|Brave/.test(n);
    this.chromeWindowsNoCache = false, s && i2 && (this.chromeWindowsNoCache = true);
  }
  getKey() {
    return this.url;
  }
  setHeaders(t) {
    this.customHeaders = t;
  }
  getBytes(t, e, r, n) {
    return h(this, null, function* () {
      let s, i2;
      r ? i2 = r : (s = new AbortController(), i2 = s.signal);
      let a = new Headers(this.customHeaders);
      a.set("range", `bytes=${t}-${t + e - 1}`);
      let c;
      this.mustReload ? c = "reload" : this.chromeWindowsNoCache && (c = "no-store");
      let l = yield fetch(this.url, { signal: i2, cache: c, headers: a, credentials: this.credentials });
      if (t === 0 && l.status === 416) {
        let p = l.headers.get("Content-Range");
        if (!p || !p.startsWith("bytes */")) throw new Error("Missing content-length on 416 response");
        let f = +p.substr(8);
        a.set("range", `bytes=0-${f - 1}`), l = yield fetch(this.url, { signal: i2, cache: "reload", headers: a, credentials: this.credentials });
      }
      let u = l.headers.get("Etag");
      if (u != null && u.startsWith("W/") && (u = null), l.status === 416 || n && u && u !== n) throw this.mustReload = true, new v(`Server returned non-matching ETag ${n} after one retry. Check browser extensions and servers for issues that may affect correct ETag headers.`);
      if (l.status >= 300) throw new Error(`Bad response code: ${l.status}`);
      let m = l.headers.get("Content-Length");
      if (l.status === 200 && (!m || +m > e)) throw s && s.abort(), new Error("Server returned no content-length header or content-length exceeding request. Check that your storage backend supports HTTP Byte Serving.");
      return { data: yield l.arrayBuffer(), etag: u || void 0, cacheControl: l.headers.get("Cache-Control") || void 0, expires: l.headers.get("Expires") || void 0 };
    });
  }
};
d(D, "FetchSource");
var E = D;
function y(o, t) {
  let e = o.getUint32(t + 4, true), r = o.getUint32(t + 0, true);
  return e * S(2, 32) + r;
}
d(y, "getUint64");
function X(o, t) {
  let e = new DataView(o), r = e.getUint8(7);
  if (r > 3) throw new Error(`Archive is spec version ${r} but this library supports up to spec version 3`);
  return { specVersion: r, rootDirectoryOffset: y(e, 8), rootDirectoryLength: y(e, 16), jsonMetadataOffset: y(e, 24), jsonMetadataLength: y(e, 32), leafDirectoryOffset: y(e, 40), leafDirectoryLength: y(e, 48), tileDataOffset: y(e, 56), tileDataLength: y(e, 64), numAddressedTiles: y(e, 72), numTileEntries: y(e, 80), numTileContents: y(e, 88), clustered: e.getUint8(96) === 1, internalCompression: e.getUint8(97), tileCompression: e.getUint8(98), tileType: e.getUint8(99), minZoom: e.getUint8(100), maxZoom: e.getUint8(101), minLon: e.getInt32(102, true) / 1e7, minLat: e.getInt32(106, true) / 1e7, maxLon: e.getInt32(110, true) / 1e7, maxLat: e.getInt32(114, true) / 1e7, centerZoom: e.getUint8(118), centerLon: e.getInt32(119, true) / 1e7, centerLat: e.getInt32(123, true) / 1e7, etag: t };
}
d(X, "bytesToHeader");
function Z(o) {
  let t = { buf: new Uint8Array(o), pos: 0 }, e = x2(t), r = [], n = 0;
  for (let s = 0; s < e; s++) {
    let i2 = x2(t);
    r.push({ tileId: n + i2, offset: 0, length: 0, runLength: 1 }), n += i2;
  }
  for (let s = 0; s < e; s++) r[s].runLength = x2(t);
  for (let s = 0; s < e; s++) r[s].length = x2(t);
  for (let s = 0; s < e; s++) {
    let i2 = x2(t);
    i2 === 0 && s > 0 ? r[s].offset = r[s - 1].offset + r[s - 1].length : r[s].offset = i2 - 1;
  }
  return r;
}
d(Z, "deserializeIndex");
var R = class R2 extends Error {
};
d(R, "EtagMismatch");
var v = R;
function V(o, t) {
  return h(this, null, function* () {
    let e = yield o.getBytes(0, 16384);
    if (new DataView(e.data).getUint16(0, true) !== 19792) throw new Error("Wrong magic number for PMTiles archive");
    let n = e.data.slice(0, Y), s = X(n, e.etag), i2 = e.data.slice(s.rootDirectoryOffset, s.rootDirectoryOffset + s.rootDirectoryLength), a = `${o.getKey()}|${s.etag || ""}|${s.rootDirectoryOffset}|${s.rootDirectoryLength}`, c = Z(yield t(i2, s.internalCompression));
    return [s, [a, c.length, c]];
  });
}
d(V, "getHeaderAndRoot");
function F(o, t, e, r, n, s) {
  return h(this, null, function* () {
    let i2 = yield o.getBytes(e, r, s, n.etag), a = yield t(i2.data, n.internalCompression), c = Z(a);
    if (c.length === 0) throw new Error("Empty directory is invalid");
    return c;
  });
}
d(F, "getDirectory");
var U = class U2 {
  constructor(t = 100, e = true, r = P) {
    this.cache = /* @__PURE__ */ new Map(), this.maxCacheEntries = t, this.counter = 1, this.decompress = r;
  }
  getHeader(t) {
    return h(this, null, function* () {
      let e = t.getKey(), r = this.cache.get(e);
      if (r) return r.lastUsed = this.counter++, r.data;
      let n = yield V(t, this.decompress);
      return n[1] && this.cache.set(n[1][0], { lastUsed: this.counter++, data: n[1][2] }), this.cache.set(e, { lastUsed: this.counter++, data: n[0] }), this.prune(), n[0];
    });
  }
  getDirectory(t, e, r, n, s) {
    return h(this, null, function* () {
      let i2 = `${t.getKey()}|${n.etag || ""}|${e}|${r}`, a = this.cache.get(i2);
      if (a) return a.lastUsed = this.counter++, a.data;
      let c = yield F(t, this.decompress, e, r, n, s);
      return this.cache.set(i2, { lastUsed: this.counter++, data: c }), this.prune(), c;
    });
  }
  prune() {
    if (this.cache.size > this.maxCacheEntries) {
      let t = 1 / 0, e;
      this.cache.forEach((r, n) => {
        r.lastUsed < t && (t = r.lastUsed, e = n);
      }), e && this.cache.delete(e);
    }
  }
  invalidate(t) {
    return h(this, null, function* () {
      this.cache.delete(t.getKey());
    });
  }
};
d(U, "ResolvedValueCache");
var M = class M2 {
  constructor(t = 100, e = true, r = P) {
    this.cache = /* @__PURE__ */ new Map(), this.invalidations = /* @__PURE__ */ new Map(), this.pendingFetches = /* @__PURE__ */ new Map(), this.maxCacheEntries = t, this.counter = 1, this.decompress = r;
  }
  getHeader(t) {
    return h(this, null, function* () {
      let e = t.getKey(), r = this.cache.get(e);
      if (r) return r.lastUsed = this.counter++, yield r.data;
      let n = new Promise((s, i2) => {
        V(t, this.decompress).then((a) => {
          a[1] && this.cache.set(a[1][0], { lastUsed: this.counter++, data: Promise.resolve(a[1][2]) }), s(a[0]), this.prune();
        }).catch((a) => {
          i2(a);
        });
      });
      return this.cache.set(e, { lastUsed: this.counter++, data: n }), n;
    });
  }
  trackSignal(t, e, r) {
    e.refs++, r.addEventListener("abort", () => {
      --e.refs <= 0 && this.pendingFetches.get(t) === e && (e.controller.abort(), this.cache.delete(t), this.pendingFetches.delete(t));
    }, { once: true });
  }
  getDirectory(t, e, r, n, s) {
    return h(this, null, function* () {
      let i2 = `${t.getKey()}|${n.etag || ""}|${e}|${r}`, a = this.cache.get(i2);
      if (a) {
        a.lastUsed = this.counter++;
        let m = this.pendingFetches.get(i2);
        return m && this.trackSignal(i2, m, s != null ? s : new AbortController().signal), yield a.data;
      }
      let c = new AbortController(), l = { controller: c, refs: 0 };
      this.trackSignal(i2, l, s != null ? s : new AbortController().signal), this.pendingFetches.set(i2, l);
      let u = new Promise((m, g) => {
        F(t, this.decompress, e, r, n, c.signal).then((p) => {
          this.pendingFetches.delete(i2), m(p), this.prune();
        }).catch((p) => {
          g(p);
        });
      });
      return this.cache.set(i2, { lastUsed: this.counter++, data: u }), u;
    });
  }
  prune() {
    if (this.cache.size >= this.maxCacheEntries) {
      let t = 1 / 0, e;
      this.cache.forEach((r, n) => {
        r.lastUsed < t && (t = r.lastUsed, e = n);
      }), e && this.cache.delete(e);
    }
  }
  invalidate(t) {
    return h(this, null, function* () {
      let e = t.getKey();
      if (this.invalidations.get(e)) return yield this.invalidations.get(e);
      this.cache.delete(t.getKey());
      let r = new Promise((n, s) => {
        this.getHeader(t).then((i2) => {
          n(), this.invalidations.delete(e);
        }).catch((i2) => {
          s(i2);
        });
      });
      this.invalidations.set(e, r);
    });
  }
};
d(M, "SharedPromiseCache");
var C = M;
var H = class H2 {
  constructor(t, e, r) {
    typeof t == "string" ? this.source = new E(t) : this.source = t, r ? this.decompress = r : this.decompress = P, e ? this.cache = e : this.cache = new C();
  }
  getHeader() {
    return h(this, null, function* () {
      return yield this.cache.getHeader(this.source);
    });
  }
  getZxyAttempt(t, e, r, n) {
    return h(this, null, function* () {
      let s = q(t, e, r), i2 = yield this.cache.getHeader(this.source);
      if (n == null || n.throwIfAborted(), t < i2.minZoom || t > i2.maxZoom) return;
      let a = i2.rootDirectoryOffset, c = i2.rootDirectoryLength;
      for (let l = 0; l <= 3; l++) {
        let u = yield this.cache.getDirectory(this.source, a, c, i2, n);
        n == null || n.throwIfAborted();
        let m = Q(u, s);
        if (m) {
          if (m.runLength > 0) {
            let g = yield this.source.getBytes(i2.tileDataOffset + m.offset, m.length, n, i2.etag);
            return { data: yield this.decompress(g.data, i2.tileCompression), cacheControl: g.cacheControl, expires: g.expires };
          }
          a = i2.leafDirectoryOffset + m.offset, c = m.length;
        } else return;
      }
      throw new Error("Maximum directory depth exceeded");
    });
  }
  getZxy(t, e, r, n) {
    return h(this, null, function* () {
      try {
        return yield this.getZxyAttempt(t, e, r, n);
      } catch (s) {
        if (s instanceof v) return this.cache.invalidate(this.source), yield this.getZxyAttempt(t, e, r, n);
        throw s;
      }
    });
  }
  getMetadataAttempt() {
    return h(this, null, function* () {
      let t = yield this.cache.getHeader(this.source), e = yield this.source.getBytes(t.jsonMetadataOffset, t.jsonMetadataLength, void 0, t.etag), r = yield this.decompress(e.data, t.internalCompression), n = new TextDecoder("utf-8");
      return JSON.parse(n.decode(r));
    });
  }
  getMetadata() {
    return h(this, null, function* () {
      try {
        return yield this.getMetadataAttempt();
      } catch (t) {
        if (t instanceof v) return this.cache.invalidate(this.source), yield this.getMetadataAttempt();
        throw t;
      }
    });
  }
  getTileJson(t) {
    return h(this, null, function* () {
      let e = yield this.getHeader(), r = yield this.getMetadata(), n = _(e.tileType);
      return { tilejson: "3.0.0", scheme: "xyz", tiles: [`${t}/{z}/{x}/{y}${n}`], vector_layers: r.vector_layers, attribution: r.attribution, description: r.description, name: r.name, version: r.version, bounds: [e.minLon, e.minLat, e.maxLon, e.maxLat], center: [e.centerLon, e.centerLat, e.centerZoom], minzoom: e.minZoom, maxzoom: e.maxZoom };
    });
  }
};
d(H, "PMTiles");
var w = H;

// dist/shared-NJFSGZ6Z.js
import { RequestScheduler } from "cesium";
var DEFAULT_ELEVATION_GUARDS = {
  minElevation: -12e3,
  maxElevation: 1e4,
  noDataHeight: 0
};
function decodeTerrarium(r, g, b2) {
  return r * 256 + g + b2 / 256 - 32768;
}
function decodeMapboxTerrainRgb(r, g, b2) {
  return -1e4 + (r * 65536 + g * 256 + b2) * 0.1;
}
var BUILT_IN_DECODERS = {
  terrarium: decodeTerrarium,
  mapbox: decodeMapboxTerrainRgb
};
function resolveElevationDecoder(encoding) {
  if (typeof encoding === "function") {
    return encoding;
  }
  if (!Object.hasOwn(BUILT_IN_DECODERS, encoding)) {
    const accepted = Object.keys(BUILT_IN_DECODERS).map((name) => `"${name}"`);
    throw new RangeError(
      `Unknown encoding ${JSON.stringify(encoding)}; expected ${accepted.join(", ")} or a function (r, g, b) => metres`
    );
  }
  return BUILT_IN_DECODERS[encoding];
}
function resolveElevationGuards(options = {}) {
  const guards = {
    minElevation: options.minElevation ?? DEFAULT_ELEVATION_GUARDS.minElevation,
    maxElevation: options.maxElevation ?? DEFAULT_ELEVATION_GUARDS.maxElevation,
    noDataHeight: options.noDataHeight ?? DEFAULT_ELEVATION_GUARDS.noDataHeight
  };
  for (const [name, value] of Object.entries(guards)) {
    if (!Number.isFinite(Math.fround(value))) {
      throw new RangeError(`${name} must be a finite 32-bit floating point number`);
    }
  }
  if (guards.minElevation >= guards.maxElevation) {
    throw new RangeError("minElevation must be less than maxElevation");
  }
  return guards;
}
function decodeElevations(rgba, encoding, guards = {}) {
  return decodeElevationsChecked(rgba, encoding, resolveElevationGuards(guards)).heights;
}
function decodeElevationsChecked(rgba, encoding, { minElevation, maxElevation, noDataHeight }) {
  const count = rgba.length >> 2;
  const heights = new Float32Array(count);
  const decode = resolveElevationDecoder(encoding);
  let opaque = 0;
  let valid = 0;
  for (let i2 = 0, p = 0; i2 < count; i2++, p += 4) {
    let height = noDataHeight;
    if (rgba[p + 3] === 255) {
      opaque++;
      const h2 = decode(rgba[p], rgba[p + 1], rgba[p + 2]);
      if (h2 >= minElevation && h2 <= maxElevation) {
        valid++;
        height = h2;
      }
    }
    heights[i2] = height;
  }
  return { heights, allOutOfRange: opaque > 0 && valid === 0 };
}
function destroyedError(what) {
  return new Error(`The ${what} has been destroyed`);
}
function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}
var MAX_LATITUDE = 85.0511287798066;
var HEADER_RESOLUTION_DEGREES = 1e-7;
function mercatorX(longitude) {
  return (longitude + 180) / 360;
}
function mercatorY(latitude) {
  const sin = Math.sin(latitude * Math.PI / 180);
  return 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI);
}
function clamp(value, min, max2) {
  return Math.min(Math.max(value, min), max2);
}
function tileSpan(from, to, count) {
  const tolerance = HEADER_RESOLUTION_DEGREES / 360 * count;
  const last = count - 1;
  const start = clamp(Math.floor(from * count + tolerance), 0, last);
  const end = clamp(Math.ceil(to * count - tolerance) - 1, start, last);
  return [start, end];
}
var ArchiveCoverage = class {
  minZoom;
  maxZoom;
  bounds;
  constructor(header) {
    const { minZoom, maxZoom, minLon, minLat, maxLon, maxLat } = header;
    if (minZoom > maxZoom) {
      throw new Error(`Invalid PMTiles header: minZoom ${minZoom} exceeds maxZoom ${maxZoom}`);
    }
    if (minLat > maxLat) {
      throw new Error(`Invalid PMTiles header: minLat ${minLat} exceeds maxLat ${maxLat}`);
    }
    this.minZoom = minZoom;
    this.maxZoom = maxZoom;
    const unspecified = minLon === 0 && minLat === 0 && maxLon === 0 && maxLat === 0;
    this.bounds = unspecified ? { west: -180, south: -MAX_LATITUDE, east: 180, north: MAX_LATITUDE } : {
      west: clamp(minLon, -180, 180),
      south: clamp(minLat, -MAX_LATITUDE, MAX_LATITUDE),
      east: clamp(maxLon, -180, 180),
      north: clamp(maxLat, -MAX_LATITUDE, MAX_LATITUDE)
    };
  }
  /** Tile ranges intersecting the bounds: two when they cross the antimeridian. */
  rangesAtLevel(level) {
    const { west, south, east, north } = this.bounds;
    const count = 2 ** level;
    const [startY, endY] = tileSpan(mercatorY(north), mercatorY(south), count);
    const spans = west <= east ? [[west, east]] : [
      [west, 180],
      [-180, east]
    ];
    return spans.map(([from, to]) => {
      const [startX, endX] = tileSpan(mercatorX(from), mercatorX(to), count);
      return { startX, endX, startY, endY };
    });
  }
  hasLevel(level) {
    return level >= this.minZoom && level <= this.maxZoom;
  }
  /** Whether a tile overlaps the geographic bounds, regardless of zoom limits. */
  intersects(x3, y2, level) {
    return this.rangesAtLevel(level).some(
      (r) => x3 >= r.startX && x3 <= r.endX && y2 >= r.startY && y2 <= r.endY
    );
  }
  contains(x3, y2, level) {
    return this.hasLevel(level) && this.intersects(x3, y2, level);
  }
};
function directoryCacheKey(source, header, offset, length) {
  return `${source.getKey()}|${header.etag || ""}|${offset}|${length}`;
}
var RetryingCache = class extends C {
  async getHeader(source) {
    return this.#forgetOnFailure(source.getKey(), super.getHeader(source));
  }
  async getDirectory(source, offset, length, header, signal) {
    return this.#forgetOnFailure(
      directoryCacheKey(source, header, offset, length),
      super.getDirectory(source, offset, length, header, signal)
    );
  }
  async #forgetOnFailure(key, result) {
    const entry = this.cache?.get(key);
    try {
      return await result;
    } catch (error) {
      if (entry && this.cache.get(key) === entry) {
        this.cache.delete(key);
      }
      throw error;
    }
  }
};
function isChromium() {
  return typeof navigator !== "undefined" && /Chrom(e|ium)\//.test(navigator.userAgent ?? "");
}
function archiveFromUrl(url, options = {}) {
  const { headers, credentials, bypassHttpCache = isChromium() } = options;
  const source = new E(String(url), new Headers(headers), credentials);
  source.chromeWindowsNoCache = bypassHttpCache;
  return new w(source, new RetryingCache());
}
function describeSource(archive) {
  const key = archive.source.getKey();
  return key.replace(/^([a-z][a-z\d+.-]*:\/\/)[^/?#]*@/i, "$1").replace(/[?#].*$/s, "?\u2026");
}
async function readHeader(archive) {
  try {
    return await archive.getHeader();
  } catch (error) {
    throw new Error(
      `Could not open ${describeSource(archive)}: ${errorMessage(error)} (check URL, Range support and CORS)`,
      { cause: error }
    );
  }
}
async function openArchive(archive, credit) {
  const header = await readHeader(archive);
  const coverage = new ArchiveCoverage(header);
  const needsMetadata = credit === void 0 || header.tileType === O.Mvt;
  const metadata = needsMetadata ? await readMetadata(archive) : {};
  const text = credit ?? metadata.attribution;
  return {
    archive,
    header,
    coverage,
    credit: typeof text === "string" ? new Credit(text) : text,
    vectorLayers: metadata.vectorLayers
  };
}
async function readMetadata(archive) {
  try {
    const raw = await archive.getMetadata();
    const metadata = {};
    if (typeof raw?.attribution === "string" && raw.attribution) {
      metadata.attribution = raw.attribution;
    }
    if (Array.isArray(raw?.vector_layers)) {
      metadata.vectorLayers = raw.vector_layers.map((layer) => String(layer?.id));
    }
    return metadata;
  } catch {
    return {};
  }
}
var SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
var MAX_DIMENSION = 8192;
var IHDR = 1229472850;
var PLTE = 1347179589;
var TRNS = 1951551059;
var IDAT = 1229209940;
var IEND = 1229278788;
var CRC_TABLE = /* @__PURE__ */ (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();
function crc32(bytes, start, end) {
  let c = 4294967295;
  for (let i2 = start; i2 < end; i2++) {
    c = CRC_TABLE[(c ^ bytes[i2]) & 255] ^ c >>> 8;
  }
  return (c ^ 4294967295) >>> 0;
}
function isPng(bytes) {
  return bytes.length >= 8 && SIGNATURE.every((value, i2) => bytes[i2] === value);
}
function parsePng(bytes) {
  if (!isPng(bytes)) {
    throw new Error("Not a PNG image");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let png;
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
        palette: void 0,
        transparency: void 0,
        imageData: []
      };
      if (png.width === 0 || png.height === 0 || png.width > MAX_DIMENSION || png.height > MAX_DIMENSION) {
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
async function inflate(parts, expected) {
  const stream = new DecompressionStream("deflate");
  const writer = stream.writable.getWriter();
  const written = (async () => {
    for (const part of parts) {
      await writer.write(part);
    }
    await writer.close();
  })();
  written.catch(() => {
  });
  const out = new Uint8Array(expected);
  const reader = stream.readable.getReader();
  let length = 0;
  for (; ; ) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    if (length + value.length > expected) {
      reader.cancel().catch(() => {
      });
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
function unfilter(data, rowBytes, height, bpp) {
  const stride = rowBytes + 1;
  for (let y2 = 0; y2 < height; y2++) {
    const start = y2 * stride + 1;
    const end = start + rowBytes;
    const filter = data[start - 1];
    const hasUp = y2 > 0;
    switch (filter) {
      case 0:
        break;
      case 1:
        for (let i2 = start + bpp; i2 < end; i2++) {
          data[i2] = data[i2] + data[i2 - bpp];
        }
        break;
      case 2:
        if (hasUp) {
          for (let i2 = start; i2 < end; i2++) {
            data[i2] = data[i2] + data[i2 - stride];
          }
        }
        break;
      case 3:
        for (let i2 = start; i2 < end; i2++) {
          const left = i2 - start >= bpp ? data[i2 - bpp] : 0;
          const up = hasUp ? data[i2 - stride] : 0;
          data[i2] = data[i2] + (left + up >> 1);
        }
        break;
      case 4:
        for (let i2 = start; i2 < end; i2++) {
          const inRow = i2 - start >= bpp;
          const a = inRow ? data[i2 - bpp] : 0;
          const b2 = hasUp ? data[i2 - stride] : 0;
          const c = inRow && hasUp ? data[i2 - stride - bpp] : 0;
          const pa = Math.abs(b2 - c);
          const pb = Math.abs(a - c);
          const pc = Math.abs(a + b2 - 2 * c);
          data[i2] = data[i2] + (pa <= pb && pa <= pc ? a : pb <= pc ? b2 : c);
        }
        break;
      default:
        throw new Error("Corrupt PNG: unknown filter");
    }
  }
}
var CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
async function decodePng(bytes) {
  const png = parsePng(bytes);
  const { width, height, bitDepth, colorType, palette, transparency } = png;
  const channels = CHANNELS[colorType];
  const validDepth = bitDepth === 8 || (colorType === 0 || colorType === 3) && (bitDepth === 1 || bitDepth === 2 || bitDepth === 4);
  if (channels === void 0 || !validDepth || png.interlaced) {
    throw new Error("Unsupported PNG: interlaced, 16-bit, or unknown colour type");
  }
  if (colorType === 3 && !palette) {
    throw new Error("Corrupt PNG: missing palette");
  }
  const rowBytes = Math.ceil(width * channels * bitDepth / 8);
  const raw = await inflate(png.imageData, (rowBytes + 1) * height);
  unfilter(raw, rowBytes, height, Math.max(1, channels * bitDepth >> 3));
  const out = new Uint8ClampedArray(width * height * 4);
  const key = transparency && colorType === 0 ? [transparency[1]] : transparency && colorType === 2 ? [transparency[1], transparency[3], transparency[5]] : void 0;
  const mask = (1 << bitDepth) - 1;
  const greyScale = 255 / mask;
  let o = 0;
  for (let y2 = 0; y2 < height; y2++) {
    let p = y2 * (rowBytes + 1) + 1;
    if (colorType === 2) {
      for (let x3 = 0; x3 < width; x3++, p += 3, o += 4) {
        const r = raw[p];
        const g = raw[p + 1];
        const b2 = raw[p + 2];
        out[o] = r;
        out[o + 1] = g;
        out[o + 2] = b2;
        out[o + 3] = key && r === key[0] && g === key[1] && b2 === key[2] ? 0 : 255;
      }
    } else if (colorType === 6) {
      out.set(raw.subarray(p, p + rowBytes), o);
      o += rowBytes;
    } else if (colorType === 4) {
      for (let x3 = 0; x3 < width; x3++, p += 2, o += 4) {
        out.fill(raw[p], o, o + 3);
        out[o + 3] = raw[p + 1];
      }
    } else {
      for (let x3 = 0; x3 < width; x3++, o += 4) {
        const bit = x3 * bitDepth;
        const sample = raw[p + (bit >> 3)] >> 8 - bitDepth - (bit & 7) & mask;
        if (colorType === 3) {
          const colours = palette;
          if (sample * 3 + 2 >= colours.length) {
            throw new Error("Corrupt PNG: palette index out of range");
          }
          out[o] = colours[sample * 3];
          out[o + 1] = colours[sample * 3 + 1];
          out[o + 2] = colours[sample * 3 + 2];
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
function ascii(bytes, start, text) {
  for (let i2 = 0; i2 < text.length; i2++) {
    if (bytes[start + i2] !== text.charCodeAt(i2)) {
      return false;
    }
  }
  return true;
}
function sniffMimeType(bytes) {
  if (isPng(bytes)) {
    return "image/png";
  }
  if (bytes[0] === 255 && bytes[1] === 216) {
    return "image/jpeg";
  }
  if (ascii(bytes, 0, "RIFF") && ascii(bytes, 8, "WEBP")) {
    return "image/webp";
  }
  if (ascii(bytes, 4, "ftypavi")) {
    return "image/avif";
  }
  return "";
}
function hasNativePixelDecoder() {
  return typeof createImageBitmap === "function" && typeof OffscreenCanvas === "function";
}
var exactReadback;
function isReadbackExact() {
  if (exactReadback === void 0) {
    const size = 16;
    const context = new OffscreenCanvas(size, size).getContext("2d", { willReadFrequently: true });
    const expected = [];
    for (let i2 = 0; i2 < size * size; i2++) {
      const g = i2 * 97 + (i2 >> 1) & 255;
      const b2 = i2 * 59 + (i2 >> 2) & 255;
      expected.push(i2, g, b2, 255);
      if (context) {
        context.fillStyle = `rgb(${i2},${g},${b2})`;
        context.fillRect(i2 % size, Math.floor(i2 / size), 1, 1);
      }
    }
    const actual = context?.getImageData(0, 0, size, size).data;
    exactReadback = expected.every((value, i2) => actual?.[i2] === value);
  }
  return exactReadback;
}
async function decodeRgbaNative(blob) {
  const bitmap = await createImageBitmap(blob, {
    // Colour management or premultiplication would alter the encoded elevations.
    colorSpaceConversion: "none",
    premultiplyAlpha: "none"
  });
  try {
    const { width, height } = bitmap;
    const context = new OffscreenCanvas(width, height).getContext("2d", {
      willReadFrequently: true
    });
    if (!context) {
      throw new Error("Could not create a 2D canvas context");
    }
    context.drawImage(bitmap, 0, 0);
    return { data: context.getImageData(0, 0, width, height).data, width, height };
  } finally {
    bitmap.close();
  }
}
async function decodeRgba(buffer) {
  const bytes = new Uint8Array(buffer);
  if (isPng(bytes)) {
    return decodePng(bytes);
  }
  const type = sniffMimeType(bytes);
  if (!hasNativePixelDecoder()) {
    throw new Error(
      `No decoder available for ${type || "this image format"} in this environment; provide the decodeImage option`
    );
  }
  if (!isReadbackExact()) {
    throw new Error("Canvas readback is not exact in this browser; use PNG tiles or decodeImage");
  }
  if (type === "image/webp" && new DataView(buffer).getUint32(4, true) + 8 > buffer.byteLength) {
    throw new Error("Corrupt WebP: unexpected end of data");
  }
  return decodeRgbaNative(new Blob([bytes], { type }));
}
function toFlippedBitmap(source) {
  if (typeof createImageBitmap !== "function") {
    return Promise.reject(new Error("createImageBitmap is not available in this environment"));
  }
  return createImageBitmap(source, { imageOrientation: "flipY", premultiplyAlpha: "none" });
}
function createCanvas(size) {
  if (typeof OffscreenCanvas === "function") {
    return new OffscreenCanvas(size, size);
  }
  if (typeof document === "undefined") {
    throw new Error("Drawing vector tiles needs OffscreenCanvas or a DOM");
  }
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  return canvas;
}
function drawVector(bytes, options) {
  const canvas = createCanvas(Math.round(options.tileSize * options.pixelRatio));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    throw new Error("Could not create a 2D canvas context");
  }
  renderVectorTile(context, bytes, options);
  return toFlippedBitmap(canvas);
}
async function performDecode(kind, bytes, input) {
  if (kind === "bitmap") {
    const type = sniffMimeType(new Uint8Array(bytes));
    return toFlippedBitmap(new Blob([bytes], { type }));
  }
  if (kind === "vector") {
    return drawVector(bytes, input);
  }
  const image = await decodeRgba(bytes);
  if (kind === "rgba") {
    return image;
  }
  const { encoding, guards } = input;
  return {
    ...decodeElevationsChecked(image.data, encoding, guards),
    width: image.width,
    height: image.height
  };
}
var RequestGate = class {
  #limit;
  #active = /* @__PURE__ */ new Set();
  constructor(limit) {
    if (!Number.isInteger(limit) || limit < 1) {
      throw new RangeError("maxConcurrentRequests must be a positive integer");
    }
    this.#limit = limit;
  }
  run(request, signal, work) {
    if (request?.throttleByServer && this.#active.size >= this.#limit) {
      return void 0;
    }
    const controller = new AbortController();
    const onAbort = () => controller.abort(signal?.reason);
    if (signal?.aborted) {
      onAbort();
    }
    signal?.addEventListener("abort", onAbort, { once: true });
    if (request) {
      const previous = request.cancelFunction;
      request.cancelFunction = () => {
        previous?.();
        controller.abort();
      };
    }
    this.#active.add(controller);
    return work(controller.signal).finally(() => {
      this.#active.delete(controller);
      signal?.removeEventListener("abort", onAbort);
      if (request) {
        requestSceneUpdate();
      }
    });
  }
  /** Aborts every request, including those only waiting to hand over a cached result. */
  abortAll(reason) {
    for (const controller of this.#active) {
      controller.abort(reason);
    }
  }
};
function requestSceneUpdate() {
  const scheduler = RequestScheduler;
  scheduler.requestCompletedEvent?.raiseEvent();
}
var LruCache = class {
  #entries = /* @__PURE__ */ new Map();
  #weigh;
  capacity;
  #weight = 0;
  constructor(capacity, weigh = () => 1) {
    if (!Number.isInteger(capacity) || capacity < 0) {
      throw new RangeError("capacity must be a non-negative integer");
    }
    this.capacity = capacity;
    this.#weigh = weigh;
  }
  get size() {
    return this.#entries.size;
  }
  /** Reports presence without affecting recency. */
  has(key) {
    return this.#entries.has(key);
  }
  get(key) {
    const value = this.#entries.get(key);
    if (value === void 0) {
      return void 0;
    }
    this.#entries.delete(key);
    this.#entries.set(key, value);
    return value;
  }
  set(key, value) {
    this.delete(key);
    const weight = this.#weigh(value);
    if (weight > this.capacity) {
      return;
    }
    this.#entries.set(key, value);
    this.#weight += weight;
    for (const oldest of this.#entries.keys()) {
      if (this.#weight <= this.capacity) {
        break;
      }
      this.delete(oldest);
    }
  }
  delete(key) {
    const value = this.#entries.get(key);
    if (value === void 0) {
      return false;
    }
    this.#weight -= this.#weigh(value);
    return this.#entries.delete(key);
  }
  clear() {
    this.#entries.clear();
    this.#weight = 0;
  }
};
var SharedLoader = class {
  #cache;
  #inFlight = /* @__PURE__ */ new Map();
  #destroyed = false;
  constructor(capacity, weigh) {
    this.#cache = new LruCache(capacity, weigh);
  }
  load(key, signal, compute) {
    if (this.#destroyed) {
      return Promise.reject(destroyedError("provider"));
    }
    if (signal?.aborted) {
      return Promise.reject(signal.reason);
    }
    const cached = this.#cache.get(key);
    if (cached !== void 0) {
      return Promise.resolve(cached);
    }
    const entry = this.#inFlight.get(key) ?? this.#start(key, compute);
    entry.consumers++;
    if (!signal) {
      return entry.promise;
    }
    return new Promise((resolve, reject) => {
      const onAbort = () => {
        reject(signal.reason);
        if (--entry.consumers === 0) {
          this.#remove(key, entry);
          entry.controller.abort(signal.reason);
        }
      };
      signal.addEventListener("abort", onAbort, { once: true });
      entry.promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
    });
  }
  /** Aborts all work and drops cached results. */
  destroy() {
    this.#destroyed = true;
    const entries = [...this.#inFlight.values()];
    this.#inFlight.clear();
    this.#cache.clear();
    for (const { controller } of entries) {
      controller.abort(destroyedError("provider"));
    }
  }
  #start(key, compute) {
    const controller = new AbortController();
    const { signal } = controller;
    const promise = new Promise((resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      compute(signal).then(
        (value) => {
          if (!signal.aborted) {
            if (value !== void 0) {
              this.#cache.set(key, value);
            }
            this.#remove(key, entry);
          }
          resolve(value);
        },
        (error) => {
          this.#remove(key, entry);
          reject(error);
        }
      );
    });
    const entry = { promise, controller, consumers: 0 };
    this.#inFlight.set(key, entry);
    return entry;
  }
  #remove(key, entry) {
    if (this.#inFlight.get(key) === entry) {
      this.#inFlight.delete(key);
    }
  }
};
var TileStore = class {
  #options;
  #loader;
  constructor(options) {
    this.#options = options;
    this.#loader = new SharedLoader(options.cacheCapacity, options.weigh);
  }
  /** Resolves to `undefined` when neither the tile nor a usable ancestor exists. */
  async load(tile, signal) {
    const { coverage, fallbackToParent, cacheDerived = true } = this.#options;
    const { x: x3, y: y2, level } = tile;
    if (level < coverage.minZoom || !coverage.intersects(x3, y2, level)) {
      return void 0;
    }
    const stored = level <= coverage.maxZoom ? await this.#loadStored(tile, signal) : void 0;
    if (stored !== void 0 || !fallbackToParent) {
      return stored;
    }
    if (!cacheDerived) {
      return this.#deriveFromAncestor(tile, signal);
    }
    return this.#loader.load(
      `overzoom/${level}/${x3}/${y2}`,
      signal,
      (shared) => this.#deriveFromAncestor(tile, shared)
    );
  }
  destroy() {
    this.#loader.destroy();
  }
  #loadStored(tile, signal) {
    const { archive, decode } = this.#options;
    const { x: x3, y: y2, level } = tile;
    return this.#loader.load(`${level}/${x3}/${y2}`, signal, async (shared) => {
      const response = await archive.getZxy(level, x3, y2, shared);
      shared.throwIfAborted();
      if (!response || response.data.byteLength === 0) {
        return void 0;
      }
      return decode(response.data, tile, shared);
    });
  }
  async #deriveFromAncestor({ x: x3, y: y2, level }, signal) {
    const { coverage, overzoom } = this.#options;
    for (let z2 = Math.min(level - 1, coverage.maxZoom); z2 >= coverage.minZoom; z2--) {
      const levels = level - z2;
      const scale = 2 ** levels;
      const ancestorX = Math.floor(x3 / scale);
      const ancestorY = Math.floor(y2 / scale);
      const ancestor = await this.#loadStored({ x: ancestorX, y: ancestorY, level: z2 }, signal);
      if (ancestor !== void 0) {
        return overzoom(ancestor, {
          levels,
          x: x3 - ancestorX * scale,
          y: y2 - ancestorY * scale
        });
      }
    }
    return void 0;
  }
};
var virtual_decode_worker_default = '/*! @sraoss-india/cesium-pmtiles, MIT. Third-party code: see THIRD_PARTY_LICENSES.txt */\n"use strict";(()=>{function nt(t,e,n){return t*256+e+n/256-32768}function rt(t,e,n){return-1e4+(t*65536+e*256+n)*.1}var Y={terrarium:nt,mapbox:rt};function it(t){if(typeof t=="function")return t;if(!Object.hasOwn(Y,t)){let e=Object.keys(Y).map(n=>`"${n}"`);throw new RangeError(`Unknown encoding ${JSON.stringify(t)}; expected ${e.join(", ")} or a function (r, g, b) => metres`)}return Y[t]}function ie(t,e,{minElevation:n,maxElevation:r,noDataHeight:i}){let o=t.length>>2,s=new Float32Array(o),a=it(e),u=0,c=0;for(let l=0,h=0;l<o;l++,h+=4){let f=i;if(t[h+3]===255){u++;let d=a(t[h],t[h+1],t[h+2]);d>=n&&d<=r&&(c++,f=d)}s[l]=f}return{heights:s,allOutOfRange:u>0&&c===0}}var ot=[137,80,78,71,13,10,26,10],oe=8192,st=1229472850,at=1347179589,lt=1951551059,ct=1229209940,ut=1229278788,ht=(()=>{let t=new Uint32Array(256);for(let e=0;e<256;e++){let n=e;for(let r=0;r<8;r++)n=n&1?3988292384^n>>>1:n>>>1;t[e]=n>>>0}return t})();function ft(t,e,n){let r=4294967295;for(let i=e;i<n;i++)r=ht[(r^t[i])&255]^r>>>8;return(r^4294967295)>>>0}function M(t){return t.length>=8&&ot.every((e,n)=>t[n]===e)}function dt(t){if(!M(t))throw new Error("Not a PNG image");let e=new DataView(t.buffer,t.byteOffset,t.byteLength),n,r=8;for(;r+12<=t.length;){let i=e.getUint32(r),o=e.getUint32(r+4),s=r+8,a=s+i;if(a+4>t.length)break;if(ft(t,r+4,a)!==e.getUint32(a))throw new Error("Corrupt PNG: checksum mismatch");if(o===st){if(i!==13||n)throw new Error("Corrupt PNG: invalid header");if(n={width:e.getUint32(s),height:e.getUint32(s+4),bitDepth:e.getUint8(s+8),colorType:e.getUint8(s+9),interlaced:e.getUint8(s+12)!==0,palette:void 0,transparency:void 0,imageData:[]},n.width===0||n.height===0||n.width>oe||n.height>oe)throw new Error(`Unsupported PNG dimensions ${n.width}x${n.height}`)}else if(n){if(o===at)n.palette=t.subarray(s,a);else if(o===lt)n.transparency=t.subarray(s,a);else if(o===ct)n.imageData.push(t.subarray(s,a));else if(o===ut){if(n.imageData.length===0)throw new Error("Corrupt PNG: no image data");return n}}else throw new Error("Corrupt PNG: missing header");r=a+4}throw new Error("Corrupt PNG: unexpected end of data")}async function pt(t,e){let n=new DecompressionStream("deflate"),r=n.writable.getWriter();(async()=>{for(let u of t)await r.write(u);await r.close()})().catch(()=>{});let o=new Uint8Array(e),s=n.readable.getReader(),a=0;for(;;){let{done:u,value:c}=await s.read();if(u)break;if(a+c.length>e)throw s.cancel().catch(()=>{}),new Error("Corrupt PNG: too much image data");o.set(c,a),a+=c.length}if(a!==e)throw new Error("Corrupt PNG: too little image data");return o}function yt(t,e,n,r){let i=e+1;for(let o=0;o<n;o++){let s=o*i+1,a=s+e,u=t[s-1],c=o>0;switch(u){case 0:break;case 1:for(let l=s+r;l<a;l++)t[l]=t[l]+t[l-r];break;case 2:if(c)for(let l=s;l<a;l++)t[l]=t[l]+t[l-i];break;case 3:for(let l=s;l<a;l++){let h=l-s>=r?t[l-r]:0,f=c?t[l-i]:0;t[l]=t[l]+(h+f>>1)}break;case 4:for(let l=s;l<a;l++){let h=l-s>=r,f=h?t[l-r]:0,d=c?t[l-i]:0,m=h&&c?t[l-i-r]:0,x=Math.abs(d-m),p=Math.abs(f-m),w=Math.abs(f+d-2*m);t[l]=t[l]+(x<=p&&x<=w?f:p<=w?d:m)}break;default:throw new Error("Corrupt PNG: unknown filter")}}}var xt={0:1,2:3,3:1,4:2,6:4};async function se(t){let e=dt(t),{width:n,height:r,bitDepth:i,colorType:o,palette:s,transparency:a}=e,u=xt[o];if(u===void 0||!(i===8||(o===0||o===3)&&(i===1||i===2||i===4))||e.interlaced)throw new Error("Unsupported PNG: interlaced, 16-bit, or unknown colour type");if(o===3&&!s)throw new Error("Corrupt PNG: missing palette");let l=Math.ceil(n*u*i/8),h=await pt(e.imageData,(l+1)*r);yt(h,l,r,Math.max(1,u*i>>3));let f=new Uint8ClampedArray(n*r*4),d=a&&o===0?[a[1]]:a&&o===2?[a[1],a[3],a[5]]:void 0,m=(1<<i)-1,x=255/m,p=0;for(let w=0;w<r;w++){let y=w*(l+1)+1;if(o===2)for(let g=0;g<n;g++,y+=3,p+=4){let I=h[y],A=h[y+1],v=h[y+2];f[p]=I,f[p+1]=A,f[p+2]=v,f[p+3]=d&&I===d[0]&&A===d[1]&&v===d[2]?0:255}else if(o===6)f.set(h.subarray(y,y+l),p),p+=l;else if(o===4)for(let g=0;g<n;g++,y+=2,p+=4)f.fill(h[y],p,p+3),f[p+3]=h[y+1];else for(let g=0;g<n;g++,p+=4){let I=g*i,A=h[y+(I>>3)]>>8-i-(I&7)&m;if(o===3){let v=s;if(A*3+2>=v.length)throw new Error("Corrupt PNG: palette index out of range");f[p]=v[A*3],f[p+1]=v[A*3+1],f[p+2]=v[A*3+2],f[p+3]=a?.[A]??255}else f.fill(A*x,p,p+3),f[p+3]=d&&A===d[0]?0:255}}return{data:f,width:n,height:r}}function E(t,e){this.x=t,this.y=e}E.prototype={clone(){return new E(this.x,this.y)},add(t){return this.clone()._add(t)},sub(t){return this.clone()._sub(t)},multByPoint(t){return this.clone()._multByPoint(t)},divByPoint(t){return this.clone()._divByPoint(t)},mult(t){return this.clone()._mult(t)},div(t){return this.clone()._div(t)},rotate(t){return this.clone()._rotate(t)},rotateAround(t,e){return this.clone()._rotateAround(t,e)},matMult(t){return this.clone()._matMult(t)},unit(){return this.clone()._unit()},perp(){return this.clone()._perp()},round(){return this.clone()._round()},mag(){return Math.sqrt(this.x*this.x+this.y*this.y)},equals(t){return this.x===t.x&&this.y===t.y},dist(t){return Math.sqrt(this.distSqr(t))},distSqr(t){let e=t.x-this.x,n=t.y-this.y;return e*e+n*n},angle(){return Math.atan2(this.y,this.x)},angleTo(t){return Math.atan2(this.y-t.y,this.x-t.x)},angleWith(t){return this.angleWithSep(t.x,t.y)},angleWithSep(t,e){return Math.atan2(this.x*e-this.y*t,this.x*t+this.y*e)},_matMult(t){let e=t[0]*this.x+t[1]*this.y,n=t[2]*this.x+t[3]*this.y;return this.x=e,this.y=n,this},_add(t){return this.x+=t.x,this.y+=t.y,this},_sub(t){return this.x-=t.x,this.y-=t.y,this},_mult(t){return this.x*=t,this.y*=t,this},_div(t){return this.x/=t,this.y/=t,this},_multByPoint(t){return this.x*=t.x,this.y*=t.y,this},_divByPoint(t){return this.x/=t.x,this.y/=t.y,this},_unit(){return this._div(this.mag()),this},_perp(){let t=this.y;return this.y=this.x,this.x=-t,this},_rotate(t){let e=Math.cos(t),n=Math.sin(t),r=e*this.x-n*this.y,i=n*this.x+e*this.y;return this.x=r,this.y=i,this},_rotateAround(t,e){let n=Math.cos(t),r=Math.sin(t),i=e.x+n*(this.x-e.x)-r*(this.y-e.y),o=e.y+r*(this.x-e.x)+n*(this.y-e.y);return this.x=i,this.y=o,this},_round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this},constructor:E};E.convert=function(t){if(t instanceof E)return t;if(Array.isArray(t))return new E(+t[0],+t[1]);if(t.x!==void 0&&t.y!==void 0)return new E(+t.x,+t.y);throw new Error("Expected [x, y] or {x, y} point format")};var O=class{constructor(e,n,r,i,o){for(this.properties=Object.create(null),this.extent=r,this.type=0,this.id=void 0,this._pbf=e,this._geometry=-1,this._keys=i,this._values=o;e.pos<n;){let s=e.readVarint();if(s===8)this.id=e.readVarint();else if(s===18){let a=e.readVarint()+e.pos;for(;e.pos<a;){let u=i[e.readVarint()],c=o[e.readVarint()];this.properties[u]=c}}else s===24?this.type=e.readVarint():(s===34&&(this._geometry=e.pos),e.skip(s))}}loadGeometry(){if(this._geometry<0)throw new Error("feature has no geometry");let e=this._pbf;e.pos=this._geometry;let n=e.readVarint()+e.pos,r=[],i,o=1,s=0,a=0,u=0;for(;e.pos<n;){if(s<=0){let c=e.readVarint();if(o=c&7,s=c>>3,s===0)continue}if(s--,o===1)a+=e.readSVarint(),u+=e.readSVarint(),i&&r.push(i),i=[new E(a,u)];else if(o===2)a+=e.readSVarint(),u+=e.readSVarint(),i&&i.push(new E(a,u));else if(o===7)i&&i.push(i[0].clone());else throw new Error(`unknown command ${o}`)}return i&&r.push(i),r}bbox(){if(this._geometry<0)throw new Error("feature has no geometry");let e=this._pbf;e.pos=this._geometry;let n=e.readVarint()+e.pos,r=1,i=0,o=0,s=0,a=1/0,u=-1/0,c=1/0,l=-1/0;for(;e.pos<n;){if(i<=0){let h=e.readVarint();if(r=h&7,i=h>>3,i===0)continue}if(i--,r===1||r===2)o+=e.readSVarint(),s+=e.readSVarint(),o<a&&(a=o),o>u&&(u=o),s<c&&(c=s),s>l&&(l=s);else if(r!==7)throw new Error(`unknown command ${r}`)}return[a,c,u,l]}toGeoJSON(e,n,r){let i=this.extent*Math.pow(2,r),o=this.extent*e,s=this.extent*n,a=this.loadGeometry();function u(f){return[(f.x+o)*360/i-180,360/Math.PI*Math.atan(Math.exp((1-(f.y+s)*2/i)*Math.PI))-90]}function c(f){return f.map(u)}let l;if(this.type===1){let f=[];for(let m of a)f.push(m[0]);let d=c(f);l=f.length===1?{type:"Point",coordinates:d[0]}:{type:"MultiPoint",coordinates:d}}else if(this.type===2){let f=a.map(c);l=f.length===1?{type:"LineString",coordinates:f[0]}:{type:"MultiLineString",coordinates:f}}else if(this.type===3){let f=mt(a),d=[];for(let m of f)d.push(m.map(c));l=d.length===1?{type:"Polygon",coordinates:d[0]}:{type:"MultiPolygon",coordinates:d}}else throw new Error("unknown feature type");let h={type:"Feature",geometry:l,properties:this.properties};return this.id!=null&&(h.id=this.id),h}};O.types=["Unknown","Point","LineString","Polygon"];function mt(t){let e=t.length;if(e<=1)return[t];let n=[],r,i;for(let o=0;o<e;o++){let s=gt(t[o]);s!==0&&(i===void 0&&(i=s<0),i===s<0?(r&&n.push(r),r=[t[o]]):r&&r.push(t[o]))}return r&&n.push(r),n}function gt(t){let e=0;for(let n=0,r=t.length,i=r-1,o,s;n<r;i=n++)o=t[n],s=t[i],e+=(s.x-o.x)*(o.y+s.y);return e}var Z=class{constructor(e,n){for(this.version=1,this.name="",this.extent=4096,this.length=0,this._pbf=e,this._keys=[],this._values=[],this._features=[],n===void 0&&(n=e.length);e.pos<n;){let r=e.readVarint();r===10?this.name=e.readString():r===18?(this._features.push(e.pos),e.skip(r)):r===26?this._keys.push(e.readString()):r===34?this._values.push(wt(e)):r===40?this.extent=e.readVarint():r===120?this.version=e.readVarint():e.skip(r)}this.length=this._features.length}feature(e){if(e<0||e>=this._features.length)throw new Error("feature index out of bounds");this._pbf.pos=this._features[e];let n=this._pbf.readVarint()+this._pbf.pos;return new O(this._pbf,n,this.extent,this._keys,this._values)}};function wt(t){let e=null,n=t.readVarint()+t.pos;for(;t.pos<n;){let r=t.readVarint();e=r===10?t.readString():r===21?t.readFloat():r===25?t.readDouble():r===32?t.readVarint(!0):r===40?t.readVarint():r===48?t.readSVarint():r===56?t.readBoolean():(t.skip(r),null)}if(e==null)throw new Error("unknown feature value");return e}var B=class{constructor(e,n=e.length){let r=Object.create(null);for(;e.pos<n;){let i=e.readVarint();if(i===26){let o=new Z(e,e.readVarint()+e.pos);o.length&&(r[o.name]=o)}else e.skip(i)}this.layers=r}};var bt=12,_t=32,le=new TextDecoder,Et=0,At=1,ae=2,Lt=5,C=class{constructor(e){this.buf=ArrayBuffer.isView(e)?e:new Uint8Array(e),this.dataView=new DataView(this.buf.buffer,this.buf.byteOffset,this.buf.byteLength),this.pos=0,this.type=0,this._valueStart=-1,this.length=this.buf.length}readFields(e,n,r=this.length){let i;for(;i=this.nextField(r);)e(i,n,this);return n}readMessage(e,n){return this.readFields(e,n,this.readVarint()+this.pos)}readFixed32(){let e=this.dataView.getUint32(this.pos,!0);return this.pos+=4,e}readSFixed32(){let e=this.dataView.getInt32(this.pos,!0);return this.pos+=4,e}readFixed64(){let e=this.dataView.getUint32(this.pos,!0)+this.dataView.getUint32(this.pos+4,!0)*4294967296;return this.pos+=8,e}readSFixed64(){let e=this.dataView.getUint32(this.pos,!0)+this.dataView.getInt32(this.pos+4,!0)*4294967296;return this.pos+=8,e}readFloat(){let e=this.dataView.getFloat32(this.pos,!0);return this.pos+=4,e}readDouble(){let e=this.dataView.getFloat64(this.pos,!0);return this.pos+=8,e}readVarint(e){let n=this.buf,r=n[this.pos++];if(r<128)return r;let i=r&127,o;return o=n[this.pos++],i|=(o&127)<<7,o<128||(o=n[this.pos++],i|=(o&127)<<14,o<128)||(o=n[this.pos++],i|=(o&127)<<21,o<128)?i:(o=n[this.pos],i|=(o&15)<<28,St(i,e,this))}readSVarint(){let e=this.readVarint();return e<4294967296?e>>>1^-(e&1):e%2===1?(e+1)/-2:e/2}readBoolean(){return!!this.readVarint()}readString(){let e=this.readVarint()+this.pos,n=this.pos;return this.pos=e,e-n>=(this.buf[n]<128?bt:_t)?le.decode(this.buf.subarray(n,e)):vt(this.buf,n,e)}readBytes(){let e=this.readVarint()+this.pos,n=this.buf.subarray(this.pos,e);return this.pos=e,n}readPackedVarint(e=[],n){let r=this.readPackedEnd(),i=this.buf,o=this.pos;for(;o<r;){let s=i[o];if(s<128){e.push(s),o++;continue}let a=i[o+1];if(a<128){e.push(s&127|a<<7),o+=2;continue}this.pos=o,e.push(this.readVarint(n)),o=this.pos}return this.pos=o,e}readPackedSVarint(e=[]){let n=this.readPackedEnd();for(;this.pos<n;)e.push(this.readSVarint());return e}readPackedBoolean(e=[]){let n=this.readPackedEnd();for(;this.pos<n;)e.push(this.readBoolean());return e}readPackedFloat(e=[]){let n=this.readPackedEnd();for(;this.pos<n;)e.push(this.readFloat());return e}readPackedDouble(e=[]){let n=this.readPackedEnd();for(;this.pos<n;)e.push(this.readDouble());return e}readPackedFixed32(e=[]){let n=this.readPackedEnd();for(;this.pos<n;)e.push(this.readFixed32());return e}readPackedSFixed32(e=[]){let n=this.readPackedEnd();for(;this.pos<n;)e.push(this.readSFixed32());return e}readPackedFixed64(e=[]){let n=this.readPackedEnd();for(;this.pos<n;)e.push(this.readFixed64());return e}readPackedSFixed64(e=[]){let n=this.readPackedEnd();for(;this.pos<n;)e.push(this.readSFixed64());return e}readPackedEnd(){return this.type===ae?this.readVarint()+this.pos:this.pos+1}nextField(e=this.length){if(this.pos===this._valueStart&&this.skip(this.type),this.pos>=e)return 0;let n=this.readVarint();return this.type=n&7,this._valueStart=this.pos,n>>>3}skip(e){let n=e&7;if(n===Et)for(;this.buf[this.pos++]>127;);else if(n===ae)this.pos=this.readVarint()+this.pos;else if(n===Lt)this.pos+=4;else if(n===At)this.pos+=8;else throw new Error(`Unimplemented type: ${n}`)}};function St(t,e,n){let r=n.buf,i,o;if(o=r[n.pos++],i=(o&112)>>4,o<128||(o=r[n.pos++],i|=(o&127)<<3,o<128)||(o=r[n.pos++],i|=(o&127)<<10,o<128)||(o=r[n.pos++],i|=(o&127)<<17,o<128)||(o=r[n.pos++],i|=(o&127)<<24,o<128)||(o=r[n.pos++],i|=(o&1)<<31,o<128))return k(t,i,e);throw new Error("Expected varint not more than 10 bytes")}function k(t,e,n){return n?e*4294967296+(t>>>0):(e>>>0)*4294967296+(t>>>0)}function vt(t,e,n){let r="";for(let i=e;i<n;i++){let o=t[i];if(o>127){let s=t[i+1]^128,a=t[i+2]^128;if(o>=194&&o<224&&s<64&&i+1<n)o=(o&31)<<6|s,i++;else if((o&240)===224&&s<64&&a<64&&i+2<n&&(o=(o&15)<<12|s<<6|a)>=2048&&(o<55296||o>57343))i+=2;else return le.decode(t.subarray(e,n))}r+=String.fromCharCode(o)}return r}function V(t,e){let n=e.size*e.magnification/t.extent,r=e.offsetX*e.size,i=e.offsetY*e.size;return!(t.extent>0)||![t.extent,n,r,i].every(Number.isFinite)?[]:t.loadGeometry().map(o=>o.map(({x:s,y:a})=>({x:s*n-r,y:a*n-i})))}var N=32;function Rt(t,e){let n=1/0,r=1/0,i=-1/0,o=-1/0;for(let{x:s,y:a}of t)n=Math.min(n,s),r=Math.min(r,a),i=Math.max(i,s),o=Math.max(o,a);return i<-N||o<-N||n>e+N||r>e+N}function ce(t,e,n){let r=e.type===3,i=.25/n.pixelRatio;for(let o of V(e,n)){let s=o[0];if(!s||Rt(o,n.size))continue;t.moveTo(s.x,s.y);let a=s,u=o.length-1;for(let c=1;c<=u;c++){let l=o[c];(Math.abs(l.x-a.x)+Math.abs(l.y-a.y)>=i||c===u)&&(t.lineTo(l.x,l.y),a=l)}r&&t.closePath()}}function ue(t,e){let n=[],r=[];for(let i=1;i<t.length;i++){let o=t[i-1],s=t[i],a=s.x-o.x,u=s.y-o.y,c=0,l=1;for(let[h,f]of[[-a,o.x],[a,e-o.x],[-u,o.y],[u,e-o.y]])h===0?f<0&&(l=-1):h<0?c=Math.max(c,f/h):l=Math.min(l,f/h);c>l||((c>0||r.length===0)&&(r=[{x:o.x+a*c,y:o.y+u*c}],n.push(r)),r.push({x:o.x+a*l,y:o.y+u*l}),l<1&&(r=[]))}return n}function S(t,e,n=1.6){let[r,i]=t[0];if(e<=r)return i;for(let[o,s]of t){if(e<=o){let a=(n**(e-r)-1)/(n**(o-r)-1);return i+(s-i)*a}[r,i]=[o,s]}return i}var U=2,R=6,kt=1.15,Vt=9,Dt=24,G=class{#e;#t;#i;#n;#o=[];constructor(e,n,r,i){this.#e=e,this.#t=n,this.#i=r,this.#n=i}placeAll(e){let n=this.#e;n.textAlign="center",n.textBaseline="middle",n.lineJoin="round",n.setLineDash([]);let r=new Set;for(let i of[...e].sort((o,s)=>o.priority-s.priority)){let o=`${i.kind}/${i.text}`;if(!i.text||r.has(o))continue;n.font=`${i.italic?"italic ":""}${i.fontWeight} ${i.fontSize}px ${this.#i}`,(i.kind==="point"?this.#l(i):i.kind==="line"?this.#c(i):this.#u(i))&&r.add(o)}}#l(e){let{anchor:n,fontSize:r,marker:i}=e,o=this.#t;if(n.x<0||n.y<0||n.x>=o||n.y>=o)return!1;let s=this.#h(e.text,r*Vt),a=Math.max(...s.map(y=>this.#e.measureText(y).width)),u=r*kt,c=i?R+2:0,l=s.length*u+c,h=a/2+U,f=l/2+U;if(h*2>o||f*2>o)return!1;let d=Math.min(Math.max(n.x,h),o-h),m=i?n.y-R/2+l/2:n.y,x=Math.min(Math.max(m,f),o-f),p={left:d-h,top:x-f,right:d+h,bottom:x+f};if(!this.#r([p]))return!1;let w=x-l/2;if(i){let y=R/2,g=Math.min(Math.max(n.x,y+1),o-y-1);this.#e.fillStyle=this.#n,this.#e.fillRect(g-y-1,w-1,R+2,R+2),this.#e.fillStyle=i,this.#e.fillRect(g-y,w,R,R)}return s.forEach((y,g)=>{this.#a(y,d,w+c+(g+.5)*u,e)}),!0}#c(e){let{fontSize:n}=e,r=this.#e.measureText(e.text).width+U*2;return this.#s(e.lines,r,(i,o,s)=>{let a=Math.hypot(s.x-i.x,s.y-i.y),u=Math.abs((s.x-i.x)*(o.y-i.y)-(s.y-i.y)*(o.x-i.x))/a;if(a<r*.97||u>n*.3)return!1;let c=[],l=n*.6+U/2,h=Math.max(2,Math.ceil(r/n));for(let m=0;m<=h;m++){let x=i.x+(s.x-i.x)*m/h,p=i.y+(s.y-i.y)*m/h;c.push({left:x-l,top:p-l,right:x+l,bottom:p+l})}if(!this.#r(c))return!1;let f=Math.atan2(s.y-i.y,s.x-i.x);Math.abs(f)>Math.PI/2&&(f+=Math.PI);let d=this.#e;d.save();try{d.translate((i.x+s.x)/2,(i.y+s.y)/2),d.rotate(f),this.#a(e.text,0,0,e)}finally{d.restore()}return!0})}#u(e){let n=this.#e.measureText(e.text).width+6,r=e.fontSize+4;return this.#s(e.lines,1,(i,{x:o,y:s})=>{let a=o-n/2,u=s-r/2,c={left:a-1,top:u-1,right:a+n+1,bottom:u+r+1};if(!this.#r([c]))return!1;let l=this.#e;return l.fillStyle=e.fill,l.fillRect(a,u,n,r),l.strokeStyle=e.outline,l.lineWidth=1,l.strokeRect(a,u,n,r),l.fillStyle=e.color,l.fillText(e.text,o,s+.5),!0})}#s(e,n,r){let i=e.flatMap(s=>ue(s,this.#t)).map(s=>new j(s)).filter(s=>s.length>=n).sort((s,a)=>a.length-s.length),o=0;for(let s of i){let a=(s.length-n)/2,u=Math.max(n/2,12);for(let c=0;c<=a;c=c>0?-c:u-c){if(++o>Dt)return!1;let l=s.length/2+c,h=n/2;if(r(s.at(l-h),s.at(l),s.at(l+h)))return!0}}return!1}#r(e){let n=e.every(r=>r.left>=0&&r.top>=0&&r.right<=this.#t&&r.bottom<=this.#t&&!this.#o.some(i=>r.left<i.right&&r.right>i.left&&r.top<i.bottom&&r.bottom>i.top));return n&&this.#o.push(...e),n}#h(e,n){let r=[],i="";for(let o of e.split(/\\s+/)){let s=i?`${i} ${o}`:o;i&&this.#e.measureText(s).width>n?(r.push(i),i=o):i=s}return r.push(i),r}#a(e,n,r,{color:i,fontSize:o}){let s=this.#e;s.strokeStyle=this.#n,s.lineWidth=Math.max(2,o/4),s.strokeText(e,n,r),s.fillStyle=i,s.fillText(e,n,r)}},j=class{length;#e;#t=[0];constructor(e){this.#e=e;let n=0;for(let r=1;r<e.length;r++){let i=e[r-1],o=e[r];n+=Math.hypot(o.x-i.x,o.y-i.y),this.#t.push(n)}this.length=n}at(e){let n=this.#t.findIndex(c=>c>=e),r=n<0?this.#e.length-1:Math.max(n,1),i=this.#e[r-1],o=this.#e[r],s=this.#t[r-1],a=this.#t[r]-s,u=a>0?Math.min(Math.max((e-s)/a,0),1):0;return{x:i.x+(o.x-i.x)*u,y:i.y+(o.y-i.y)*u}}};function D(t,e){return t[`pmap:${e}`]??t[e]}function b(t,e){let n=D(t,e);return n===void 0?"":String(n)}function F(t,e){let n=Number(D(t,e)??Number.NaN);return Number.isFinite(n)?n:void 0}var Tt=new Map([["motorway","motorway"],["trunk","trunk"],["primary","primary"],["secondary","secondary"],["tertiary","secondary"],["residential","local"],["unclassified","local"],["living_street","local"],["road","local"],["service","service"]]),he=new Map([["highway","motorway"],["major_road","primary"],["medium_road","secondary"],["minor_road","local"],["path","path"],["other","path"]]),It=new Set(["rail","narrow_gauge","light_rail","subway","tram","monorail","funicular","preserved"]);function fe(t){let e=b(t,"kind"),n=b(t,"kind_detail").replace(/_link$/,"");return e==="rail"||It.has(b(t,"railway"))?b(t,"service")?"railService":"rail":e==="ferry"?"ferry":n==="runway"||n==="taxiway"?n:he.has(e)?Tt.get(n)??he.get(e):void 0}function de(t){return!!D(t,"is_link")||Number(D(t,"link")??0)>0||b(t,"kind_detail").endsWith("_link")}function pe(t){let e=Number(t["pmap:level"]??0);return e<0||D(t,"is_tunnel")?-1:e>0||D(t,"is_bridge")?1:0}var ye=[["reserve",["nature_reserve","national_park","protected_area"]],["residential",["residential","urban_area","neighbourhood"]],["farmland",["farmland","farmyard","orchard","vineyard"]],["scrub",["scrub","heath","shrub","grassland"]],["sand",["sand","beach","barren","desert","bare_rock","scree"]],["forest",["forest","wood"]],["wetland",["wetland","marsh"]],["glacier",["glacier"]],["military",["military","naval_base","airfield"]],["aerodrome",["aerodrome"]],["industrial",["industrial","railway","quarry","port","landfill"]],["commercial",["commercial","retail"]],["institution",["school","university","college","kindergarten","hospital"]],["park",["park","garden","grass","meadow","village_green","recreation_ground","golf_course","allotments","cemetery","playground","pitch","zoo"]],["pedestrian",["pedestrian","footway","platform","pier","dam"]],["runway",["runway","taxiway","apron"]]],xe=ye.map(([t])=>t),Ft=new Map(ye.flatMap(([t,e])=>e.map(n=>[n,t])));function me(t){return Ft.get(b(t,"kind"))}function ge(t){let e=b(t,"kind"),n=F(t,"min_admin_level")??F(t,"kind_detail");return e==="country"||n!==void 0&&n<=2?"country":e==="region"||n!==void 0&&n<=4?"region":"local"}function we(t){let e=b(t,"kind");switch(e){case"country":case"neighbourhood":return e;case"region":case"state":return"region";case"city":case"town":case"village":return e;case"locality":{let n=b(t,"kind_detail");return n==="city"||n==="town"?n:"village"}default:return}}var Pt=new Map([["station",11],["train_station",11],["halt",12],["aerodrome",10],["national_park",9],["peak",12],["fort",14],["park",14],["university",14],["hospital",15],["college",15],["stadium",15],["bus_station",15]]);function be(t){return Pt.get(t)}function _e(t){return t==="station"||t==="train_station"||t==="halt"}var X={motorway:[[3,.5],[8,1.5],[12,3],[15,7],[18,20]],trunk:[[5,.5],[8,1.3],[12,2.6],[15,6.5],[18,18]],primary:[[7,.6],[10,1.2],[12,2.1],[15,5.5],[18,16]],secondary:[[8,.4],[12,1.5],[15,4.5],[18,14]],local:[[11,.4],[13,1],[15,3],[18,11]],service:[[13,.5],[15,1.6],[18,7]],path:[[13,.6],[15,1],[18,2.5]]},Ee=[[9,0],[11,.4],[15,.8],[18,1.4]],W=["service","local","secondary","primary","trunk","motorway"],Ae=.65,Le=.45,Se=[[9,.7],[13,1.2],[16,1.8],[18,3]],ve=10,Re=14,ke=[[8,.5],[12,1.4],[15,3.5],[18,10]],Ve=[[12,.5],[15,1.4],[18,4]],De={runway:[[9,1],[12,4],[15,20],[18,90]],taxiway:[[12,.7],[15,5],[18,24]]},Te=12.5,Ie=14,Fe={country:{priority:0,size:[[1,10],[6,15]],weight:600,from:0,to:7},city:{priority:10,size:[[4,10.5],[9,14],[14,18]],weight:600,from:3,to:17},region:{priority:25,size:[[4,9.5],[8,12]],weight:500,from:4,to:8},town:{priority:30,size:[[7,10],[12,13],[15,15]],weight:600,from:6,to:18},village:{priority:60,size:[[10,9.5],[15,12.5]],weight:500,from:10,to:20},neighbourhood:{priority:70,size:[[12,9.5],[16,12]],weight:500,from:12,to:20}},q=20,Pe=12,Me=1.5,Oe={priority:22,fontSize:11,fontWeight:600},Be={priority:80,fontSize:10,fontWeight:400},Ce={priority:45,fontSize:11,fontWeight:500},Ne={priority:55,fontSize:10.5,fontWeight:500},Ue=11,J={priority:35,fontSize:8.5,fontWeight:600},Ge=7,We=8,ze=3,z={priority:50,fontSize:10.5,fontWeight:500},He={...z,fontSize:9.5},Ke=4,$e={motorway:11,trunk:11,primary:12,secondary:13,local:14,service:16};function Ze(t,e,n){let{theme:r,level:i,tileSize:o,pixelRatio:s,language:a,offset:u}=n,{layers:c}=new B(new C(e instanceof Uint8Array?e:new Uint8Array(e))),l=i+Math.log2(o/512),h={context:t,theme:r,zoom:l,language:a,view:{size:o,magnification:2**(u?.levels??0),offsetX:u?.x??0,offsetY:u?.y??0,pixelRatio:s}};t.save();try{t.setTransform(s,0,0,s,0,0),t.lineJoin="round",t.clearRect(0,0,o,o),t.fillStyle=r.background,t.fillRect(0,0,o,o),je(h,c.earth,r.earth),Ot(h,[c.landcover,c.natural,c.landuse]),Bt(h,c);let f=Ct([c.roads,c.transit]);Nt(h,f),Q(h,f,-1),Ut(h,c.buildings),Q(h,f,0),Q(h,f,1),Gt(h,c.boundaries);let d=[...Wt(h,c.places),...zt(h,c.pois),...Ht(h,c),...Kt(h,f)];new G(t,o,r.fontFamily,r.labelHalo).placeAll(d)}finally{t.restore()}}function*T(t){for(let e=0;e<(t?.length??0);e++)yield t.feature(e)}function H(t,e){let n=new Map;for(let r of t){let i=e(r);if(i!==void 0){let o=n.get(i);o?o.push(r):n.set(i,[r])}}return n}function L(t,e){let n=new Path2D;for(let r of t)ce(n,r,e);return n}function Mt(t){return t.type===3}function K(t){return t.type===2}function ee(t){return[...T(t)].filter(Mt)}function je({context:t,view:e},n,r){let i=ee(n);i.length>0&&(t.fillStyle=r,t.fill(L(i,e)))}function _({context:t},e,{color:n,width:r,dash:i,cap:o}){t.strokeStyle=n,t.lineWidth=r,t.lineCap=o??"butt",t.setLineDash(i??[]),t.stroke(e)}function Ot(t,e){let{context:n,theme:r,view:i}=t,o=H(e.flatMap(ee),({properties:s})=>me(s));for(let s of xe){let a=o.get(s);a&&(n.fillStyle=r[s],n.fill(L(a,i)))}}function Bt(t,e){let{theme:n,view:r,zoom:i}=t,o=[e.water,e.physical_line].flatMap(a=>[...T(a)].filter(K)),s=H(o,({properties:a})=>["river","canal"].includes(b(a,"kind"))?"river":"stream");for(let[a,u]of[["stream",Ve],["river",ke]]){let c=s.get(a);c&&i>=u[0][0]&&_(t,L(c,r),{color:n.waterway,width:S(u,i),cap:"round"})}je(t,e.water,n.water)}function Ct(t){let e=[];for(let n of t.flatMap(r=>[...T(r)])){let r=K(n)?fe(n.properties):void 0;r&&e.push({feature:n,line:r,elevation:pe(n.properties)})}return e}function Nt(t,e){for(let n of["taxiway","runway"]){let r=e.filter(({line:i})=>i===n).map(({feature:i})=>i);r.length>0&&_(t,L(r,t.view),{color:t.theme.runway,width:S(De[n],t.zoom)})}}function Q(t,e,n){let{context:r,theme:i,view:o,zoom:s}=t,a=H(e.filter(l=>l.elevation===n),({feature:l,line:h})=>de(l.properties)?`${h}/link`:h);if(a.size===0)return;let u=l=>a.get(l)?.map(({feature:h})=>h),c=n<0;r.save();try{c&&(r.globalAlpha=Le);let l=W.flatMap(x=>{let p=X[x];return s<p[0][0]?[]:[`${x}/link`,x].flatMap(w=>{let y=u(w),g=S(p,s)*(w===x?1:Ae);return y?[{path:L(y,o),width:g,road:x}]:[]})}),h=S(Ee,s);if(h>0)for(let{path:x,width:p,road:w}of l){let g={color:i[`${w==="service"?"local":w}Casing`],width:p+h*2};_(t,x,c?{...g,dash:[4,2]}:g)}for(let{path:x,width:p,road:w}of l){let y=w==="service"?"local":w,g=h>0?i[y]:i[w==="secondary"?"secondaryCasing":y];_(t,x,{color:g,width:p,cap:n===0?"round":"butt"})}let f=u("path"),d=X.path;if(f&&s>=d[0][0]){let x=S(d,s);_(t,L(f,o),{color:i.path,width:x,dash:[x*3,x*2]})}let m=u("ferry");m&&_(t,L(m,o),{color:i.ferry,width:1,dash:[4,3]}),Ye(t,u("railService"),.6),Ye(t,u("rail"),1)}finally{r.restore()}}function Ye(t,e,n){if(!e)return;let{theme:r,view:i,zoom:o}=t,s=L(e,i),a=S(Se,o)*n;if(o>=Re&&n===1){let u=a+1.6;_(t,s,{color:r.railway,width:u}),_(t,s,{color:r.railwayGap,width:u-1.4,dash:[7,7]});return}if(_(t,s,{color:r.railway,width:a}),o>=ve){let u=Math.max(.9,a*.8);_(t,s,{color:r.railway,width:a+3.2*n,dash:[u,5]})}}function Ut(t,e){let{context:n,theme:r,view:i,zoom:o}=t;if(o<Te)return;let s=ee(e);if(s.length===0)return;let a=L(s,i);n.fillStyle=r.building,n.fill(a),o>=Ie&&_(t,a,{color:r.buildingOutline,width:.6})}function Gt(t,e){let{theme:n,view:r,zoom:i}=t,o=H([...T(e)].filter(K),({properties:a})=>ge(a)),s=[["local",{color:n.boundaryRegion,width:.6,dash:[2,3]},8],["region",{color:n.boundaryRegion,width:i<6?.7:1.1,dash:[6,2,1.5,2]},3],["country",{color:n.boundaryCountry,width:i<6?1.1:1.8,dash:[8,2,2,2]},0]];for(let[a,u,c]of s){let l=o.get(a);l&&i>=c&&_(t,L(l,r),u)}}function P(t,e){return((e?b(t,`name:${e}`):"")||b(t,"name")).trim()}function Xe(t,e){return(F(t,"min_zoom")??0)<=e+1}function*te({view:t},e){for(let n of T(e)){let r=n.type===1?V(n,t)[0]?.[0]:void 0;r&&(yield{properties:n.properties,anchor:r})}}function*Wt(t,e){let{theme:n,zoom:r,language:i}=t;for(let{properties:o,anchor:s}of te(t,e)){let a=we(o);if(!a||!Xe(o,r))continue;let{priority:u,size:c,weight:l,from:h,to:f}=Fe[a];if(r<h||r>f)continue;let d=F(o,"population_rank")??0,m=a==="village"||a==="neighbourhood"||a==="region";yield{kind:"point",text:P(o,i),priority:u+(q-Math.min(d,q))/2,fontSize:S(c,r,1.01)+(a==="city"&&d>=Pe?Me:0),fontWeight:l,color:m?n.labelMinor:n.labelPlace,anchor:s}}}function*zt(t,e){let{theme:n,zoom:r,language:i}=t;for(let{properties:o,anchor:s}of te(t,e)){let a=b(o,"kind"),u=be(a);if(u===void 0||r<u)continue;let c=_e(a),l=c?n.labelStation:n.labelMinor;yield{kind:"point",text:P(o,i),...c?Oe:Be,color:l,anchor:s,marker:l}}}function*Ht(t,e){let{theme:n,zoom:r,language:i,view:o}=t,s={italic:!0,color:n.labelWater};for(let a of[e.water,e.physical_point])for(let{properties:u,anchor:c}of te(t,a)){let l=b(u,"kind");if(["ocean","sea","bay","strait","fjord","lake","water"].includes(l)&&Xe(u,r)){let f=P(u,i);yield{...s,kind:"point",text:f,...Ce,anchor:c}}}if(!(r<Ue))for(let a of[e.water,e.physical_line])for(let u of T(a)){let c=K(u)?P(u.properties,i):"";if(c){let l=V(u,o);yield{...s,kind:"line",text:c,...Ne,lines:l}}}}function*Kt(t,e){let{theme:n,view:r,zoom:i,language:o}=t;for(let{feature:s,line:a}of e){let u=$e[a];if(u===void 0)continue;let{properties:c}=s,l=W.length-W.indexOf(a),h=b(c,"shield_text")||b(c,"ref");h&&h.length<=We&&l<=ze&&i>=Ge&&(yield{kind:"shield",text:h,...J,priority:J.priority+l,color:n.shieldText,fill:n.shield,outline:n.shieldOutline,lines:V(s,r)});let f=i>=u?P(c,o):"";f&&(yield{kind:"line",text:f,...l<=Ke?z:He,priority:z.priority+l,color:n.labelRoad,lines:V(s,r)})}}function ne(t,e,n){for(let r=0;r<n.length;r++)if(t[e+r]!==n.charCodeAt(r))return!1;return!0}function qe(t){return M(t)?"image/png":t[0]===255&&t[1]===216?"image/jpeg":ne(t,0,"RIFF")&&ne(t,8,"WEBP")?"image/webp":ne(t,4,"ftypavi")?"image/avif":""}function $t(){return typeof createImageBitmap=="function"&&typeof OffscreenCanvas=="function"}var re;function Yt(){if(re===void 0){let e=new OffscreenCanvas(16,16).getContext("2d",{willReadFrequently:!0}),n=[];for(let i=0;i<256;i++){let o=i*97+(i>>1)&255,s=i*59+(i>>2)&255;n.push(i,o,s,255),e&&(e.fillStyle=`rgb(${i},${o},${s})`,e.fillRect(i%16,Math.floor(i/16),1,1))}let r=e?.getImageData(0,0,16,16).data;re=n.every((i,o)=>r?.[o]===i)}return re}async function Zt(t){let e=await createImageBitmap(t,{colorSpaceConversion:"none",premultiplyAlpha:"none"});try{let{width:n,height:r}=e,i=new OffscreenCanvas(n,r).getContext("2d",{willReadFrequently:!0});if(!i)throw new Error("Could not create a 2D canvas context");return i.drawImage(e,0,0),{data:i.getImageData(0,0,n,r).data,width:n,height:r}}finally{e.close()}}async function jt(t){let e=new Uint8Array(t);if(M(e))return se(e);let n=qe(e);if(!$t())throw new Error(`No decoder available for ${n||"this image format"} in this environment; provide the decodeImage option`);if(!Yt())throw new Error("Canvas readback is not exact in this browser; use PNG tiles or decodeImage");if(n==="image/webp"&&new DataView(t).getUint32(4,!0)+8>t.byteLength)throw new Error("Corrupt WebP: unexpected end of data");return Zt(new Blob([e],{type:n}))}function Je(t){return typeof createImageBitmap!="function"?Promise.reject(new Error("createImageBitmap is not available in this environment")):createImageBitmap(t,{imageOrientation:"flipY",premultiplyAlpha:"none"})}function Xt(t){if(typeof OffscreenCanvas=="function")return new OffscreenCanvas(t,t);if(typeof document>"u")throw new Error("Drawing vector tiles needs OffscreenCanvas or a DOM");let e=document.createElement("canvas");return e.width=t,e.height=t,e}function qt(t,e){let n=Xt(Math.round(e.tileSize*e.pixelRatio)),r=n.getContext("2d",{willReadFrequently:!0});if(!r)throw new Error("Could not create a 2D canvas context");return Ze(r,t,e),Je(n)}async function Qe(t,e,n){if(t==="bitmap"){let s=qe(new Uint8Array(e));return Je(new Blob([e],{type:s}))}if(t==="vector")return qt(e,n);let r=await jt(e);if(t==="rgba")return r;let{encoding:i,guards:o}=n;return{...ie(r.data,i,o),width:r.width,height:r.height}}function et(t){return t instanceof Error?t.message:String(t)}function tt(t){return"heights"in t?[t.heights.buffer]:"data"in t?[t.data.buffer]:[t]}var $=globalThis;$.onmessage=async({data:t})=>{let{id:e,kind:n,bytes:r,input:i}=t;try{let o=await Qe(n,r,i);$.postMessage({type:"done",id:e,output:o},tt(o))}catch(o){$.postMessage({type:"failed",id:e,message:et(o)})}};$.postMessage({type:"ready"});})();\n';
var STARTUP_TIMEOUT_MS = 1e4;
function defaultWorkerCount() {
  const cores = typeof navigator === "undefined" ? void 0 : navigator.hardwareConcurrency;
  return Math.min(cores || 4, 4);
}
var WorkerPool = class {
  #size;
  #options;
  #slots = /* @__PURE__ */ new Set();
  #tasks = /* @__PURE__ */ new Set();
  #queue = /* @__PURE__ */ new Set();
  #nextId = 1;
  #workersUnavailable;
  #destroyed = false;
  constructor(options = {}) {
    const size = options.workerCount ?? defaultWorkerCount();
    if (!Number.isInteger(size) || size < 0) {
      throw new RangeError("workerCount must be a non-negative integer");
    }
    this.#size = size;
    this.#options = options;
    this.#workersUnavailable = size === 0 || !options.createWorker && typeof Worker === "undefined";
  }
  /** Number of live workers. */
  get activeWorkers() {
    return this.#slots.size;
  }
  /** Whether jobs currently run on the calling thread. */
  get usesFallback() {
    return this.#workersUnavailable && this.#slots.size === 0;
  }
  run(kind, bytes, input, signal) {
    if (this.#destroyed) {
      return Promise.reject(destroyedError("worker pool"));
    }
    if (signal?.aborted) {
      return Promise.reject(signal.reason);
    }
    return new Promise((resolve, reject) => {
      const settle = () => {
        signal?.removeEventListener("abort", onAbort);
        this.#tasks.delete(task);
        this.#queue.delete(task);
      };
      const task = {
        id: this.#nextId++,
        kind,
        bytes,
        input,
        resolve: (output) => {
          settle();
          resolve(output);
        },
        reject: (error) => {
          settle();
          reject(error);
        }
      };
      const onAbort = () => task.reject(signal?.reason);
      signal?.addEventListener("abort", onAbort, { once: true });
      this.#tasks.add(task);
      if (kind === "vector" && typeof OffscreenCanvas === "undefined") {
        this.#runOnThisThread(task);
        return;
      }
      this.#queue.add(task);
      this.#pump();
    });
  }
  /** Terminates all workers and rejects outstanding jobs. */
  destroy() {
    if (this.#destroyed) {
      return;
    }
    this.#destroyed = true;
    for (const slot of [...this.#slots]) {
      slot.dispose();
    }
    for (const task of [...this.#tasks]) {
      task.reject(destroyedError("worker pool"));
    }
  }
  #pump() {
    if (this.#destroyed) {
      return;
    }
    let starting = 0;
    for (const slot of this.#slots) {
      if (slot.state === "starting") {
        starting++;
      } else if (slot.state === "idle") {
        const task = this.#takeTask();
        if (!task) {
          return;
        }
        this.#assign(slot, task);
      }
    }
    while (!this.#workersUnavailable && starting < this.#queue.size && this.#slots.size < this.#size) {
      this.#startWorker();
      starting++;
    }
    if (this.#slots.size === 0) {
      for (let task = this.#takeTask(); task; task = this.#takeTask()) {
        this.#runOnThisThread(task);
      }
    }
  }
  #disableWorkers(reason) {
    if (this.#workersUnavailable) {
      return;
    }
    this.#workersUnavailable = true;
    console.warn(
      `[cesium-pmtiles] ${reason}; decoding on the main thread. Set workerUrl if CSP blocks blob: workers`
    );
  }
  #takeTask() {
    const task = this.#queue.values().next().value;
    if (task) {
      this.#queue.delete(task);
    }
    return task;
  }
  #assign(slot, task) {
    slot.state = "busy";
    slot.task = task;
    const { id, kind, bytes, input } = task;
    try {
      slot.worker.postMessage({ id, kind, bytes, input });
    } catch (error) {
      slot.state = "idle";
      slot.task = void 0;
      task.reject(error);
    }
  }
  #runOnThisThread(task) {
    performDecode(task.kind, task.bytes, task.input).then(task.resolve, task.reject);
  }
  #startWorker() {
    let blobUrl;
    const revoke = () => {
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
        blobUrl = void 0;
      }
    };
    let worker;
    try {
      const { createWorker, workerUrl } = this.#options;
      if (createWorker) {
        worker = createWorker();
      } else if (workerUrl) {
        worker = new Worker(workerUrl);
      } else {
        blobUrl = URL.createObjectURL(new Blob([virtual_decode_worker_default], { type: "text/javascript" }));
        worker = new Worker(blobUrl);
      }
    } catch (error) {
      revoke();
      this.#disableWorkers(`A worker could not be started (${errorMessage(error)})`);
      return;
    }
    const fail = (reason) => {
      if (!this.#slots.has(slot)) {
        return;
      }
      const { task } = slot;
      slot.dispose();
      this.#disableWorkers(reason);
      if (task && this.#tasks.has(task)) {
        this.#runOnThisThread(task);
      }
      this.#pump();
    };
    const timer = setTimeout(() => fail("A worker did not start in time"), STARTUP_TIMEOUT_MS);
    const slot = {
      worker,
      state: "starting",
      task: void 0,
      dispose: () => {
        clearTimeout(timer);
        revoke();
        worker.onmessage = null;
        worker.onerror = null;
        worker.onmessageerror = null;
        worker.terminate();
        this.#slots.delete(slot);
      }
    };
    this.#slots.add(slot);
    worker.onerror = (event) => {
      event.preventDefault?.();
      const detail = event.message ? ` (${event.message})` : "";
      fail(`A worker ${slot.state === "starting" ? "could not be started" : "crashed"}${detail}`);
    };
    worker.onmessageerror = () => fail("A worker sent an unreadable message");
    worker.onmessage = (event) => {
      const message = event.data;
      if (message.type === "ready") {
        clearTimeout(timer);
        revoke();
      } else {
        const { task } = slot;
        slot.task = void 0;
        if (task && task.id === message.id) {
          if (message.type === "done") {
            task.resolve(message.output);
          } else {
            task.reject(new Error(message.message));
          }
        }
      }
      slot.state = "idle";
      this.#pump();
    };
  }
};

// dist/shared-BCVPTCCR.js
var FONT_FAMILY = 'system-ui, "Noto Sans", "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
var LIGHT_THEME = {
  background: "#a9d3e6",
  earth: "#f6f4ee",
  water: "#a9d3e6",
  waterway: "#8fc3dc",
  forest: "#cde3c0",
  park: "#d8ebc8",
  reserve: "#e6f0da",
  scrub: "#e3ebcf",
  farmland: "#f2efda",
  wetland: "#d3e6dc",
  sand: "#f3e9cb",
  glacier: "#fbfdff",
  residential: "#edeae3",
  commercial: "#f3e6df",
  industrial: "#e9e4e9",
  institution: "#f2ead6",
  military: "#eadfd9",
  aerodrome: "#e6e7ee",
  runway: "#cfd2de",
  pedestrian: "#efece9",
  building: "#dfd8cc",
  buildingOutline: "#c6bcab",
  motorway: "#f0915a",
  motorwayCasing: "#c8622b",
  trunk: "#f8b36b",
  trunkCasing: "#d0843a",
  primary: "#fcd88a",
  primaryCasing: "#cfa448",
  secondary: "#fff1b8",
  secondaryCasing: "#c9b877",
  local: "#ffffff",
  localCasing: "#c9c4ba",
  path: "#b09a80",
  railway: "#4c4f58",
  railwayGap: "#ffffff",
  ferry: "#5d94b8",
  boundaryCountry: "#7d5f8c",
  boundaryRegion: "#a58fb0",
  labelPlace: "#22252b",
  labelMinor: "#4d525c",
  labelRoad: "#4a4338",
  labelWater: "#1f5a78",
  labelStation: "#2e3f73",
  labelHalo: "rgba(255, 255, 255, 0.9)",
  shield: "#ffffff",
  shieldOutline: "#7a6f5d",
  shieldText: "#3a352c",
  fontFamily: FONT_FAMILY
};
var DARK_THEME = {
  background: "#0e1c2a",
  earth: "#1b1e24",
  water: "#0e1c2a",
  waterway: "#1d3f58",
  forest: "#1b2b22",
  park: "#1e3025",
  reserve: "#1b2622",
  scrub: "#20291f",
  farmland: "#21231f",
  wetland: "#19292b",
  sand: "#2c2a22",
  glacier: "#2c343d",
  residential: "#22252c",
  commercial: "#2a2629",
  industrial: "#25252c",
  institution: "#2a2823",
  military: "#2a2325",
  aerodrome: "#23262f",
  runway: "#3b4150",
  pedestrian: "#292c33",
  building: "#2e323b",
  buildingOutline: "#434956",
  motorway: "#c9723f",
  motorwayCasing: "#5e2f16",
  trunk: "#b07a3f",
  trunkCasing: "#4d3216",
  primary: "#94773d",
  primaryCasing: "#3d3018",
  secondary: "#6e664c",
  secondaryCasing: "#2b2820",
  local: "#474c57",
  localCasing: "#15181d",
  path: "#5e5749",
  railway: "#a5adbd",
  railwayGap: "#1b1e24",
  ferry: "#3f6b88",
  boundaryCountry: "#a487b5",
  boundaryRegion: "#6d5c78",
  labelPlace: "#eceff4",
  labelMinor: "#b4bac6",
  labelRoad: "#cfc8b8",
  labelWater: "#7db4d2",
  labelStation: "#a9bdf5",
  labelHalo: "rgba(12, 14, 18, 0.88)",
  shield: "#2b2f38",
  shieldOutline: "#8b8371",
  shieldText: "#eae4d6",
  fontFamily: FONT_FAMILY
};
var THEMES = {
  light: LIGHT_THEME,
  dark: DARK_THEME
};
function isCssColor(value) {
  return typeof CSS === "undefined" || !CSS.supports || CSS.supports("color", value);
}
function resolveVectorTheme(name = "light", overrides = {}) {
  if (!Object.hasOwn(THEMES, name)) {
    throw new RangeError(
      `Unknown vectorTheme ${JSON.stringify(name)}; expected "light" or "dark" (customise with vectorThemeOverrides)`
    );
  }
  const theme = { ...THEMES[name] };
  for (const [key, value] of Object.entries(overrides)) {
    if (!Object.hasOwn(theme, key)) {
      throw new RangeError(`Unknown vector theme property "${key}"`);
    }
    if (value === void 0) {
      continue;
    }
    if (typeof value !== "string" || key !== "fontFamily" && !isCssColor(value)) {
      throw new RangeError(`Invalid value for vector theme property "${key}": ${String(value)}`);
    }
    theme[key] = value;
  }
  return theme;
}

// dist/shared-HE3KZTZJ.js
import {
  Event as CesiumEvent,
  Rectangle,
  WebMercatorTilingScheme
} from "cesium";
function createVectorDataStore(options) {
  const { maxBytes, ...rest } = options;
  return new TileStore({
    ...rest,
    cacheCapacity: maxBytes,
    weigh: ({ bytes }) => bytes.byteLength,
    // Refers to the ancestor's bytes, which would otherwise count again for every tile.
    cacheDerived: false,
    decode: async (bytes) => ({ bytes, offset: { levels: 0, x: 0, y: 0 } }),
    overzoom: ({ bytes }, offset) => ({ bytes, offset })
  });
}
var VectorTileSource = class {
  #data;
  #images;
  #render;
  constructor(data, maxCacheEntries, render) {
    this.#data = data;
    this.#images = new SharedLoader(maxCacheEntries);
    this.#render = render;
  }
  load(tile, signal) {
    const key = `${tile.level}/${tile.x}/${tile.y}`;
    return this.#images.load(key, signal, async (shared) => {
      const data = await this.#data.load(tile, shared);
      return data && this.#render(data.bytes, tile, data.offset, shared);
    });
  }
  /** Drops the images. The data store belongs to whoever created it. */
  destroy() {
    this.#images.destroy();
  }
};
var MAX_IMAGE_SIZE = 4096;
var PMTilesImageryProvider = class _PMTilesImageryProvider {
  /** Web Mercator, as in all PMTiles archives. */
  tilingScheme = new WebMercatorTilingScheme();
  /** Raised by Cesium when a tile fails. Without a listener it logs the failure. */
  errorEvent = new CesiumEvent();
  /** Bounds of the archive, outside of which Cesium requests nothing. */
  rectangle;
  /** Nominal width of a tile in pixels. Images may be larger, see `pixelRatio`. */
  tileWidth;
  /** Nominal height of a tile in pixels. */
  tileHeight;
  /** First zoom level of the archive. */
  minimumLevel;
  /**
   * Last level with images: that of the archive plus, in the built-in vector
   * style, `maxOverzoom`.
   */
  maximumLevel;
  /** `false` only for JPEG archives, whose images are always opaque. */
  hasAlphaChannel;
  /** Always `true`: instances are only created once the header has been read. */
  ready = true;
  /** The header of the archive, with its zoom range, bounds and tile type. */
  header;
  #archive;
  #tileRenderer;
  #options;
  #shared;
  #tiles;
  #gate;
  #destroyed = false;
  /** Opens a remote archive. The server must support HTTP Range requests. */
  static fromUrl(url, options) {
    return _PMTilesImageryProvider.fromPMTiles(archiveFromUrl(url, options), options);
  }
  /** Uses an existing `PMTiles` instance, e.g. one with a source of your own. */
  static async fromPMTiles(archive, options = {}) {
    const opened = await openArchive(archive, options.credit);
    return new _PMTilesImageryProvider(opened, options);
  }
  constructor(archive, options, shared) {
    const { header, coverage } = archive;
    if (header.tileType === O.Mlt && !options.tileRenderer) {
      throw new Error(
        "This archive contains MapLibre tiles (MLT), which the built-in style cannot read; provide the tileRenderer option"
      );
    }
    const usesVectorStyle = header.tileType === O.Mvt && !options.tileRenderer;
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
    this.hasAlphaChannel = header.tileType !== O.Jpeg || options.tileRenderer !== void 0;
    const { west, south, east, north } = coverage.bounds;
    this.rectangle = Rectangle.fromDegrees(west, south, east, north);
    this.#tileRenderer = options.tileRenderer;
    const fallbackToParent = options.fallbackToParent ?? true;
    this.#gate = new RequestGate(options.maxConcurrentRequests ?? 32);
    const sourceOptions = { archive: archive.archive, coverage, fallbackToParent };
    let vectorData;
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
        overzoom: cropAncestor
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
   * again those to keep, such as `fontFamily`. All other options are kept.
   */
  withVectorTheme(vectorTheme, overrides = {}) {
    if (this.#destroyed) {
      throw destroyedError("imagery provider");
    }
    if (!this.#shared.vectorData) {
      throw new Error("withVectorTheme needs an archive drawn with the built-in vector style");
    }
    const options = { ...this.#options, vectorTheme, vectorThemeOverrides: overrides };
    return new _PMTilesImageryProvider(this.#archive, options, this.#shared);
  }
  // Cesium accepts `undefined` for the next three but its typings do not say so.
  /** Attribution of the archive, or the `credit` option. May be `undefined`. */
  get credit() {
    return this.#archive.credit;
  }
  /** Always `undefined`. Use a source of your own to go through a proxy. */
  get proxy() {
    return void 0;
  }
  /** Always `undefined`: no tiles are discarded. */
  get tileDiscardPolicy() {
    return void 0;
  }
  /** Always empty: `credit` applies to all tiles. */
  getTileCredits(_x, _y, _level) {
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
  requestImage(x3, y2, level, request, signal) {
    if (this.#destroyed) {
      return Promise.reject(destroyedError("imagery provider"));
    }
    return this.#gate.run(request, signal, async (aborted) => {
      const image = level <= this.maximumLevel ? await this.#tiles.load({ x: x3, y: y2, level }, aborted) : void 0;
      aborted.throwIfAborted();
      return image;
    });
  }
  /** Always `undefined`: picking features is not supported. */
  pickFeatures(_x, _y, _level, _longitude, _latitude) {
    return void 0;
  }
  isDestroyed() {
    return this.#destroyed;
  }
  /** Aborts pending requests and frees cached images and, unless still shared, workers and data. */
  destroy() {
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
  #createVectorRenderer(tileSize, options) {
    const pixelRatio = options.pixelRatio ?? 2;
    const imageSize = Math.round(tileSize * pixelRatio);
    if (!(pixelRatio > 0) || imageSize < 1 || imageSize > MAX_IMAGE_SIZE) {
      throw new RangeError(
        `pixelRatio must be positive and tileSize * pixelRatio at most ${MAX_IMAGE_SIZE}`
      );
    }
    const theme = resolveVectorTheme(options.vectorTheme, options.vectorThemeOverrides);
    const { language } = options;
    return (bytes, { level }, offset, signal) => this.#shared.pool.run(
      "vector",
      bytes,
      { theme, level, tileSize, pixelRatio, language, offset },
      signal
    );
  }
  async #decode(bytes, tile, signal) {
    if (!this.#tileRenderer) {
      return this.#shared.pool.run("bitmap", bytes, void 0, signal);
    }
    const image = await this.#tileRenderer(bytes, {
      ...tile,
      tileType: this.header.tileType,
      tileWidth: this.tileWidth,
      tileHeight: this.tileHeight,
      signal
    });
    signal.throwIfAborted();
    if (!(image.width > 0 && image.height > 0)) {
      throw new Error(`tileRenderer returned an empty image: ${image.width}x${image.height}`);
    }
    return toFlippedBitmap(image);
  }
};
function warnUnlessProtomaps(vectorLayers) {
  if (vectorLayers && !REQUIRED_LAYERS.some((layer) => vectorLayers.includes(layer))) {
    console.warn(
      `[cesium-pmtiles] The built-in vector style expects the Protomaps basemap schema, but this archive has the layers ${vectorLayers.join(", ") || "(none)"}. Provide the tileRenderer option to draw it.`
    );
  }
}
function cropAncestor(ancestor, offset) {
  const { width, height } = ancestor;
  const scale = 2 ** offset.levels;
  const cropWidth = Math.max(1, Math.floor(width / scale));
  const cropHeight = Math.max(1, Math.floor(height / scale));
  const left = Math.floor(offset.x * width / scale);
  const top = Math.floor((scale - 1 - offset.y) * height / scale);
  return createImageBitmap(ancestor, left, top, cropWidth, cropHeight, {
    premultiplyAlpha: "none",
    resizeWidth: width,
    resizeHeight: height,
    resizeQuality: "medium"
  });
}

// dist/shared-L73ZKZQ3.js
import {
  Event as CesiumEvent2,
  HeightmapTerrainData,
  TerrainProvider,
  TileAvailability,
  WebMercatorTilingScheme as WebMercatorTilingScheme2
} from "cesium";
import {
  BoundingSphere,
  Cartesian3,
  Cartographic,
  Math as CesiumMath,
  Ellipsoid,
  OrientedBoundingBox,
  QuantizedMeshTerrainData,
  Rectangle as Rectangle2,
  WebMercatorProjection
} from "cesium";
var CENTER_INDEX = 4;
function neighborhoodOf(raster) {
  return Array.from({ length: 9 }, (_2, i2) => i2 === CENTER_INDEX ? raster : void 0);
}
function buildAxis(gridSize, rasterSize) {
  const tiles = new Uint8Array(gridSize * 2);
  const pixels = new Uint32Array(gridSize * 2);
  const weights = new Float64Array(gridSize * 2);
  for (let i2 = 0; i2 < gridSize; i2++) {
    const position = i2 / (gridSize - 1) * rasterSize - 0.5;
    const first = Math.floor(position);
    const fraction = position - first;
    for (let k = 0; k < 2; k++) {
      const pixel = first + k;
      const tile = pixel < 0 ? 0 : pixel >= rasterSize ? 2 : 1;
      tiles[i2 * 2 + k] = tile;
      pixels[i2 * 2 + k] = pixel - (tile - 1) * rasterSize;
      weights[i2 * 2 + k] = k === 0 ? 1 - fraction : fraction;
    }
  }
  return { tiles, pixels, weights };
}
function heightAt({ heights, width, height }, column, row) {
  const x3 = Math.min(Math.max(column, 0), width - 1);
  const y2 = Math.min(Math.max(row, 0), height - 1);
  const x0 = Math.floor(x3);
  const y0 = Math.floor(y2);
  const x1 = Math.min(x0 + 1, width - 1);
  const y1 = Math.min(y0 + 1, height - 1);
  const fx = x3 - x0;
  const fy = y2 - y0;
  const at = (px, py) => heights[py * width + px];
  const north = at(x0, y0) * (1 - fx) + at(x1, y0) * fx;
  const south = at(x0, y1) * (1 - fx) + at(x1, y1) * fx;
  return north * (1 - fy) + south * fy;
}
function touching(position) {
  if (position === 0) return [-1, 0];
  if (position === 1) return [0, 1];
  return [Math.floor(position)];
}
function surfaceHeight(neighborhood, u, v2) {
  let sum = 0;
  let count = 0;
  for (const dy of touching(v2)) {
    for (const dx of touching(u)) {
      const raster = neighborhood[(dy + 1) * 3 + dx + 1];
      if (raster) {
        sum += heightAt(raster, (u - dx) * raster.width - 0.5, (v2 - dy) * raster.height - 0.5);
        count++;
      }
    }
  }
  return count > 0 ? sum / count : void 0;
}
function interiorHeight(rasters, rasterWidth, rows, columns, row, column) {
  let sum = 0;
  let total = 0;
  for (let j2 = row * 2; j2 < row * 2 + 2; j2++) {
    const rasterRow = rows.tiles[j2] * 3;
    const rowStart = rows.pixels[j2] * rasterWidth;
    const rowWeight = rows.weights[j2];
    for (let i2 = column * 2; i2 < column * 2 + 2; i2++) {
      const heights = rasters[rasterRow + columns.tiles[i2]];
      const weight = rowWeight * columns.weights[i2];
      if (heights && weight > 0) {
        sum += weight * heights[rowStart + columns.pixels[i2]];
        total += weight;
      }
    }
  }
  return sum / total;
}
function sampleHeightGrid(neighborhood, gridSize) {
  const center = neighborhood[CENTER_INDEX];
  if (!center) {
    throw new Error("The centre tile is required");
  }
  const { width, height } = center;
  const rasters = neighborhood.map(
    (raster) => raster && raster.width === width && raster.height === height ? raster.heights : void 0
  );
  const columns = buildAxis(gridSize, width);
  const rows = width === height ? columns : buildAxis(gridSize, height);
  const out = new Float32Array(gridSize * gridSize);
  const last = gridSize - 1;
  for (let row = 0, o = 0; row < gridSize; row++) {
    for (let column = 0; column < gridSize; column++, o++) {
      const onOutline = row === 0 || row === last || column === 0 || column === last;
      out[o] = onOutline ? surfaceHeight(neighborhood, column / last, row / last) : interiorHeight(rasters, width, rows, columns, row, column);
    }
  }
  return out;
}
function pixelSize(neighborhood, u, v2, side) {
  let size = 0;
  for (const dy of touching(v2)) {
    for (const dx of touching(u)) {
      const raster = neighborhood[(dy + 1) * 3 + dx + 1];
      if (raster) {
        size = Math.max(size, 1 / raster[side]);
      }
    }
  }
  return size;
}
function slopeAt(heightOf, position, reach, pixel) {
  let from = position - reach;
  let to = position + reach;
  let start = heightOf(from);
  let end = heightOf(to);
  if (start === void 0) {
    from = 0.5 * pixel;
    start = heightOf(from);
  }
  if (end === void 0) {
    to = 1 - 0.5 * pixel;
    end = heightOf(to);
  }
  return to > from ? (end - start) / (to - from) : 0;
}
function sampleSlopeGrid(neighborhood, gridSize) {
  const last = gridSize - 1;
  const out = new Float32Array(gridSize * gridSize * 2);
  for (let row = 0, o = 0; row < gridSize; row++) {
    const v2 = row / last;
    for (let column = 0; column < gridSize; column++) {
      const u = column / last;
      const pixelX = pixelSize(neighborhood, u, v2, "width");
      const pixelY = pixelSize(neighborhood, u, v2, "height");
      const reachX = Math.min(0.5, Math.max(0.5 / last, pixelX));
      const reachY = Math.min(0.5, Math.max(0.5 / last, pixelY));
      out[o++] = slopeAt((x3) => surfaceHeight(neighborhood, x3, v2), u, reachX, pixelX);
      out[o++] = slopeAt((y2) => surfaceHeight(neighborhood, u, y2), v2, reachY, pixelY);
    }
  }
  return out;
}
function overzoomHeights(ancestor, offset) {
  const { width, height } = ancestor;
  const scale = 2 ** offset.levels;
  const heights = new Float32Array(width * height);
  for (let row = 0, o = 0; row < height; row++) {
    const y2 = (offset.y * height + row + 0.5) / scale - 0.5;
    for (let column = 0; column < width; column++, o++) {
      const x3 = (offset.x * width + column + 0.5) / scale - 0.5;
      heights[o] = heightAt(ancestor, x3, y2);
    }
  }
  return { heights, width, height };
}
var ELLIPSOID = Ellipsoid.WGS84;
var MAX_QUANTIZED = 32767;
var NEVER_OCCLUDED = 1e200;
function octEncode({ x: x3, y: y2, z: z2 }) {
  const sum = Math.abs(x3) + Math.abs(y2) + Math.abs(z2);
  let u = x3 / sum;
  let v2 = y2 / sum;
  if (z2 < 0) {
    const foldedU = (1 - Math.abs(v2)) * (u < 0 ? -1 : 1);
    v2 = (1 - Math.abs(u)) * (v2 < 0 ? -1 : 1);
    u = foldedU;
  }
  return [Math.round((u * 0.5 + 0.5) * 255), Math.round((v2 * 0.5 + 0.5) * 255)];
}
function horizonOcclusionPoint(center, positions) {
  const direction = ELLIPSOID.transformPositionToScaledSpace(center);
  Cartesian3.normalize(direction, direction);
  const scaled = new Cartesian3();
  let magnitude = 0;
  for (const position of positions) {
    ELLIPSOID.transformPositionToScaledSpace(position, scaled);
    const length = Cartesian3.magnitude(scaled);
    const cosAlpha = Cartesian3.dot(scaled, direction) / length;
    const sinAlpha = Math.sqrt(Math.max(0, 1 - cosAlpha * cosAlpha));
    const cosBeta = 1 / Math.max(1, length);
    const sinBeta = Math.sqrt(1 - cosBeta * cosBeta);
    const cosine = cosAlpha * cosBeta - sinAlpha * sinBeta;
    if (cosine <= 0) {
      return void 0;
    }
    magnitude = Math.max(magnitude, 1 / cosine);
  }
  return Cartesian3.multiplyByScalar(direction, magnitude, direction);
}
var topologies = /* @__PURE__ */ new Map();
function topologyOf(size) {
  let topology = topologies.get(size);
  if (!topology) {
    const last = size - 1;
    const triangles = [];
    for (let row = 0; row < last; row++) {
      for (let column = 0; column < last; column++) {
        const northWest = row * size + column;
        const southWest = northWest + size;
        triangles.push(northWest, southWest, northWest + 1);
        triangles.push(northWest + 1, southWest, southWest + 1);
      }
    }
    const edge = (index) => Array.from({ length: size }, (_2, i2) => index(i2));
    topology = {
      indices: size * size > 65536 ? new Uint32Array(triangles) : new Uint16Array(triangles),
      westIndices: edge((i2) => (last - i2) * size),
      southIndices: edge((i2) => last * size + i2),
      eastIndices: edge((i2) => (last - i2) * size + last),
      northIndices: edge((i2) => i2)
    };
    topologies.set(size, topology);
  }
  return topology;
}
function createSmoothMesh(neighborhood, gridSize, tilingScheme, tile, skirtHeight, options = {}) {
  const rectangle = tilingScheme.tileXYToRectangle(tile.x, tile.y, tile.level);
  const heights = sampleHeightGrid(neighborhood, gridSize);
  const slopes = sampleSlopeGrid(neighborhood, gridSize);
  const minimumHeight = heights.reduce((a, b2) => Math.min(a, b2));
  const maximumHeight = heights.reduce((a, b2) => Math.max(a, b2));
  const heightScale = MAX_QUANTIZED / (maximumHeight - minimumHeight || 1);
  const { west, south, east, north } = rectangle;
  const mercator = WebMercatorProjection.geodeticLatitudeToMercatorAngle;
  const last = gridSize - 1;
  const count = gridSize * gridSize;
  const quantizedVertices = new Uint16Array(count * 3);
  const encodedNormals = new Uint8Array(count * 2);
  const positions = [];
  const normal = new Cartesian3();
  for (let row = 0, i2 = 0; row < gridSize; row++) {
    const latitude = WebMercatorProjection.mercatorAngleToGeodeticLatitude(
      CesiumMath.lerp(mercator(north), mercator(south), row / last)
    );
    const v2 = Math.round((latitude - south) / (north - south) * MAX_QUANTIZED);
    const sinLat = Math.sin(latitude);
    const cosLat = Math.cos(latitude);
    const length = ELLIPSOID.maximumRadius * cosLat * (east - west);
    for (let column = 0; column < gridSize; column++, i2++) {
      const height = heights[i2];
      quantizedVertices[i2] = Math.round(column / last * MAX_QUANTIZED);
      quantizedVertices[count + i2] = v2;
      quantizedVertices[count * 2 + i2] = Math.round((height - minimumHeight) * heightScale);
      const longitude = CesiumMath.lerp(west, east, column / last);
      positions.push(Cartesian3.fromRadians(longitude, latitude, height, ELLIPSOID));
      const sinLon = Math.sin(longitude);
      const cosLon = Math.cos(longitude);
      const slopeEast = slopes[i2 * 2] / length;
      const slopeSouth = slopes[i2 * 2 + 1] / length;
      const outward = cosLat - slopeSouth * sinLat;
      normal.x = outward * cosLon + slopeEast * sinLon;
      normal.y = outward * sinLon - slopeEast * cosLon;
      normal.z = sinLat + slopeSouth * cosLat;
      encodedNormals.set(octEncode(normal), i2 * 2);
    }
  }
  const middle = Rectangle2.center(rectangle);
  middle.height = (minimumHeight + maximumHeight) / 2;
  const center = Cartographic.toCartesian(middle, ELLIPSOID);
  const radius = positions.reduce((r, p) => Math.max(r, Cartesian3.distance(center, p)), 0);
  const occlusionPoint = horizonOcclusionPoint(center, positions);
  const up = Cartesian3.normalize(center, new Cartesian3());
  const data = new QuantizedMeshTerrainData({
    ...topologyOf(gridSize),
    ...options,
    quantizedVertices,
    encodedNormals,
    minimumHeight,
    maximumHeight,
    boundingSphere: new BoundingSphere(center, radius),
    orientedBoundingBox: OrientedBoundingBox.fromRectangle(
      rectangle,
      minimumHeight,
      maximumHeight,
      ELLIPSOID
    ),
    horizonOcclusionPoint: occlusionPoint ?? Cartesian3.multiplyByScalar(up, NEVER_OCCLUDED, up),
    westSkirtHeight: skirtHeight,
    southSkirtHeight: skirtHeight,
    eastSkirtHeight: skirtHeight,
    northSkirtHeight: skirtHeight
  });
  if (!occlusionPoint) {
    data.upsample = async (_scheme, _x, _y, _level, x3, y2, level) => {
      const levels = level - tile.level;
      const scale = 2 ** levels;
      const offset = { levels, x: x3 - tile.x * scale, y: y2 - tile.y * scale };
      const raster = overzoomHeights(neighborhood[CENTER_INDEX], offset);
      return createSmoothMesh(
        neighborhoodOf(raster),
        gridSize,
        tilingScheme,
        { x: x3, y: y2, level },
        skirtHeight / scale,
        { createdByUpsampling: true }
      );
    };
  }
  return data;
}
var PMTilesTerrainProvider = class _PMTilesTerrainProvider {
  /** Web Mercator, as in all PMTiles archives. */
  tilingScheme = new WebMercatorTilingScheme2();
  /** Raised by Cesium when a tile fails. Without a listener it logs the failure. */
  errorEvent = new CesiumEvent2();
  /** Elevation archives do not tell water from land. */
  hasWaterMask = false;
  /** The `requestVertexNormals` option. Without normals, `Globe.enableLighting` ignores slopes. */
  hasVertexNormals;
  /** Always `true`: instances are only created once the header has been read. */
  ready = true;
  /** Tiles in the archive's zoom range and bounds, as `sampleTerrainMostDetailed` needs it. */
  availability;
  /** The header of the archive, with its zoom range, bounds and tile type. */
  header;
  /** Vertices along each side of a tile. */
  gridSize;
  #archive;
  #stitchEdges;
  #fallbackToParent;
  #placeholderRoot;
  #levelZeroError;
  #pool;
  #tiles;
  #gate;
  #destroyed = false;
  #warnedAboutEncoding = false;
  /** Opens a remote archive. The server must support HTTP Range requests. */
  static fromUrl(url, options) {
    return _PMTilesTerrainProvider.fromPMTiles(archiveFromUrl(url, options), options);
  }
  /** Uses an existing `PMTiles` instance, e.g. one with a source of your own. */
  static async fromPMTiles(archive, options = {}) {
    const opened = await openArchive(archive, options.credit);
    return new _PMTilesTerrainProvider(opened, options);
  }
  constructor(archive, options) {
    const { header, coverage } = archive;
    if (header.tileType === O.Mvt || header.tileType === O.Mlt || header.tileType === O.Jpeg) {
      throw new Error(
        "Terrain requires losslessly encoded raster tiles (PNG or lossless WebP); this archive contains vector or JPEG tiles"
      );
    }
    const gridSize = options.gridSize ?? 65;
    if (!Number.isInteger(gridSize) || gridSize < 2) {
      throw new RangeError("gridSize must be an integer of at least 2");
    }
    const encoding = options.encoding ?? "terrarium";
    resolveElevationDecoder(encoding);
    const guards = resolveElevationGuards(options);
    this.#archive = archive;
    this.header = header;
    this.gridSize = gridSize;
    this.hasVertexNormals = options.requestVertexNormals ?? false;
    this.#stitchEdges = options.stitchEdges ?? false;
    this.#fallbackToParent = options.fallbackToParent ?? true;
    this.#placeholderRoot = options.placeholderRoot ?? true;
    this.#levelZeroError = TerrainProvider.getEstimatedLevelZeroGeometricErrorForAHeightmap(
      this.tilingScheme.ellipsoid,
      gridSize,
      this.tilingScheme.getNumberOfXTilesAtLevel(0)
    );
    this.availability = new TileAvailability(this.tilingScheme, coverage.maxZoom + 1);
    this.availability.addAvailableTileRange(0, 0, 0, 0, 0);
    for (let level = Math.max(1, coverage.minZoom); level <= coverage.maxZoom; level++) {
      for (const range of coverage.rangesAtLevel(level)) {
        this.availability.addAvailableTileRange(
          level,
          range.startX,
          range.startY,
          range.endX,
          range.endY
        );
      }
    }
    this.#gate = new RequestGate(options.maxConcurrentRequests ?? 32);
    this.#tiles = new TileStore({
      archive: archive.archive,
      coverage,
      cacheCapacity: options.maxCacheEntries ?? 256,
      fallbackToParent: this.#fallbackToParent,
      decode: async (bytes, tile, signal) => {
        const raster = await this.#decode(bytes, encoding, options.decodeImage, guards, signal);
        if (raster.allOutOfRange) {
          this.#warnAboutEncoding(tile);
        }
        return raster;
      },
      overzoom: overzoomHeights
    });
    this.#pool = new WorkerPool(options);
  }
  // Cesium accepts a missing credit but its typings do not say so.
  /** Attribution of the archive, or the `credit` option. May be `undefined`. */
  get credit() {
    return this.#archive.credit;
  }
  /** Error in metres that Cesium assumes for a level when it chooses which one to draw. */
  getLevelMaximumGeometricError(level) {
    return this.#levelZeroError / 2 ** level;
  }
  /** Depth in metres of the skirts around tiles of a level. */
  getLevelSkirtHeight(level) {
    return Math.min(this.getLevelMaximumGeometricError(level) * 4, 1e3);
  }
  /**
   * Whether the archive's zoom range and bounds include a tile. The one
   * exception is a placeholder root tile, reported as `undefined` ("unknown"):
   * `false` would stop Cesium from drawing the globe at all.
   */
  getTileDataAvailable(x3, y2, level) {
    if (this.#archive.coverage.contains(x3, y2, level)) {
      return true;
    }
    return level === 0 && x3 === 0 && y2 === 0 && this.#placeholderRoot ? void 0 : false;
  }
  /** Always `undefined`: availability is known from the header. */
  loadTileDataAvailability(_x, _y, _level) {
    return void 0;
  }
  /**
   * Loads the geometry of a tile.
   *
   * - Outside the archive's coverage the promise resolves to `undefined`.
   * - A tile that should exist but does not rejects, unless `fallbackToParent`
   *   supplies it; Cesium then upsamples the parent.
   * - `undefined` instead of a promise means "too busy, ask again", which only
   *   happens for throttled requests made by Cesium itself.
   */
  requestTileGeometry(x3, y2, level, request, signal) {
    if (this.#destroyed) {
      return Promise.reject(destroyedError("terrain provider"));
    }
    const { coverage } = this.#archive;
    const beyondMaxZoom = level > coverage.maxZoom;
    const covered = coverage.intersects(x3, y2, level) && level >= coverage.minZoom;
    const needsRoot = level === 0 && request !== void 0 && this.#placeholderRoot;
    if (!covered || beyondMaxZoom && !this.#fallbackToParent) {
      const flat = needsRoot ? this.#flatTile() : void 0;
      return Promise.resolve(flat).then((data) => {
        if (this.#destroyed) {
          throw destroyedError("terrain provider");
        }
        return data;
      });
    }
    return this.#gate.run(request, signal, async (aborted) => {
      const neighborhood = await this.#loadNeighborhood({ x: x3, y: y2, level }, aborted);
      if (neighborhood[CENTER_INDEX]) {
        return this.#terrainData(neighborhood, x3, y2, level);
      }
      if (needsRoot) {
        return this.#flatTile();
      }
      throw new Error(`Terrain tile ${level}/${x3}/${y2} is not in the archive`);
    });
  }
  isDestroyed() {
    return this.#destroyed;
  }
  /** Stops the workers, aborts pending requests and frees cached tiles. */
  destroy() {
    if (this.#destroyed) {
      return;
    }
    this.#destroyed = true;
    this.#gate.abortAll(destroyedError("terrain provider"));
    this.#tiles.destroy();
    this.#pool.destroy();
  }
  /** Loads a tile and, with `stitchEdges`, those around it. */
  async #loadNeighborhood(tile, signal) {
    const { x: x3, y: y2, level } = tile;
    const count = 2 ** level;
    const loads = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) {
          loads.push(this.#tiles.load(tile, signal));
        } else if (this.#stitchEdges && y2 + dy >= 0 && y2 + dy < count) {
          const neighbor = { x: (x3 + dx + count) % count, y: y2 + dy, level };
          loads.push(this.#tiles.load(neighbor, signal).catch(() => void 0));
        } else {
          loads.push(Promise.resolve(void 0));
        }
      }
    }
    const neighborhood = await Promise.all(loads);
    signal.throwIfAborted();
    return neighborhood;
  }
  async #decode(bytes, encoding, decodeImage, guards, signal) {
    if (!decodeImage && typeof encoding === "string") {
      return this.#pool.run("heights", bytes, { encoding, guards }, signal);
    }
    const image = decodeImage ? await decodeImage(bytes, signal) : await this.#pool.run("rgba", bytes, void 0, signal);
    const { data, width, height } = image;
    const validSize = Number.isInteger(width) && width > 0 && Number.isInteger(height) && height > 0;
    if (!validSize || data.byteLength !== width * height * 4) {
      throw new Error(
        `Decoded image is invalid: ${width}x${height} pixels with ${data.byteLength} bytes of RGBA data`
      );
    }
    return { ...decodeElevationsChecked(data, encoding, guards), width, height };
  }
  #warnAboutEncoding({ x: x3, y: y2, level }) {
    if (this.#warnedAboutEncoding) {
      return;
    }
    this.#warnedAboutEncoding = true;
    console.warn(
      `[cesium-pmtiles] Tile ${level}/${x3}/${y2} has no elevations in range; wrong encoding option?`
    );
  }
  #terrainData(neighborhood, x3, y2, level) {
    const { coverage } = this.#archive;
    const child = (dx, dy) => coverage.contains(x3 * 2 + dx, y2 * 2 + dy, level + 1) ? 1 : 0;
    const childTileMask = child(0, 1) | child(1, 1) << 1 | child(0, 0) << 2 | child(1, 0) << 3;
    const { gridSize } = this;
    if (this.hasVertexNormals) {
      const skirtHeight = this.getLevelSkirtHeight(level);
      const tile = { x: x3, y: y2, level };
      return createSmoothMesh(neighborhood, gridSize, this.tilingScheme, tile, skirtHeight, {
        childTileMask
      });
    }
    const buffer = sampleHeightGrid(neighborhood, gridSize);
    return new HeightmapTerrainData({ buffer, width: gridSize, height: gridSize, childTileMask });
  }
  #flatTile() {
    const raster = { heights: new Float32Array(1), width: 1, height: 1 };
    return this.#terrainData(neighborhoodOf(raster), 0, 0, 0);
  }
};
export {
  DARK_THEME,
  DEFAULT_ELEVATION_GUARDS,
  LIGHT_THEME,
  PMTilesImageryProvider,
  PMTilesTerrainProvider,
  decodeElevations,
  decodeMapboxTerrainRgb,
  decodeTerrarium,
  renderVectorTile,
  resolveVectorTheme
};
