import {
  BoundingSphere,
  Cartesian3,
  Cartographic,
  Math as CesiumMath,
  Ellipsoid,
  OrientedBoundingBox,
  QuantizedMeshTerrainData,
  Rectangle,
  type TilingScheme,
  WebMercatorProjection,
} from "cesium";
import {
  CENTER_INDEX,
  type Neighborhood,
  neighborhoodOf,
  overzoomHeights,
  sampleHeightGrid,
  sampleSlopeGrid,
} from "./height-grid.js";
import type { TileCoordinates } from "./tile-store.js";
import type { HeightRaster } from "./worker-protocol.js";

const ELLIPSOID = Ellipsoid.WGS84;

/** Largest value of a quantised coordinate. */
const MAX_QUANTIZED = 32767;

/**
 * Distance of the occlusion point of tiles that have none because they are too large.
 * Strictly, any point is hidden from the opposite side of the globe. But Cesium compares
 * squares, and this one overflows, so that no camera above the ellipsoid finds the point
 * hidden. From below it, only the far side is, and Cesium never tests a single root tile.
 */
const NEVER_OCCLUDED = 1e200;

/**
 * Packs a direction of any length into two bytes, the "oct" encoding of quantized
 * meshes. Cesium's own function is not public in all supported versions.
 */
export function octEncode({ x, y, z }: Cartesian3): [number, number] {
  const sum = Math.abs(x) + Math.abs(y) + Math.abs(z);
  let u = x / sum;
  let v = y / sum;
  if (z < 0) {
    const foldedU = (1 - Math.abs(v)) * (u < 0 ? -1 : 1);
    v = (1 - Math.abs(u)) * (v < 0 ? -1 : 1);
    u = foldedU;
  }
  return [Math.round((u * 0.5 + 0.5) * 255), Math.round((v * 0.5 + 0.5) * 255)];
}

/**
 * The point above `center`, scaled so that the ellipsoid is a unit sphere, that
 * disappears behind the horizon only after all `positions` have. There is none if
 * they are too far apart. See https://cesium.com/blog/2013/05/09/computing-the-horizon-occlusion-point/
 */
export function horizonOcclusionPoint(
  center: Cartesian3,
  positions: readonly Cartesian3[],
): Cartesian3 | undefined {
  const direction = ELLIPSOID.transformPositionToScaledSpace(center);
  Cartesian3.normalize(direction, direction);
  const scaled = new Cartesian3();
  let magnitude = 0;
  for (const position of positions) {
    ELLIPSOID.transformPositionToScaledSpace(position, scaled);
    const length = Cartesian3.magnitude(scaled);
    const cosAlpha = Cartesian3.dot(scaled, direction) / length;
    const sinAlpha = Math.sqrt(Math.max(0, 1 - cosAlpha * cosAlpha));
    // Points below the ellipsoid count as being on it.
    const cosBeta = 1 / Math.max(1, length);
    const sinBeta = Math.sqrt(1 - cosBeta * cosBeta);
    const cosine = cosAlpha * cosBeta - sinAlpha * sinBeta;
    if (cosine <= 0) {
      return undefined;
    }
    magnitude = Math.max(magnitude, 1 / cosine);
  }
  return Cartesian3.multiplyByScalar(direction, magnitude, direction);
}

interface Topology {
  indices: Uint16Array | Uint32Array;
  /** From south to north or from west to east, as Cesium wants them. */
  westIndices: number[];
  southIndices: number[];
  eastIndices: number[];
  northIndices: number[];
}

const topologies = new Map<number, Topology>();

/** Triangles and edges of a regular grid, row by row from the north-west. Same for all tiles. */
function topologyOf(size: number): Topology {
  let topology = topologies.get(size);
  if (!topology) {
    const last = size - 1;
    const triangles: number[] = [];
    for (let row = 0; row < last; row++) {
      for (let column = 0; column < last; column++) {
        const northWest = row * size + column;
        const southWest = northWest + size;
        triangles.push(northWest, southWest, northWest + 1);
        triangles.push(northWest + 1, southWest, southWest + 1);
      }
    }
    const edge = (index: (i: number) => number) => Array.from({ length: size }, (_, i) => index(i));
    topology = {
      indices: size * size > 65536 ? new Uint32Array(triangles) : new Uint16Array(triangles),
      westIndices: edge((i) => (last - i) * size),
      southIndices: edge((i) => last * size + i),
      eastIndices: edge((i) => (last - i) * size + last),
      northIndices: edge((i) => i),
    };
    topologies.set(size, topology);
  }
  return topology;
}

/**
 * The same grid as in a `HeightmapTerrainData`, with a normal at each vertex.
 * Quantized meshes are the only terrain that Cesium accepts normals for.
 */
export function createSmoothMesh(
  neighborhood: Neighborhood,
  gridSize: number,
  tilingScheme: TilingScheme,
  tile: TileCoordinates,
  skirtHeight: number,
  options: { childTileMask?: number; createdByUpsampling?: boolean } = {},
): QuantizedMeshTerrainData {
  const rectangle = tilingScheme.tileXYToRectangle(tile.x, tile.y, tile.level);
  const heights = sampleHeightGrid(neighborhood, gridSize);
  const slopes = sampleSlopeGrid(neighborhood, gridSize);
  const minimumHeight = heights.reduce((a, b) => Math.min(a, b));
  const maximumHeight = heights.reduce((a, b) => Math.max(a, b));
  const heightScale = MAX_QUANTIZED / (maximumHeight - minimumHeight || 1);

  const { west, south, east, north } = rectangle;
  const mercator = WebMercatorProjection.geodeticLatitudeToMercatorAngle;
  const last = gridSize - 1;
  const count = gridSize * gridSize;
  const quantizedVertices = new Uint16Array(count * 3);
  const encodedNormals = new Uint8Array(count * 2);
  const positions: Cartesian3[] = [];
  const normal = new Cartesian3();

  for (let row = 0, i = 0; row < gridSize; row++) {
    // Rows are evenly spaced in Web Mercator, but Cesium expects fractions of the latitude.
    const latitude = WebMercatorProjection.mercatorAngleToGeodeticLatitude(
      CesiumMath.lerp(mercator(north), mercator(south), row / last),
    );
    const v = Math.round(((latitude - south) / (north - south)) * MAX_QUANTIZED);
    const sinLat = Math.sin(latitude);
    const cosLat = Math.cos(latitude);
    // Metres along each side of the tile at this latitude, on a sphere, which is within 1 %.
    const length = ELLIPSOID.maximumRadius * cosLat * (east - west);
    for (let column = 0; column < gridSize; column++, i++) {
      const height = heights[i] as number;
      quantizedVertices[i] = Math.round((column / last) * MAX_QUANTIZED);
      quantizedVertices[count + i] = v;
      quantizedVertices[count * 2 + i] = Math.round((height - minimumHeight) * heightScale);

      const longitude = CesiumMath.lerp(west, east, column / last);
      positions.push(Cartesian3.fromRadians(longitude, latitude, height, ELLIPSOID));

      // up - slopeEast * east + slopeSouth * north, in Earth-centred coordinates.
      const sinLon = Math.sin(longitude);
      const cosLon = Math.cos(longitude);
      const slopeEast = (slopes[i * 2] as number) / length;
      const slopeSouth = (slopes[i * 2 + 1] as number) / length;
      const outward = cosLat - slopeSouth * sinLat;
      normal.x = outward * cosLon + slopeEast * sinLon;
      normal.y = outward * sinLon - slopeEast * cosLon;
      normal.z = sinLat + slopeSouth * cosLat;
      encodedNormals.set(octEncode(normal), i * 2);
    }
  }

  // Cesium draws the mesh relative to this centre, which has to be close to the surface.
  const middle = Rectangle.center(rectangle);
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
      ELLIPSOID,
    ),
    horizonOcclusionPoint: occlusionPoint ?? Cartesian3.multiplyByScalar(up, NEVER_OCCLUDED, up),
    westSkirtHeight: skirtHeight,
    southSkirtHeight: skirtHeight,
    eastSkirtHeight: skirtHeight,
    northSkirtHeight: skirtHeight,
  });
  if (!occlusionPoint) {
    // Development builds of Cesium cannot upsample such large tiles: they insist on
    // an occlusion point for the result. So this derives descendants from the raster.
    data.upsample = async (_scheme, _x, _y, _level, x, y, level) => {
      const levels = level - tile.level;
      const scale = 2 ** levels;
      const offset = { levels, x: x - tile.x * scale, y: y - tile.y * scale };
      const raster = overzoomHeights(neighborhood[CENTER_INDEX] as HeightRaster, offset);
      return createSmoothMesh(
        neighborhoodOf(raster),
        gridSize,
        tilingScheme,
        { x, y, level },
        skirtHeight / scale,
        { createdByUpsampling: true },
      );
    };
  }
  return data;
}
