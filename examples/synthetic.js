/**
 * Made-up archives for running the demo without a network. They generate tiles
 * on request but look like `PMTiles` instances to the providers.
 */

import { PbfWriter } from "pbf";

/** As in the PMTiles specification. */
export const TILE_TYPES = { mvt: 1, png: 2 };
const EXTENT = 4096;
/** Every cell of this zoom level contains one town. */
const CELL_ZOOM = 11;

function syntheticArchive(name, tileType, maxZoom, getTile) {
  const header = {
    tileType,
    minZoom: 0,
    maxZoom,
    minLon: -180,
    minLat: -85.0511287,
    maxLon: 180,
    maxLat: 85.0511287,
  };
  return {
    source: { getKey: () => `synthetic ${name}` },
    getHeader: async () => header,
    getMetadata: async () => ({ attribution: `Synthetic ${name}` }),
    getZxy: async (z, x, y) => ({ data: await getTile(z, x, y) }),
  };
}

/** Elevation in metres; `u` and `v` are Web Mercator coordinates from 0 to 1. */
function elevation(u, v) {
  const [x, y] = [u * 2 ** CELL_ZOOM * 2 * Math.PI, v * 2 ** CELL_ZOOM * 2 * Math.PI];
  // Towns, in the middle of their cells, lie in valleys.
  const ridges = (2 + Math.cos(x) + Math.cos(y)) / 4;
  const detail = Math.sin(x * 3.1 + Math.sin(y * 2.3)) * Math.cos(y * 3.7 - x) * 0.15;
  return 200 + 1800 * ridges ** 2 * (1 + detail);
}

export function syntheticTerrain() {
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
        image.data.set([value >> 16, (value >> 8) & 255, value & 255, 255], p);
      }
    }
    context.putImageData(image, 0, 0);
    return (await canvas.convertToBlob({ type: "image/png" })).arrayBuffer();
  });
}

const GEOMETRY_TYPES = { point: 1, line: 2, polygon: 3 };

function writeFeature({ type, points, tags }, pbf) {
  pbf.writePackedVarint(2, tags);
  pbf.writeVarintField(3, GEOMETRY_TYPES[type]);
  const commands = [];
  let [x, y] = [0, 0];
  points.forEach(([toX, toY], i) => {
    if (i < 2) {
      commands.push(i === 0 ? 9 : ((points.length - 1) << 3) | 2);
    }
    const [dx, dy] = [toX - x, toY - y];
    commands.push((dx << 1) ^ (dx >> 31), (dy << 1) ^ (dy >> 31));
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
  const indexIn = (list, item) => (list.includes(item) ? list.indexOf(item) : list.push(item) - 1);
  pbf.writeVarintField(15, 2);
  pbf.writeStringField(1, name);
  for (const { properties, ...feature } of features) {
    const tags = Object.entries(properties).flatMap(([key, value]) => [
      indexIn(keys, key),
      indexIn(values, value),
    ]);
    pbf.writeMessage(2, writeFeature, { ...feature, tags });
  }
  for (const key of keys) pbf.writeStringField(3, key);
  for (const value of values) {
    pbf.writeMessage(4, (text, message) => message.writeStringField(1, text), value);
  }
  pbf.writeVarintField(5, EXTENT);
}

/** The town in a cell, in cell coordinates from 0 to 1. */
function town(cellX, cellY) {
  const layers = { water: [], landuse: [], buildings: [], roads: [], places: [], pois: [] };
  const add = (layer, type, points, properties) => layers[layer].push({ type, points, properties });
  const box = (left, top, right, bottom) => [
    [left, top],
    [right, top],
    [right, bottom],
    [left, bottom],
  ];
  const circle = (x, y, radius) =>
    Array.from({ length: 24 }, (_, i) => {
      const angle = (i / 12) * Math.PI;
      return [x + radius * Math.cos(angle), y + radius * Math.sin(angle)];
    });
  const across = (y) => [
    [0, y],
    [1, y],
  ];

  add("landuse", "polygon", box(0.05, 0.05, 0.3, 0.3), { kind: "forest" });
  add("landuse", "polygon", box(0.36, 0.36, 0.64, 0.64), { kind: "residential" });
  add("landuse", "polygon", circle(0.72, 0.36, 0.06), { kind: "park" });
  add("water", "polygon", circle(0.24, 0.62, 0.09), { kind: "lake" });
  add("water", "line", across(0.72), { kind: "river", name: "Synthetic River" });
  add("roads", "line", across(0.5), {
    kind: "highway",
    kind_detail: "motorway",
    shield_text: `A${(cellX + cellY) % 90}`,
  });
  add("roads", "line", across(0.34), { kind: "rail", kind_detail: "rail" });
  for (let i = 0; i <= 6; i++) {
    const at = 0.38 + i * 0.04;
    const main = i === 3;
    const street = main
      ? { kind: "major_road", kind_detail: "primary", name: "Main Street" }
      : { kind: "minor_road", kind_detail: "residential", name: `${i + 1}th Street` };
    const [from, to] = main ? [0, 1] : [0.38, 0.62];
    add(
      "roads",
      "line",
      [
        [at, from],
        [at, to],
      ],
      street,
    );
    if (!main) {
      add(
        "roads",
        "line",
        [
          [0.38, at],
          [0.62, at],
        ],
        { ...street, name: `Avenue ${i + 1}` },
      );
    }
  }
  for (let i = 0; i < 24; i++) {
    for (let j = 0; j < 24; j++) {
      // Leave out the plots next to a street.
      if (i % 4 !== 3 && j % 4 !== 3) {
        const [x, y] = [0.3835 + i * 0.01, 0.3835 + j * 0.01];
        add("buildings", "polygon", box(x, y, x + 0.006, y + 0.006), { kind: "building" });
      }
    }
  }
  const name = `Town ${cellX}-${cellY}`;
  add("places", "point", [[0.52, 0.52]], { kind: "locality", kind_detail: "town", name });
  add("pois", "point", [[0.5, 0.34]], { kind: "station", name: "Central Station" });
  return layers;
}

export function syntheticBasemap() {
  return syntheticArchive("basemap", TILE_TYPES.mvt, 14, async (z, x, y) => {
    const earth = [
      [-64, -64],
      [4160, -64],
      [4160, 4160],
      [-64, 4160],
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
                Math.round(((cellY + py) / scale - y) * EXTENT),
              ]),
            }));
            layers[name] = [...(layers[name] ?? []), ...placed];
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

/** Longitude and latitude of a town. */
export function townLocation(cellX, cellY) {
  const count = 2 ** CELL_ZOOM;
  const latitude = Math.atan(Math.sinh(Math.PI * (1 - (2 * (cellY + 0.5)) / count)));
  return [((cellX + 0.5) / count) * 360 - 180, (latitude * 180) / Math.PI];
}
