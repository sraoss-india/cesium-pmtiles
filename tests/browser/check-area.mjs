import assert from "node:assert/strict";
import { open } from "node:fs/promises";
import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import { PMTiles } from "pmtiles";

const EPSILON = 1e-6;

/**
 * Proves that the map of the public demo shows no international boundaries, some
 * of which are disputed: no tile has a layer or an attribute for them, and no
 * tile, however low its zoom level, has a single vertex outside of the bounds.
 *
 * `excluded` are places that must not be on the map. Tiles of low zoom levels are
 * larger than the map, so the squares of some do include them. What counts is
 * that nothing is drawn there: no feature may reach as far, not even with the
 * bounding box around it.
 */
export async function checkArea(path, [west, south, east, north], excluded) {
  for (const [name, [longitude, latitude]] of Object.entries(excluded)) {
    assert.ok(longitude > east && latitude > north, `${name} is north and east of the bounds`);
  }
  const file = await open(path);
  try {
    const archive = new PMTiles({
      getKey: () => path,
      getBytes: async (offset, length) => {
        const { buffer, bytesRead } = await file.read(Buffer.alloc(length), 0, length, offset);
        return { data: buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + bytesRead) };
      },
    });
    const header = await archive.getHeader();
    const { minLon, minLat, maxLon, maxLat, minZoom, maxZoom } = header;
    assert.deepEqual([minLon, minLat, maxLon, maxLat], [west, south, east, north]);
    const metadata = await archive.getMetadata();
    assert.ok(!metadata.vector_layers.some(({ id }) => id === "boundaries"));

    const seen = { tiles: 0, features: 0, vertices: 0 };
    const extent = [180, 90, -180, -90];
    const layers = new Set();
    const places = new Set();
    const names = new Set();
    const excludedTiles = [];
    for (let z = 0; z <= maxZoom; z++) {
      const n = 2 ** z;
      const column = (longitude) => Math.floor(((longitude + 180) / 360) * n);
      const row = (latitude) =>
        Math.floor(((1 - Math.asinh(Math.tan((latitude * Math.PI) / 180)) / Math.PI) / 2) * n);
      // One more on every side: the header alone does not prove what the archive contains.
      for (let x = Math.max(0, column(west) - 1); x <= Math.min(n - 1, column(east) + 1); x++) {
        for (let y = Math.max(0, row(north) - 1); y <= Math.min(n - 1, row(south) + 1); y++) {
          // Not getZxy, which consults the header first.
          const tile = await archive.getZxyAttempt(z, x, y);
          if (!tile) continue;
          assert.ok(z >= minZoom);
          seen.tiles++;
          for (const [longitude, latitude] of Object.values(excluded)) {
            if (x === column(longitude) && y === row(latitude))
              excludedTiles.push(`${z}/${x}/${y}`);
          }
          for (const layer of Object.values(new VectorTile(new PbfReader(tile.data)).layers)) {
            layers.add(layer.name);
            for (let i = 0; i < layer.length; i++) {
              const feature = layer.feature(i);
              const { properties } = feature;
              seen.features++;
              const box = [180, 90, -180, -90];
              assert.ok(
                !Object.keys(properties).some((key) => /disputed|^brk_|claimed/.test(key)),
                "no attributes of disputed boundaries",
              );
              if (layer.name === "places") {
                places.add(properties.kind);
                names.add(properties["name:en"] ?? properties.name);
              }
              for (const { x: u, y: v } of feature.loadGeometry().flat()) {
                seen.vertices++;
                const longitude = ((x + u / layer.extent) / n) * 360 - 180;
                const mercator = Math.PI * (1 - (2 * (y + v / layer.extent)) / n);
                const latitude = (Math.atan(Math.sinh(mercator)) * 180) / Math.PI;
                box[0] = Math.min(box[0], longitude);
                box[1] = Math.min(box[1], latitude);
                box[2] = Math.max(box[2], longitude);
                box[3] = Math.max(box[3], latitude);
              }
              for (const [name, [longitude, latitude]] of Object.entries(excluded)) {
                assert.ok(longitude > box[2] && latitude > box[3], `${name} is not on the map`);
              }
              for (const i of [0, 1]) extent[i] = Math.min(extent[i], box[i]);
              for (const i of [2, 3]) extent[i] = Math.max(extent[i], box[i]);
            }
          }
        }
      }
    }
    assert.equal(seen.tiles, header.numAddressedTiles, "every tile was looked at");
    assert.ok(!layers.has("boundaries"), "there are no boundaries");
    assert.ok(!places.has("country") && !places.has("region"), "no names of countries or states");
    assert.ok(
      extent[0] >= west - EPSILON &&
        extent[1] >= south - EPSILON &&
        extent[2] <= east + EPSILON &&
        extent[3] <= north + EPSILON,
      `nothing lies outside of the bounds: ${extent}`,
    );
    return {
      ...seen,
      zooms: [minZoom, maxZoom],
      extent,
      excludedTiles,
      layers: [...layers],
      places: [...places],
      names: [...names],
    };
  } finally {
    await file.close();
  }
}
