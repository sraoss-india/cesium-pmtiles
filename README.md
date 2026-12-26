# @sraoss-india/cesium-pmtiles

[![npm version](https://img.shields.io/npm/v/@sraoss-india/cesium-pmtiles)](https://www.npmjs.com/package/@sraoss-india/cesium-pmtiles)
[![CI](https://github.com/sraoss-india/cesium-pmtiles/actions/workflows/ci.yml/badge.svg)](https://github.com/sraoss-india/cesium-pmtiles/actions/workflows/ci.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A ready-styled [Protomaps](https://protomaps.com) basemap for
[CesiumJS](https://cesium.com/platform/cesiumjs/), straight from one
[PMTiles](https://docs.protomaps.com/pmtiles/) file. Drawn in Web Workers at 2×
resolution, with light and dark themes that switch without refetching. Optional
Terrarium and Mapbox terrain.

**[Live demo: Darjeeling, Everest and Kanchenjunga from two static files](https://sraoss-india.github.io/cesium-pmtiles/)**

| Light                                                                                                            | Dark                                                                 |
| ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| ![Darjeeling with its mountain railway, roads and shields in the light theme](docs/assets/darjeeling-light.webp) | ![The same view in the dark theme](docs/assets/darjeeling-dark.webp) |

There is no tile server to run, no API key and no third-party service to call: put
the file on any storage that supports HTTP Range requests.

- **`PMTilesImageryProvider`** draws [Protomaps](https://docs.protomaps.com/basemaps/downloads)
  vector basemaps with a built-in light or dark style, and shows raster archives
  (PNG, WebP, JPEG, AVIF).
- **`PMTilesTerrainProvider`** turns Terrarium, Mapbox Terrain-RGB or
  custom-encoded elevation archives into terrain, optionally with tile edges that
  match exactly.

Tiles are decoded and drawn in Web Workers. Both providers cancel, deduplicate
and cache requests, fill gaps from parent tiles, and read zoom range, bounds and
attribution from the archive.

## Install

```sh
npm install @sraoss-india/cesium-pmtiles cesium
```

The package is ESM only. `cesium` (1.107 or later) is a peer dependency. The
worker is embedded, so bundlers need no extra configuration for this package.

Cesium itself needs its static files: copy `node_modules/cesium/Build/Cesium` to
your site and set `window.CESIUM_BASE_URL` to its address before importing
`cesium`, or use a Cesium plugin for your bundler.

## Quick start

Each example goes on with this widget, which uses no online services:

```js
import { CesiumWidget } from "cesium";
import { PMTilesImageryProvider, PMTilesTerrainProvider } from "@sraoss-india/cesium-pmtiles";

const widget = new CesiumWidget("map", { baseLayer: false });
```

**Vector basemap** in the Protomaps schema, with a built-in style:

```js
const basemap = await PMTilesImageryProvider.fromUrl("/basemap.pmtiles", { vectorTheme: "light" });
widget.imageryLayers.addImageryProvider(basemap);
```

**Raster imagery** needs no options. The header tells which kind a file is:

```js
const photos = await PMTilesImageryProvider.fromUrl("/orthophotos.pmtiles");
widget.imageryLayers.addImageryProvider(photos);
```

**Terrain** from elevations encoded as colours:

```js
widget.terrainProvider = await PMTilesTerrainProvider.fromUrl("/terrain.pmtiles", {
  encoding: "terrarium", // or "mapbox", or (r, g, b) => metres
});
```

> [!IMPORTANT]
> Set `encoding` to match your terrain archive. PMTiles files do not say which
> encoding they use, and with the wrong one every height is out of range: the
> **globe is flat** and a warning appears in the console.

There are also separate entry points: `@sraoss-india/cesium-pmtiles/imagery`,
`/terrain` and `/vector`.

Cesium does not destroy providers. Call `provider.destroy()` when you are done
with one, to stop its workers and free its cache.

### Try it

```sh
git clone https://github.com/sraoss-india/cesium-pmtiles && cd cesium-pmtiles
npm install
npm run demo                                       # http://127.0.0.1:4173
npm run demo -- --pmtiles path/to/basemap.pmtiles  # with a file of your own
```

Run locally, the demo streams a vector map of Florence and global terrain by
[Mapterhorn](https://mapterhorn.com/). Add `?offline` to use generated tiles, or
`?pmtiles=<url>&terrain=<url>&encoding=mapbox` to load other archives. `HOST` and
`PORT` change the address.

### Getting a basemap

Protomaps publishes [daily builds](https://docs.protomaps.com/basemaps/downloads) of
the whole planet. Extract the region you need with the
[`pmtiles` command-line tool](https://docs.protomaps.com/pmtiles/cli) and host the
result yourself.

See [Attribution](#attribution) for what its licence asks of you.

### Hosting

Any static storage works, such as S3, R2, nginx or GitHub Pages, if it

- answers Range requests with status 206 and does not compress the file;
- allows your site through CORS, if it is on another origin: send
  `Access-Control-Allow-Origin`, permit the request header `Range` and expose the
  response header `ETag`;
- preferably speaks **HTTP/2 or HTTP/3**. Every tile is a request of its own, and
  with HTTP/1.1 browsers make only six at a time to a server.

### Authentication and other sources

`fromUrl` can send headers or cookies along:

```js
const terrain = await PMTilesTerrainProvider.fromUrl("https://example.com/terrain.pmtiles", {
  headers: { Authorization: `Bearer ${token}` },
  credentials: "include", // cookies for another origin
});
```

For anything else, such as local files, `fromPMTiles` accepts any `PMTiles`
instance:

```js
import { FileSource, PMTiles } from "pmtiles";

const local = await PMTilesImageryProvider.fromPMTiles(new PMTiles(new FileSource(file)));
```

### Chromium and the HTTP cache

In Chromium, `fromUrl` bypasses the browser's HTTP cache. Chromium lets only one
request at a time use the cache entry of a URL, and all tiles of an archive share
one URL, so they would otherwise load one after another. The price is that tiles
are kept in memory only and downloaded again after the page reloads. Set
`bypassHttpCache: false` to use the cache nevertheless, or `true` to bypass it in
all browsers.

## Vector basemaps

The built-in style draws the Protomaps basemap schema, versions 3 and 4: land
cover and land use, water, buildings, roads with casings, tunnels and bridges,
railways, ferries, boundaries, and labels that do not overlap.

```js
const provider = await PMTilesImageryProvider.fromUrl("/basemap.pmtiles", {
  vectorTheme: "light",
  vectorThemeOverrides: { water: "#9cc7dd", fontFamily: "Inter, sans-serif" },
  language: "en",
});
```

- Tiles have a nominal size of 256 pixels but are drawn at 512×512 (`pixelRatio: 2`)
  to stay sharp on high-density screens and tilted terrain.
- **Overzoom.** Up to `maxOverzoom` levels beyond the archive's last one, the
  vector data is drawn again at the new scale. Lines and text stay sharp, whereas
  enlarged images would blur.
- [`LIGHT_THEME` and `DARK_THEME`](src/vector/theme.ts) list all properties that
  can be overridden.
- **Fonts** must be installed on the user's device. Web fonts loaded by the page
  are not available in workers; with `workerCount: 0` tiles are drawn on the page
  instead, where they are.
- Tiles are labelled independently. Labels are never cut off at tile edges, but a
  long road can have its name in several tiles.
- Boundaries are drawn as they are in the archive. Some countries have legal
  requirements on how theirs are shown.

### Switching the theme

`withVectorTheme(theme, overrides?)` returns a provider for the same archive in
another theme. It shares the workers and the vector data in memory, so tiles whose
data is still there are drawn again without any network requests:

```js
const overrides = { fontFamily: "Inter, sans-serif" };
const light = await PMTilesImageryProvider.fromUrl("/basemap.pmtiles", {
  vectorThemeOverrides: overrides,
});
const lightLayer = widget.imageryLayers.addImageryProvider(light);

// Pass the overrides again: those of the first provider are not taken over.
const dark = light.withVectorTheme("dark", overrides);
widget.imageryLayers.addImageryProvider(dark);

// Once the new layer is complete:
widget.imageryLayers.remove(lightLayer);
light.destroy();
```

Cesium cannot refresh a layer in place, hence the second one. Destroy both
providers eventually, in any order. All other options, such as `language`, stay the
same. Up to `maxVectorDataBytes` of vector data is kept; what no longer fits is
fetched again when needed.

### Hiding layers

`vectorLayers` leaves out parts of the map. Everything is visible by default:

```js
const provider = await PMTilesImageryProvider.fromUrl("/basemap.pmtiles", {
  vectorLayers: { buildings: false, roadLabels: false },
});

// Like withVectorTheme: no requests, and both providers have to be destroyed.
const plain = provider.withVectorLayers({ labels: false });
const plainDark = provider.withVectorTheme("dark", {}, { labels: false });
```

- Shapes: `earth`, `water`, `landuse`, `parks`, `buildings`, `roads` (with paths
  and ferries) and `railways`.
- Labels: `placeLabels` (with stations and other points of interest), `roadLabels`
  and `waterLabels`. `labels: false` hides all three. Hiding a shape does not hide its
  labels.

`withVectorLayers` replaces the previous `vectorLayers` altogether, whereas
`withVectorTheme` keeps them unless it gets a third argument.

### Other schemas and styles

For a different style or schema, such as OpenMapTiles, supply a `tileRenderer`.
It gets the decompressed tile and returns an upright image:

```js
const provider = await PMTilesImageryProvider.fromUrl("/parcels.pmtiles", {
  tileSize: 512,
  tileRenderer: async (bytes, { x, y, level, tileWidth, tileHeight, signal }) => {
    const canvas = new OffscreenCanvas(tileWidth, tileHeight);
    await drawVectorTile(canvas.getContext("2d"), bytes, { x, y, level, signal });
    return canvas;
  },
});
```

It runs on the calling thread. For heavy styles, forward the bytes to a worker of
your own and return the resulting `ImageBitmap`.

### Drawing your own features

To add something to the built-in style, call `renderVectorTile` in a `tileRenderer`.
Its `afterRender` callback gets the decoded tile and draws in CSS pixels, here a
marker on every railway station:

```js
import { LIGHT_THEME, renderVectorTile } from "@sraoss-india/cesium-pmtiles/vector";

const afterRender = (context, { tile, project }) => {
  const { pois } = tile.layers;
  context.fillStyle = "#d33";
  for (let i = 0; i < (pois?.length ?? 0); i++) {
    const feature = pois.feature(i);
    if (feature.properties.kind === "station") {
      for (const [{ x, y }] of project(feature)) context.fillRect(x - 3, y - 3, 6, 6);
    }
  }
};

const provider = await PMTilesImageryProvider.fromUrl("/basemap.pmtiles", {
  tileRenderer: (bytes, { level, tileWidth: tileSize }) => {
    const canvas = new OffscreenCanvas(tileSize * 2, tileSize * 2);
    const options = { theme: LIGHT_THEME, level, tileSize, pixelRatio: 2, afterRender };
    renderVectorTile(canvas.getContext("2d"), bytes, options);
    return canvas;
  },
});
```

Any layer and kind in the archive works, such as level crossings if yours has them.
The provider has no `afterRender` option because functions cannot be sent to its
workers. As with every `tileRenderer`, tiles are drawn on the calling thread, levels
beyond the archive's last one are enlarged rather than redrawn, and `withVectorTheme`
and `withVectorLayers` are not available.

## API

Both classes have the static methods `fromUrl(url, options?)` and
`fromPMTiles(pmtiles, options?)`, implement the corresponding Cesium interface,
and add `header`, `ready`, `isDestroyed()` and `destroy()`. `requestImage` and
`requestTileGeometry` accept an `AbortSignal` after Cesium's `request` argument.

### Options for both providers

| Option                  | Default             | Description                                                                                                                            |
| ----------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `credit`                | archive attribution | `Credit` or HTML string.                                                                                                               |
| `fallbackToParent`      | `true`              | Fill tiles missing from the archive from the closest ancestor.                                                                         |
| `maxCacheEntries`       | `256`               | Decoded tiles kept in memory. At 256×256 pixels each takes 256 KB, at 512×512 1 MB. The default is `64` for the built-in vector style. |
| `maxConcurrentRequests` | `32`                | Tiles Cesium may load at once before it is told to ask again later.                                                                    |
| `workerCount`           | `min(cores, 4)`     | Maximum number of workers, started on demand. `0` decodes on the calling thread.                                                       |
| `workerUrl`             |                     | URL of a self-hosted worker, see [Content Security Policy](#content-security-policy).                                                  |
| `createWorker`          |                     | Function that creates the workers.                                                                                                     |

### Additional options of `fromUrl`

| Option            | Default            | Description                                                                                |
| ----------------- | ------------------ | ------------------------------------------------------------------------------------------ |
| `headers`         |                    | Headers for all requests, such as `Authorization`.                                         |
| `credentials`     | `"same-origin"`    | `"include"` sends cookies to other origins too.                                            |
| `bypassHttpCache` | `true` in Chromium | Neither read nor fill the browser's HTTP cache, see [above](#chromium-and-the-http-cache). |

### `PMTilesImageryProvider` options

| Option                 | Default     | Description                                                                   |
| ---------------------- | ----------- | ----------------------------------------------------------------------------- |
| `tileSize`             | `256`       | Nominal tile size, which Cesium uses to choose a zoom level.                  |
| `tileRenderer`         |             | Draws tiles itself, instead of the built-in style or image decoding.          |
| `vectorTheme`          | `"light"`   | `"light"` or `"dark"`. This and the options below are for the built-in style. |
| `vectorThemeOverrides` |             | Colours and `fontFamily` that replace those of the theme.                     |
| `vectorLayers`         | all `true`  | Parts of the map to show or hide, see [above](#hiding-layers).                |
| `pixelRatio`           | `2`         | Image pixels per nominal pixel. `tileSize * pixelRatio` may be up to 4096.    |
| `language`             | local names | Language code of labels, such as `"en"`, where the archive has translations.  |
| `maxOverzoom`          | `4`         | Levels beyond the archive's last one that are drawn from its data.            |
| `maxVectorDataBytes`   | 64 MB       | Vector data kept in memory for theme and layer changes and overzoom.          |

### `PMTilesTerrainProvider` options

| Option                         | Default           | Description                                                                                      |
| ------------------------------ | ----------------- | ------------------------------------------------------------------------------------------------ |
| `encoding`                     | `"terrarium"`     | `"terrarium"`, `"mapbox"` or `(r, g, b) => metres`. A callback runs on the calling thread.       |
| `gridSize`                     | `65`              | Vertices along each side of a terrain tile, see [below](#choosing-gridsize).                     |
| `stitchEdges`                  | `false`           | Read up to eight neighbouring tiles so that shared edges match exactly.                          |
| `requestVertexNormals`         | `false`           | Add normals, so that lighting and materials shade slopes smoothly, see [below](#shading-slopes). |
| `minElevation`, `maxElevation` | `-12000`, `10000` | Elevations outside this range count as no-data.                                                  |
| `noDataHeight`                 | `0`               | Height used for no-data.                                                                         |
| `fallbackHeight`               | `noDataHeight`    | Height without data, or `(longitude, latitude) => metres`, see [below](#ellipsoidal-heights).    |
| `placeholderRoot`              | `true`            | Give the globe a level 0 tile at `fallbackHeight` if the archive has none.                       |
| `decodeImage`                  |                   | Replaces image decoding: `(bytes, signal) => Promise<{ data, width, height }>`.                  |

`PMTilesImageryProvider` also has
[`withVectorTheme(theme, overrides?, layers?)`](#switching-the-theme) and
[`withVectorLayers(layers)`](#hiding-layers).
`getLevelSkirtHeight(level)` returns the depth of the skirts Cesium adds. The
decoding functions `decodeTerrarium`, `decodeMapboxTerrainRgb` and
`decodeElevations` are exported too.

### Choosing `gridSize`

More vertices keep summits sharper but cost memory and drawing time, in
proportion to the square of `gridSize`. This is the highest vertex of the tile
containing Mount Everest (8849 m) in the Mapterhorn archive of September 2026:

| Zoom level | 17     | 33     | **65** (default) | 129    | 257    |
| ---------- | ------ | ------ | ---------------- | ------ | ------ |
| 10         | 8197 m | 8382 m | 8631 m           | 8682 m | 8713 m |
| 11         | 8383 m | 8637 m | 8688 m           | 8724 m | 8729 m |
| 12         | 8645 m | 8689 m | 8727 m           | 8732 m | 8735 m |

The remainder is lost in the elevation data, not in the grid.

### Ellipsoidal heights

In an archive of heights above the WGS 84 ellipsoid, the sea is not at 0 m but at
the height of the geoid, about -100 m south of India and +45 m in London. Without
data there, terrain would end in a cliff. `fallbackHeight` prevents that:

```js
const terrain = await PMTilesTerrainProvider.fromUrl(url, {
  fallbackHeight: (longitude, latitude) => geoidHeight(longitude, latitude),
});
```

The function is yours, for instance a lookup in a coarse EGM2008 grid. It is called
for each pixel without data and also for the globe around a regional archive that
lacks the level 0 tile, so it should be fast. A number works too, if the region is
small.

### Shading slopes

With `requestVertexNormals: true`, each vertex gets a normal computed from the full
elevation raster, for `globe.enableLighting` and for globe materials that use the
slope. Add `stitchEdges: true`, or shading may change abruptly at tile edges:

```js
widget.terrainProvider = await PMTilesTerrainProvider.fromUrl("/terrain.pmtiles", {
  requestVertexNormals: true,
  stitchEdges: true,
});
widget.scene.globe.enableLighting = true;
```

Tiles are then `QuantizedMeshTerrainData`, whose heights Cesium stores in 32,767 steps
between the lowest and the highest point of a tile. Preparing one takes about 2 ms on
the main thread instead of 0.1 ms.

## Troubleshooting

**The globe is flat.** Most likely `encoding` is wrong; look for a warning in the
console. Terrain is also flat outside the archive's bounds and where the data has
no values.

**"Could not open …".** The message includes the cause. Check that

- the server answers a Range request with status 206:
  `curl -sI -H "Range: bytes=0-9" https://example.com/map.pmtiles`;
- a server on another origin sends `Access-Control-Allow-Origin`. If you add
  request headers such as `Authorization`, it must also answer `OPTIONS` requests
  and list them in `Access-Control-Allow-Headers`;
- nothing in between compresses the file or removes the `Range` header.

**Some tiles are missing.** Cesium reports failed tiles through the provider's
`errorEvent` and carries on:

```js
provider.errorEvent.addEventListener((error) => console.warn(error.message, error.error));
```

**Cesium cannot find its own files, or the globe stays black.** Set
`CESIUM_BASE_URL`, see [Install](#install).

**The edges of a regional map are smeared over the globe.** Cesium does this with
its lowest imagery layer. Add any other layer beneath it, even a plain one.

**Tiles are slow over a distant connection.** Every tile takes at least one round
trip, often two. Serve the archive over HTTP/2 or HTTP/3, see [Hosting](#hosting),
and leave `stitchEdges` off.

**Tiles are slow, and the console mentions the main thread.** Workers are
blocked, see [Content Security Policy](#content-security-policy).

**A vector map is empty.** Its schema is probably not that of Protomaps, which the
console confirms. Use a [`tileRenderer`](#other-schemas-and-styles).

**Cesium 1.107 fails with "does not provide an export named".** That version
accepts later releases of its own packages, which do not work with it. Pin
`@cesium/engine` and `@cesium/widgets` to `3.0.0` or use a newer Cesium.

## Behaviour worth knowing

- **Edges.** A raster pixel describes an area, so the height on a tile edge
  depends on pixels from both sides. By default each tile uses only its own, and
  skirts hide the small steps between tiles. Set `stitchEdges: true` for seamless
  edges, which matter most in close views of steep terrain and for analysis. A
  tile then waits for its eight neighbours too: up to nine times as many requests
  for an isolated tile, fewer once neighbours are cached. Tiles of _different_
  zoom levels are always joined by skirts.
- **Cancellation.** Cesium does not cancel tiles that leave the view once they
  are loading. The providers limit how many load at once instead, so that Cesium
  asks for the rest only while they are still needed. Requests are really aborted
  by `destroy()`, by your own `AbortSignal`, and by Cesium's
  `Request.cancelFunction`; the download stops once nobody else wants the tile.
- **Regional archives.** Cesium draws nothing until the level 0 tile loads, so an
  archive starting at zoom 8 would leave the globe blank. The placeholder avoids
  that. For that one tile `getTileDataAvailable` returns `undefined` ("unknown")
  rather than `false`. Sampling never sees placeholder heights.
- **Return values.** A request outside the archive's zoom range or bounds
  resolves to `undefined`, as does an image beyond the provider's `maximumLevel`.
  With `fallbackToParent`, terrain beyond the maximum zoom is derived from its
  ancestor instead. A terrain tile missing inside the
  coverage, without a fallback, rejects, which makes Cesium upsample the parent.
- **No-data.** Transparent or partly transparent pixels, out-of-range values and
  non-finite results of custom decoders become `fallbackHeight`, as do black pixels
  in the `"mapbox"` encoding. If yours stand for a real elevation of -10000 m, use
  `encoding: decodeMapboxTerrainRgb`.
- **Vertical datum.** Cesium expects heights above the ellipsoid, while most
  elevation tiles contain heights above mean sea level. They are not converted. For
  tiles that do contain ellipsoidal heights, see [above](#ellipsoidal-heights).
- **Lossless tiles only.** JPEG terrain archives are rejected. Lossy WebP cannot
  be told apart up front and produces noise.
- **Low-zoom sampling.** `sampleTerrain` interpolates heightmaps linearly in
  latitude, which is imprecise for the large Web Mercator tiles of low zooms.
- **PNG is the safest format for terrain.** Browsers that protect against
  fingerprinting, such as Safari in private windows, alter the pixels that a page
  reads from a canvas, by enough to move terrain by hundreds of metres. PNG tiles
  (up to 8 bits per channel, not interlaced) are decoded without a canvas, so their
  heights are bit-exact in any case. WebP and other formats need one. A best-effort
  check catches the usual noise and fails with an error instead of drawing spikes,
  but it cannot rule out every alteration. For guaranteed elevations in all
  browsers, use PNG or provide `decodeImage`.

### Content Security Policy

Workers are created from a `blob:` URL. If your policy forbids that, decoding
falls back to the calling thread, with a warning. To keep using workers, serve
`@sraoss-india/cesium-pmtiles/decode-worker.js` from your own origin and pass its
address as `workerUrl`.

## How it works

```text
Cesium ── requestTileGeometry / requestImage
   │
RequestGate     limits concurrency, maps Cesium requests to AbortSignals
   │
TileStore       zoom and bounds checks, parent fallback
   │
SharedLoader    LRU cache, one fetch per tile shared by all callers
   │
PMTiles         directory lookup, HTTP Range requests
   │
WorkerPool      raster:  createImageBitmap            → ImageBitmap  ┐
   │            vector:  MVT → OffscreenCanvas        → ImageBitmap  ├ transferred
   │            terrain: PNG or canvas → elevations   → Float32Array ┘
   │
height grid     terrain only: 1 tile, or 3×3 → 65×65 vertices → HeightmapTerrainData,
                or QuantizedMeshTerrainData with normals
```

Without workers the same code runs on the calling thread. Without
`OffscreenCanvas`, vector tiles are drawn on a canvas element, and terrain has to
be PNG. All paths give bit-identical heights for the images they support.

### Node.js

Terrain can be sampled in Node.js 20 or later without extra setup if the tiles
are PNG; pass `decodeImage` for WebP:

```js
import { Cartographic, sampleTerrainMostDetailed } from "cesium";
import { PMTilesTerrainProvider } from "@sraoss-india/cesium-pmtiles/terrain";

const terrain = await PMTilesTerrainProvider.fromUrl("https://example.com/terrain.pmtiles");
const [point] = await sampleTerrainMostDetailed(terrain, [
  Cartographic.fromDegrees(86.925, 27.988),
]);
console.log(point.height); // undefined outside the archive
```

Imagery needs `createImageBitmap`, which Node.js lacks.

### Performance

`npm run bench` measures decoding on your machine. On one desktop, turning a
256×256 PNG into heights takes about 1 ms with the built-in decoder, and sampling
the 65×65 grid, the only per-tile step left on the main thread, about 0.1 ms.
Drawing a 512×512 vector tile takes 2 to 65 ms in a worker, depending on how
much there is to draw: dense city centres are the slowest.

## Alternatives

|                                                                                                                         | Reads                                                                                 | Vector maps                                                                                                                         | Choose it for                                                       |
| ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| This package                                                                                                            | PMTiles: vector, raster, Terrain-RGB                                                  | Ready-made Protomaps style with labels, drawn in workers as imagery                                                                 | A finished basemap from one file                                    |
| CesiumJS [`MVTDataProvider`](https://cesium.com/learn/cesiumjs/ref-doc/MVTDataProvider.html), experimental, since 1.142 | `{z}/{x}/{y}` URLs, not PMTiles                                                       | Converted to 3D Tiles; you style features with `Cesium3DTileStyle`                                                                  | Picking and styling individual features, without another dependency |
| [`@artish-io/cesium-vector-tiles`](https://www.npmjs.com/package/@artish-io/cesium-vector-tiles)                        | Sources of MapLibre styles                                                            | MapLibre styles with supported layer types, drawn in workers, with labels placed on screen.                                         | Existing MapLibre styles, and labels that always face the viewer    |
| [`cesium-pmtiles`](https://www.npmjs.com/package/cesium-pmtiles)                                                        | PMTiles, also sharded, with quantized-mesh, Terrain-RGB and 3D Tiles; COG, FlatGeobuf | Simple overlay drawn on the main thread: one style per layer, all layers in the same colour unless you define them; feature picking | Many formats, 3D buildings, quantized-mesh terrain, GeoTIFF         |

Despite the similar name, `cesium-pmtiles` is an unrelated project. Labels in this
package are part of the imagery: they lie on the terrain and tilt with it. It does
not support picking features.

In an app, both providers with their worker and dependencies, but without Cesium,
add about 40 kB (minified and gzipped with esbuild). The npm package is about 85 kB packed.

Compared in December 2026 from the documentation and code of CesiumJS 1.148.1,
`@artish-io/cesium-vector-tiles` 0.1.1 and `cesium-pmtiles` 0.6.3; corrections are
welcome.

## Compatibility

- **CesiumJS** 1.107 or later. Tests run with that version and a current one.
- **Browsers** that current CesiumJS supports. Workers need `OffscreenCanvas`
  (Chrome 69, Firefox 105, Safari 16.4); elsewhere tiles are drawn on the page.
  PNG terrain needs `DecompressionStream` (Chrome 80, Firefox 113, Safari 16.4).
- **Node.js** 20 or later, for terrain only.
- **PMTiles** version 3, with tiles as MVT, PNG, WebP, JPEG or AVIF. MLT needs a
  `tileRenderer`.

Before version 1.0, minor versions may contain breaking changes. The
[changelog](CHANGELOG.md) lists them.

## Attribution

Cesium shows the attribution in an archive's metadata behind its "Data
attribution" link. Many licences ask for more. That of
[OpenStreetMap](https://www.openstreetmap.org/copyright), and thus of all
Protomaps basemaps, expects it to be readable on the map itself:

```js
import { Credit } from "cesium";

const link = '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>';
const basemap = await PMTilesImageryProvider.fromUrl("/basemap.pmtiles", {
  credit: new Credit(link, true), // true: on screen
});
```

Protomaps basemaps show land cover from
[ESA WorldCover](https://esa-worldcover.org/), licensed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), at low zoom levels. Name it
too: © ESA WorldCover project 2020 / Contains modified Copernicus Sentinel data (2020)
processed by ESA WorldCover consortium.

The live demo and the pictures above are drawn with
[CesiumJS](https://cesium.com/platform/cesiumjs/) and show

- data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
  prepared by [Protomaps](https://protomaps.com), with land cover from ESA WorldCover
  as above;
- the Copernicus GLO-30 surface model: © DLR e.V. 2010-2014 and © Airbus Defence and
  Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all
  rights reserved.

## Development

Issues and pull requests are welcome. Node.js 22.18 or later is needed for all of
these:

```sh
npm install
npm test               # unit tests; npm run test:coverage adds a report
npm run lint           # npm run format fixes most findings
npm run typecheck
npm run test:browser   # in Chromium: npx playwright-core install chromium
npm run test:package   # installs the packed tarball into a fresh project
```

The live demo is on the `gh-pages` branch, because of the size of its data. With that
branch checked out in `../pages`, `npm run build:pages -- ../pages` updates it and
`npm run test:pages -- ../pages` tests it. The scripts that made its map and terrain
are in `scripts/demo-data`. Pushing a tag such as `v0.1.0` publishes
that version to npm.

## License

[MIT](LICENSE). Copyright 2026 SRA OSS India Private Limited. The embedded worker
contains `@mapbox/vector-tile`, `pbf` (both BSD-3-Clause) and `@mapbox/point-geometry`
(ISC). Their licences are in `dist/THIRD_PARTY_LICENSES.txt` of the npm package.
