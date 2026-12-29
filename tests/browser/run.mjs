/**
 * End-to-end check of the built package in a real browser: native decoding in
 * inline workers, and an actual Cesium globe. Needs Chromium; set CHROMIUM_PATH
 * to use a specific binary.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { buildArchive, encodePng, terrariumPixel } from "../fixtures/archive.ts";
import { addCanvasNoise } from "../fixtures/canvas-noise.ts";
import { townTile } from "../fixtures/mvt.ts";

const root = fileURLToPath(new URL("../..", import.meta.url));

const field = (u, v) => 1500 + 1000 * Math.sin(u * 60) * Math.cos(v * 50);
const tile = (z, x, y, pixel, size = 256) => ({
  z,
  x,
  y,
  data: encodePng(size, size, (c, r) =>
    pixel((x + (c + 0.5) / size) / 2 ** z, (y + (r + 0.5) / size) / 2 ** z),
  ),
});
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
// Zoom 5 to 7 below one level 5 tile covering 0..11.25 E, 0..11.18 N: no root tile.
const regional = (pixel) =>
  [5, 6, 7].flatMap((z) => {
    const n = 2 ** (z - 5);
    return range(16 * n, 16 * n + n - 1).flatMap((x) =>
      range(15 * n, 15 * n + n - 1).map((y) => tile(z, x, y, pixel)),
    );
  });
const bounds = [0, 0, 11.25, 11.1784];
const archives = {
  "/terrain.pmtiles": buildArchive(
    regional((u, v) => terrariumPixel(field(u, v))),
    { bounds, gzip: true, leafSize: 4 },
  ),
  // Northern half red, southern half blue.
  "/imagery.pmtiles": buildArchive(
    [0, 1]
      .flatMap((x) =>
        [0, 1].map((y) => tile(1, x, y, (_u, v) => (v < 0.5 ? [255, 0, 0] : [0, 0, 255]))),
      )
      .concat(tile(0, 0, 0, (_u, v) => (v < 0.5 ? [255, 0, 0] : [0, 0, 255]))),
  ),
  // Full-world ±90° and unspecified [0, 0, 0, 0] bounds (Protomaps planet regression).
  "/world-90.pmtiles": buildArchive(
    [tile(0, 0, 0, (_u, v) => (v < 0.5 ? [255, 0, 0] : [0, 0, 255]))],
    { bounds: [-180, -90, 180, 90] },
  ),
  "/world-zero.pmtiles": buildArchive(
    [tile(0, 0, 0, (_u, v) => (v < 0.5 ? [255, 0, 0] : [0, 0, 255]))],
    { bounds: [0, 0, 0, 0] },
  ),
  // South-east of 0,0. Every tile shows the same town.
  "/basemap.pmtiles": buildArchive(
    [12, 13].flatMap((z) => {
      const [first, last] = [2 ** (z - 1), 2 ** (z - 1) + 2 ** (z - 12) - 1];
      return range(first, last).flatMap((x) =>
        range(first, last).map((y) => ({ z, x, y, data: townTile(4) })),
      );
    }),
    {
      tileType: 1,
      gzip: true,
      bounds: [0, -0.08789, 0.08789, 0],
      metadata: { vector_layers: [{ id: "earth" }, { id: "roads" }] },
    },
  ),
};

const page = `<!doctype html><meta charset="utf-8">
<style>html,body,#globe,.cesium-widget,canvas{margin:0;width:100%;height:100%}</style><div id="globe"></div>
<script>window.CESIUM_BASE_URL = "/node_modules/cesium/Build/CesiumUnminified/";</script>
<script type="importmap">{"imports":{
  "cesium":"/node_modules/cesium/Build/CesiumUnminified/index.js",
  "pmtiles":"/node_modules/pmtiles/dist/esm/index.js",
  "fflate":"/node_modules/fflate/esm/browser.js",
  "pbf":"/node_modules/pbf/index.js",
  "@mapbox/vector-tile":"/node_modules/@mapbox/vector-tile/index.js",
  "@mapbox/point-geometry":"/node_modules/@mapbox/point-geometry/index.js"}}</script>
<script type="module">
  import * as Cesium from "cesium";
  import * as lib from "/dist/index.js";
  Object.assign(window, { Cesium, lib, ready: true });
</script>`;

const types = {
  ".js": "text/javascript",
  ".json": "application/json",
  ".wasm": "application/wasm",
};
/** Requests for the archive with a delay, which is long enough for them to overlap. */
const slow = { requests: 0, active: 0, most: 0 };
archives["/slow.pmtiles"] = archives["/basemap.pmtiles"];

const server = createServer(async (request, response) => {
  const { pathname } = new URL(request.url, "http://localhost");
  const archive = archives[pathname];
  if (archive) {
    const [, start, end] = /bytes=(\d+)-(\d+)/.exec(request.headers.range).map(Number);
    const body = archive.subarray(start, end + 1);
    if (pathname === "/slow.pmtiles") {
      slow.requests++;
      slow.most = Math.max(slow.most, ++slow.active);
      await new Promise((resolve) => setTimeout(resolve, 150));
      slow.active--;
    }
    response.writeHead(206, {
      "Cache-Control": "public, max-age=86400",
      "Content-Length": body.length,
      "Content-Range": `bytes ${start}-${start + body.length - 1}/${archive.length}`,
      ETag: `"${archive.length}"`,
    });
    response.end(body);
  } else if (pathname === "/" || pathname === "/csp") {
    response.writeHead(200, {
      "Content-Type": "text/html",
      ...(pathname === "/csp" && { "Content-Security-Policy": "worker-src 'self'" }),
    });
    response.end(page);
  } else {
    try {
      const body = await readFile(join(root, normalize(decodeURIComponent(pathname))));
      const type = types[extname(pathname)] ?? "application/octet-stream";
      response.writeHead(200, { "Content-Type": type }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});

async function open(path, prepare) {
  const tab = await browser.newPage({ viewport: { width: 400, height: 400 } });
  await prepare?.(tab);
  tab.on("pageerror", (error) => console.error("page error:", error.message));
  await tab.goto(origin + path);
  await tab.waitForFunction(() => window.ready, undefined, { timeout: 60_000 });
  return tab;
}

try {
  const tab = await open("/");

  const decoding = await tab.evaluate(async () => {
    const { PMTilesTerrainProvider } = lib;
    const NativeWorker = window.Worker;
    let started = 0;
    window.Worker = class extends NativeWorker {
      constructor(...args) {
        super(...args);
        started++;
      }
    };
    const grid = async (provider) => (await provider.requestTileGeometry(66, 61, 7))._buffer;
    const url = "/terrain.pmtiles";
    const threaded = await PMTilesTerrainProvider.fromUrl(url);
    const viaWorker = await grid(threaded);
    const workers = started;
    const native = await grid(await PMTilesTerrainProvider.fromUrl(url, { workerCount: 0 }));
    const { OffscreenCanvas } = window;
    window.OffscreenCanvas = undefined;
    const software = await grid(await PMTilesTerrainProvider.fromUrl(url, { workerCount: 0 }));
    window.OffscreenCanvas = OffscreenCanvas;
    const hosted = await PMTilesTerrainProvider.fromUrl(url, {
      workerUrl: "/dist/decode-worker.js",
    });
    const viaHosted = await grid(hosted);
    const same = (other) => viaWorker.every((h, i) => Object.is(h, other[i]));

    // Sustained main-thread blocking and throughput while decoding every tile.
    const fresh = await PMTilesTerrainProvider.fromUrl(url, { stitchEdges: false });
    await fresh.requestTileGeometry(64, 60, 7);
    let longest = 0;
    let last = performance.now();
    let running = true;
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      const now = performance.now();
      longest = Math.max(longest, now - last);
      last = now;
      if (running) channel.port2.postMessage(0);
    };
    channel.port2.postMessage(0);
    const start = performance.now();
    const loads = [];
    for (let x = 64; x < 68; x++) {
      for (let y = 60; y < 64; y++) loads.push(fresh.requestTileGeometry(x, y, 7));
    }
    await Promise.all(loads);
    running = false;
    const perTile = (performance.now() - start) / 15;
    for (const provider of [threaded, hosted, fresh]) provider.destroy();
    return {
      workers,
      native: same(native),
      software: same(software),
      hosted: same(viaHosted),
      finite: viaWorker.every(Number.isFinite),
      varied: new Set(viaWorker).size > 100,
      perTile,
      longest,
    };
  });
  assert.ok(decoding.workers >= 1 && decoding.workers <= 4, "uses inline workers");
  assert.ok(decoding.finite && decoding.varied, "decodes real heights");
  assert.ok(decoding.native, "worker and main-thread native output are bit-identical");
  assert.ok(decoding.software, "native and built-in PNG output are bit-identical");
  assert.ok(decoding.hosted, "self-hosted worker output is bit-identical");
  console.log(
    `ok - decoding: ${decoding.perTile.toFixed(2)} ms/tile fetched and decoded, ` +
      `longest main-thread gap ${decoding.longest.toFixed(1)} ms`,
  );

  // Lossless WebP needs the browser's own encoder.
  const webp = await tab.evaluate(async () => {
    const canvas = new OffscreenCanvas(256, 256);
    const context = canvas.getContext("2d");
    const image = context.createImageData(256, 256);
    for (let i = 0; i < 65536; i++) image.data.set([128 + (i >> 14), i >> 8, i & 255, 255], i * 4);
    context.putImageData(image, 0, 0);
    const blob = await canvas.convertToBlob({ type: "image/webp", quality: 1 });
    return { type: blob.type, bytes: [...new Uint8Array(await blob.arrayBuffer())] };
  });
  assert.equal(webp.type, "image/webp");
  const webpTile = { z: 0, x: 0, y: 0, data: Uint8Array.from(webp.bytes) };
  archives["/webp.pmtiles"] = buildArchive([webpTile], { tileType: 4 });
  const quadrants = (u, v) => [u < 0.5 ? 0 : 255, v < 0.5 ? 0 : 255, 0];
  archives["/sparse.pmtiles"] = buildArchive([tile(0, 0, 0, quadrants)], { maxZoom: 1 });
  archives["/vector.pmtiles"] = buildArchive([tile(0, 0, 0, quadrants)], { tileType: 1 });

  const formats = await tab.evaluate(async () => {
    const terrain = await lib.PMTilesTerrainProvider.fromUrl("/webp.pmtiles", {
      gridSize: 2,
      stitchEdges: true,
    });
    const corners = [...(await terrain.requestTileGeometry(0, 0, 0))._buffer];
    // Reads a pixel of a bottom-row-first bitmap, addressed from the top left of the tile.
    const pixel = (bitmap, x, y) => {
      const context = new OffscreenCanvas(256, 256).getContext("2d");
      context.drawImage(bitmap, 0, 0);
      return [...context.getImageData(x, 255 - y, 1, 1).data];
    };
    const sparse = await lib.PMTilesImageryProvider.fromUrl("/sparse.pmtiles");
    const parentQuarters = [];
    for (const [x, y] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]) {
      parentQuarters.push(pixel(await sparse.requestImage(x, y, 1), 128, 128));
    }
    const vector = await lib.PMTilesImageryProvider.fromUrl("/vector.pmtiles", {
      tileRenderer: (_bytes, { tileWidth, tileHeight }) => {
        const canvas = new OffscreenCanvas(tileWidth, tileHeight);
        const context = canvas.getContext("2d");
        context.fillStyle = "#f00";
        context.fillRect(0, 0, tileWidth, 128);
        return canvas;
      },
    });
    const drawn = await vector.requestImage(0, 0, 0);
    const rendered = [pixel(drawn, 128, 10), pixel(drawn, 128, 245)];
    for (const provider of [terrain, sparse, vector]) provider.destroy();
    return { corners, parentQuarters, rendered };
  });
  // The tile wraps around the antimeridian, so edges average the first and last column.
  const packed = (i) => (i >> 14) * 256 + (i >> 8) + (i & 255) / 256;
  const [top, bottom] = [packed(0) + 127.5 / 256, packed(255 * 256) + 127.5 / 256];
  [top, top, bottom, bottom].forEach((height, i) => {
    assert.ok(Math.abs(formats.corners[i] - height) < 0.004, "decodes lossless WebP exactly");
  });
  assert.deepEqual(formats.parentQuarters, [
    [0, 0, 0, 255],
    [255, 0, 0, 255],
    [0, 255, 0, 255],
    [255, 255, 0, 255],
  ]);
  assert.deepEqual(formats.rendered, [
    [255, 0, 0, 255],
    [0, 0, 0, 0],
  ]);
  console.log("ok - formats: WebP terrain, parent fallback imagery, custom renderer");

  const readTerrain = async () => {
    const results = [];
    for (const options of [
      { workerCount: 0 },
      { workerCount: 1, workerUrl: "/dist/decode-worker.js" },
    ]) {
      const png = await lib.PMTilesTerrainProvider.fromUrl("/terrain.pmtiles", options);
      const webp = await lib.PMTilesTerrainProvider.fromUrl("/webp.pmtiles", options);
      results.push({
        heights: [...(await png.requestTileGeometry(66, 61, 7))._buffer],
        webp: await webp.requestTileGeometry(0, 0, 0).then(
          () => "decoded",
          (error) => error.message,
        ),
      });
      png.destroy();
      webp.destroy();
    }
    return results;
  };
  const exact = await tab.evaluate(readTerrain);
  for (const selective of [false, true]) {
    const noisy = await open("/", async (page) => {
      await page.addInitScript(addCanvasNoise, selective);
      await page.route("**/dist/decode-worker.js", async (route) => {
        const response = await route.fetch();
        const body = `(${addCanvasNoise})(${selective});${await response.text()}`;
        await route.fulfill({ response, body });
      });
    });
    for (const [i, { heights, webp }] of (await noisy.evaluate(readTerrain)).entries()) {
      assert.equal(exact[i].webp, "decoded");
      assert.deepEqual(heights, exact[i].heights, "PNG terrain is exact despite altered canvases");
      assert.match(webp, /not exact in this browser; use PNG tiles/);
    }
    await noisy.close();
  }
  console.log("ok - altered canvases: PNG terrain exact, WebP refused, with and without workers");

  const vector = await tab.evaluate(async () => {
    const { PMTilesImageryProvider, LIGHT_THEME, DARK_THEME } = lib;
    const url = "/basemap.pmtiles";
    const pixels = (bitmap) => {
      const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
      context.drawImage(bitmap, 0, 0);
      return context.getImageData(0, 0, bitmap.width, bitmap.height).data;
    };
    // Addressed in tile units from the top left; bitmaps are stored bottom row first.
    const color = (data, x, y) => {
      const [column, row] = [x >> 3, 511 - (y >> 3)];
      const at = (row * 512 + column) * 4;
      return `#${[...data.subarray(at, at + 3)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
    };
    const same = (a, b) => a.length === b.length && a.every((value, i) => value === b[i]);
    // Columns between pure land and pure water. Enlarging zoom 13 images would blur several.
    const shoreWidth = (data, { earth, water }) => {
      const row = Array.from({ length: 512 }, (_, column) => color(data, column * 8, 1600));
      return row.includes(earth) && row.includes(water)
        ? row.filter((c) => c !== earth && c !== water).length
        : Number.NaN;
    };
    const result = { themes: [] };
    for (const [vectorTheme, theme] of [
      ["light", LIGHT_THEME],
      ["dark", DARK_THEME],
    ]) {
      const provider = await PMTilesImageryProvider.fromUrl(url, { vectorTheme });
      const image = await provider.requestImage(4096, 4096, 13);
      const data = pixels(image);
      const mainThread = await PMTilesImageryProvider.fromUrl(url, { vectorTheme, workerCount: 0 });
      const { OffscreenCanvas: Native } = window;
      const viaMain = pixels(await mainThread.requestImage(4096, 4096, 13));
      window.OffscreenCanvas = undefined;
      const viaElement = await provider.requestImage(4097, 4096, 13);
      window.OffscreenCanvas = Native;
      result.themes.push({
        size: [image.width, image.height],
        water: color(data, 500, 300) === theme.water,
        forest: color(data, 3600, 2900) === theme.forest,
        earth: color(data, 100, 2400) === theme.earth,
        opaque: data.every((value, i) => i % 4 !== 3 || value === 255),
        labelled: new Set(new Uint32Array(data.buffer)).size > 50,
        mainThread: same(data, viaMain),
        element: same(data, pixels(viaElement)),
        // Zoom 15 shows a sixteenth of a zoom 13 tile; the shore of the lake crosses this one.
        shore: shoreWidth(pixels(await provider.requestImage(16384, 16384, 15)), theme),
        maximumLevel: provider.maximumLevel,
      });
      provider.destroy();
      mainThread.destroy();
    }

    const vectorLayers = { water: false, labels: false };
    const hidden = await Promise.all(
      [{}, { workerCount: 0 }].map(async (options) => {
        const provider = await PMTilesImageryProvider.fromUrl(url, { ...options, vectorLayers });
        const data = pixels(await provider.requestImage(4096, 4096, 13));
        provider.destroy();
        return data;
      }),
    );
    result.lake = color(hidden[0], 500, 300) === LIGHT_THEME.earth;
    result.hiddenAlike = same(...hidden);

    const custom = await PMTilesImageryProvider.fromUrl(url, {
      tileRenderer: (bytes, { level, tileWidth: tileSize }) => {
        const canvas = new OffscreenCanvas(tileSize * 2, tileSize * 2);
        const afterRender = (context, { tile, project }) => {
          const [[{ x, y }]] = project(tile.layers.pois.feature(0));
          context.fillStyle = "#ff0000";
          context.fillRect(x - 3, y - 3, 6, 6);
        };
        const options = { theme: LIGHT_THEME, level, tileSize, pixelRatio: 2, afterRender };
        lib.renderVectorTile(canvas.getContext("2d"), bytes, options);
        return canvas;
      },
    });
    result.marker = color(pixels(await custom.requestImage(4096, 4096, 13)), 2048, 1600);
    custom.destroy();
    return result;
  });
  for (const { shore, maximumLevel, ...checks } of vector.themes) {
    assert.deepEqual(checks, {
      size: [512, 512],
      water: true,
      forest: true,
      earth: true,
      opaque: true,
      labelled: true,
      mainThread: true,
      element: true,
    });
    assert.equal(maximumLevel, 17);
    assert.ok(shore <= 1, "overzoomed tiles are redrawn, not enlarged");
  }
  console.log(
    "ok - vector: built-in light and dark themes in workers, on the page and on a canvas element",
  );

  assert.ok(vector.lake, "workers leave out hidden layers");
  assert.ok(vector.hiddenAlike, "hidden layers look the same in workers and on the page");
  assert.equal(vector.marker, "#ff0000");
  console.log("ok - vector: hidden layers in workers and on the page, afterRender");

  const switching = async (step) =>
    tab.evaluate(async (step) => {
      const { PMTilesImageryProvider, LIGHT_THEME, DARK_THEME } = lib;
      if (step === "light") {
        window.themed = await PMTilesImageryProvider.fromUrl("/slow.pmtiles");
      } else {
        const previous = window.themed;
        window.themed = previous.withVectorTheme(step);
        previous.destroy();
      }
      const tiles = [
        [4096, 4096, 13],
        [4097, 4096, 13],
        [4096, 4097, 13],
        [4097, 4097, 13],
        [16384, 16384, 15],
      ];
      const start = performance.now();
      const images = await Promise.all(tiles.map((tile) => window.themed.requestImage(...tile)));
      const time = performance.now() - start;
      const context = new OffscreenCanvas(512, 512).getContext("2d");
      const theme = step === "dark" ? DARK_THEME : LIGHT_THEME;
      const correct = images.slice(0, 4).every((image) => {
        context.drawImage(image, 0, 0);
        const [r, g, b] = context.getImageData(62, 511 - 37, 1, 1).data;
        return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}` === theme.water;
      });
      return { correct, time };
    }, step);
  const light = await switching("light");
  const { requests, most } = slow;
  const dark = await switching("dark");
  assert.ok(light.correct && dark.correct, "both themes have their own colours");
  assert.ok(most >= 4, `tiles of one archive load at the same time, not one by one: ${most}`);
  assert.ok(requests >= 6, "the first theme uses the network");
  assert.equal(slow.requests - requests, 0, "switching the theme makes no requests");
  await tab.evaluate(() => window.themed.destroy());
  console.log(
    `ok - theme switch: 0 requests, ${dark.time.toFixed(0)} ms for 5 tiles ` +
      `(${requests} requests, ${light.time.toFixed(0)} ms at first; ${most} at a time)`,
  );

  for (const requestVertexNormals of [false, true]) {
    const globe = await tab.evaluate(async (requestVertexNormals) => {
      const terrainProvider = await lib.PMTilesTerrainProvider.fromUrl("/terrain.pmtiles", {
        requestVertexNormals,
        stitchEdges: requestVertexNormals,
      });
      const imagery = await lib.PMTilesImageryProvider.fromUrl("/imagery.pmtiles");
      const errors = [];
      for (const provider of [terrainProvider, imagery]) {
        provider.errorEvent.addEventListener((error) => errors.push(error.message));
      }
      const widget = new Cesium.CesiumWidget("globe", {
        terrainProvider,
        baseLayer: new Cesium.ImageryLayer(imagery),
        // Only renders when asked, so this also proves that loading triggers updates.
        requestRenderMode: true,
        maximumRenderTimeChange: Number.POSITIVE_INFINITY,
        contextOptions: { webgl: { preserveDrawingBuffer: true } },
        skyBox: false,
        skyAtmosphere: false,
      });
      const { scene } = widget;
      scene.globe.showGroundAtmosphere = false;
      const settle = async () => {
        const deadline = performance.now() + 60_000;
        let quiet = 0;
        while (quiet < 10 && performance.now() < deadline) {
          await new Promise((resolve) => setTimeout(resolve, 100));
          quiet = scene.globe.tilesLoaded ? quiet + 1 : 0;
        }
        return quiet >= 10;
      };
      // Colour on the vertical centre line, at a fraction of the height from the top.
      const pixel = (fraction) => {
        const gl = scene.canvas.getContext("webgl2");
        const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
        const out = new Uint8Array(4);
        const y = Math.round(height * (1 - fraction));
        gl.readPixels(width >> 1, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, out);
        return [...out];
      };
      widget.camera.setView({ destination: Cesium.Cartesian3.fromDegrees(-60, 0, 12_000_000) });
      const settledFar = await settle();
      scene.render();
      const north = pixel(0.35);
      const south = pixel(0.65);

      const target = Cesium.Cartographic.fromDegrees(5.6, 5.6);
      widget.camera.setView({ destination: Cesium.Cartesian3.fromDegrees(5.6, 5.6, 60_000) });
      const settledNear = await settle();
      const rendered = scene.globe.getHeight(target);
      const drawn = scene.globe._surface._tilesToRender.map(({ data }) => data.renderedMesh);
      const normals = drawn.length > 0 && drawn.every((mesh) => mesh.encoding.hasVertexNormals);
      const [sampled] = await Cesium.sampleTerrainMostDetailed(terrainProvider, [target.clone()]);
      widget.destroy();
      terrainProvider.destroy();
      imagery.destroy();
      return {
        settledFar,
        settledNear,
        north,
        south,
        rendered,
        sampled: sampled.height,
        normals,
        errors,
      };
    }, requestVertexNormals);
    const v = 0.5 - Math.asinh(Math.tan((5.6 * Math.PI) / 180)) / (2 * Math.PI);
    const expected = field(5.6 / 360 + 0.5, v);
    console.log("globe:", JSON.stringify(globe), "expected height:", expected.toFixed(2));
    assert.ok(globe.settledFar && globe.settledNear, "tiles finish loading in requestRenderMode");
    assert.ok(globe.north[0] > 100 && globe.north[2] < 50, "north is drawn at the top");
    assert.ok(globe.south[2] > 100 && globe.south[0] < 50, "south is drawn at the bottom");
    assert.ok(Math.abs(globe.rendered - expected) < 10, "the globe shows the archive's terrain");
    assert.ok(Math.abs(globe.sampled - expected) < 10, "sampling returns the archive's terrain");
    assert.equal(globe.normals, requestVertexNormals);
    assert.deepEqual(globe.errors, []);
  }
  console.log(
    "ok - globe: with and without normals, regional terrain without a root tile, imagery orientation, sampling",
  );

  for (const url of ["/world-90.pmtiles", "/world-zero.pmtiles"]) {
    const pageErrors = [];
    const worldTab = await open("/");
    worldTab.on("pageerror", (error) => pageErrors.push(error.message));
    const world = await worldTab.evaluate(async (archiveUrl) => {
      const imagery = await lib.PMTilesImageryProvider.fromUrl(archiveUrl);
      const errors = [];
      const renderErrors = [];
      imagery.errorEvent.addEventListener((error) => errors.push(error.message));
      const widget = new Cesium.CesiumWidget("globe", {
        baseLayer: new Cesium.ImageryLayer(imagery),
        skyBox: false,
        skyAtmosphere: false,
      });
      const { scene } = widget;
      scene.renderError.addEventListener((_scene, error) =>
        renderErrors.push(String(error?.message ?? error)),
      );
      scene.globe.showGroundAtmosphere = false;
      widget.camera.setView({ destination: Cesium.Cartesian3.fromDegrees(0, 80, 8_000_000) });
      const deadline = performance.now() + 30_000;
      let quiet = 0;
      while (quiet < 5 && performance.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        quiet = scene.globe.tilesLoaded ? quiet + 1 : 0;
      }
      scene.render();
      const overlay = document.querySelector(".cesium-widget-errorPanel");
      const scheme = imagery.tilingScheme.rectangle;
      const rect = imagery.rectangle;
      const inBounds =
        rect.north <= scheme.north &&
        rect.south >= scheme.south &&
        rect.west >= scheme.west &&
        rect.east <= scheme.east;
      widget.destroy();
      imagery.destroy();
      return {
        settled: quiet >= 5,
        inBounds,
        errors,
        renderErrors,
        overlayText: overlay ? overlay.textContent : "",
      };
    }, url);
    await worldTab.close();
    assert.ok(world.settled, `${url}: full-world globe tiles finish loading`);
    assert.ok(world.inBounds, `${url}: provider.rectangle stays within tilingScheme.rectangle`);
    assert.deepEqual(world.errors, [], `${url}: no provider errors`);
    assert.deepEqual(world.renderErrors, [], `${url}: no render-loop errors`);
    assert.equal(world.overlayText, "", `${url}: no Cesium error panel`);
    assert.deepEqual(pageErrors, [], `${url}: no uncaught page errors`);
  }
  console.log("ok - globe: full-world [-180, -90, 180, 90] and [0, 0, 0, 0] render cleanly");

  const strict = await open("/csp");
  const csp = await strict.evaluate(async () => {
    const heights = async (options) => {
      const provider = await lib.PMTilesTerrainProvider.fromUrl("/terrain.pmtiles", options);
      const data = await provider.requestTileGeometry(66, 61, 7);
      provider.destroy();
      return data._buffer;
    };
    const blocked = await heights();
    const hosted = await heights({ workerUrl: "/dist/decode-worker.js" });
    return blocked.length === 65 * 65 && blocked.every((h, i) => h === hosted[i]);
  });
  assert.ok(csp, "falls back when CSP blocks blob workers");
  console.log("ok - content security policy: automatic fallback and self-hosted worker");

  const directory = await mkdtemp(join(tmpdir(), "cesium-pmtiles-"));
  const localArchive = join(directory, "town.pmtiles");
  await writeFile(localArchive, archives["/basemap.pmtiles"]);
  const demo = spawn(
    process.execPath,
    [join(root, "examples/serve.mjs"), "--pmtiles", localArchive],
    {
      env: { ...process.env, HOST: "127.0.0.1", PORT: "0" },
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  try {
    const [output] = await once(demo.stdout, "data");
    const address = /http:\/\/\S+/.exec(String(output))[0];
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    const problems = [];
    page.on("pageerror", (error) => problems.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") problems.push(message.text());
    });
    await page.goto(`${address}?offline`);
    await page.waitForFunction(
      () => window.demo?.stats.map.tiles > 0 && window.demo.widget.scene.globe.tilesLoaded,
      undefined,
      { timeout: 90_000 },
    );
    await page.selectOption("#theme", "dark");
    await page.selectOption("#gridSize", "33");
    await page.waitForFunction(() => window.demo.widget.scene.globe.tilesLoaded);
    const status = () => page.textContent("#status");
    assert.equal(await status(), "Showing a generated map. Showing a generated terrain.");
    assert.deepEqual(problems, []);
    // Nothing comes from Cesium ion, so nothing may claim so.
    const credits = await page.textContent(".cesium-widget-credits");
    assert.match(credits, /CesiumJS/);
    assert.equal(await page.locator(".cesium-widget-credits img").count(), 0, "no ion logo");
    assert.deepEqual(await page.locator("#presets button").allTextContents(), [
      "Town",
      "Streets",
      "Region",
    ]);
    await page.click("#toggle");
    assert.ok(await page.isHidden("#panel"), "the panel can be collapsed");
    const phone = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await phone.goto(`${address}?offline`);
    assert.ok(await phone.isHidden("#panel"), "narrow screens show the globe first");
    await phone.click("#toggle");
    assert.ok(await phone.isVisible("#theme"));
    await phone.close();
    // Unreachable archives are replaced one by one.
    await page.goto(`${address}?pmtiles=/missing.pmtiles&terrain=/missing.pmtiles`);
    await page.waitForFunction(() => window.demo, undefined, { timeout: 30_000 });
    assert.match(await status(), /generated map instead.*missing\.pmtiles.*404/s);
    for (const bad of ["http%3A%2F%2F%5B", "javascript:alert(1)", "data:,x"]) {
      await page.goto(`${address}?offline&pmtiles=${bad}&encoding=unknown`);
      await page.waitForFunction(() => window.demo, undefined, { timeout: 30_000 });
      assert.match(await page.textContent("#problem"), /address of the map is not valid/);
      assert.equal(await status(), "Showing a generated map. Showing a generated terrain.");
    }
    console.log("ok - demo: unusable addresses");
    for (const path of ["package.json", "examples/%2e%2e/package.json", ".git/config"]) {
      assert.equal((await fetch(address + path)).status, 404, `${path} is not served`);
    }
    console.log("ok - demo: offline mode, credits, collapsible panel");

    let ranges = 0;
    page.on("request", (request) => {
      if (request.url().endsWith("/local/town.pmtiles")) ranges++;
    });
    await page.goto(`${address}?pmtiles=/local/town.pmtiles&terrain=/missing.pmtiles`);
    // For a while, because the globe seems complete in between levels of detail too.
    const idle = async () => {
      for (let quiet = 0, tries = 0; quiet < 8; tries++) {
        assert.ok(tries < 400, "the globe finishes loading");
        await page.waitForTimeout(100);
        const complete = await page.evaluate(() => {
          const { scene } = window.demo?.widget ?? {};
          // The plain layer and the map; a third one while themes are changing.
          return scene?.globe.tilesLoaded && scene.imageryLayers.length === 2;
        });
        quiet = complete ? quiet + 1 : 0;
      }
    };
    await page.waitForFunction(() => window.demo?.stats.map.tiles > 0);
    await idle();
    // The page of the custom URL form: its fields keep what was loaded.
    assert.equal(await page.inputValue("[name=pmtiles]"), "/local/town.pmtiles");
    const before = { ranges, ...(await page.evaluate(() => ({ ...window.demo.stats.map }))) };
    for (const theme of ["dark", "light"]) {
      await page.selectOption("#theme", theme);
      await page.waitForFunction(() => window.demo.widget.scene.imageryLayers.length === 3);
      await idle();
    }
    const after = await page.evaluate(() => window.demo.stats.map);
    assert.ok(before.ranges > 2, "the map came from the network");
    assert.equal(ranges, before.ranges, "changing the theme makes no requests");
    assert.ok(after.tiles >= before.tiles + 2, "changing the theme draws the tiles again");
    assert.ok(before.network.length > 0 && before.work.length > 0, "measures both kinds of time");
    console.log(`ok - demo: ${after.tiles - before.tiles} tiles in other themes, 0 requests`);

    // Many more samples than the page keeps: requests for both archives, and overzoomed tiles.
    const lengths = await page.evaluate(async () => {
      const { stats, widget } = window.demo;
      const { imageryProvider } = widget.scene.imageryLayers.get(1);
      const sixty = Array.from({ length: 60 }, (_, i) => i);
      let count = 0;
      const seen = new Promise((resolve) => {
        new PerformanceObserver((list, observer) => {
          count += list.getEntries().length;
          if (count >= 120) {
            observer.disconnect();
            resolve();
          }
        }).observe({ type: "resource" });
      });
      const headers = { Range: "bytes=0-9" };
      const urls = ["/local/town.pmtiles", "/missing.pmtiles"];
      await Promise.all([
        ...sixty.flatMap(() =>
          urls.map(async (url) => (await fetch(url, { headers, cache: "no-store" })).text()),
        ),
        ...sixty.map((i) => imageryProvider.requestImage(32768 + (i % 8), 32768 + (i >> 3), 16)),
      ]);
      await seen;
      const { map, terrain } = stats;
      return [map.network, map.queued, map.work, terrain.network, terrain.queued, terrain.work].map(
        (samples) => samples.length,
      );
    });
    assert.deepEqual(lengths.slice(0, 5), [50, 50, 50, 50, 50], "keeps the latest 50 samples");
    assert.ok(lengths[5] <= 50);
    console.log("ok - demo: bounded timing history");

    const archive = archives["/basemap.pmtiles"];
    const get = (Range) => fetch(`${address}local/town.pmtiles`, { headers: { Range } });
    const part = await get("bytes=0-6");
    assert.equal(part.status, 206);
    assert.equal(part.headers.get("content-range"), `bytes 0-6/${archive.length}`);
    assert.equal(await part.text(), "PMTiles");
    const last = await get(`bytes=${archive.length - 1}-${archive.length + 9}`);
    assert.equal((await last.arrayBuffer()).byteLength, 1, "ends with the file");
    assert.equal((await get(`bytes=${archive.length}-${archive.length + 9}`)).status, 416);
    console.log("ok - demo server: ranges");
  } finally {
    demo.kill();
    await rm(directory, { recursive: true });
  }
} finally {
  await browser.close();
  server.close();
}
