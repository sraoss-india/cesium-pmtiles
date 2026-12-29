# Changelog

This project follows [Semantic Versioning](https://semver.org/). Before 1.0,
minor versions may contain breaking changes.

## 0.1.3 (2026-12-29)

- Fixed a CesiumJS 3D render-loop crash (`DeveloperError`) on full-world PMTiles
  archives (e.g. `[-180, -90, 180, 90]`, `±85.0511287798066°`, or unspecified
  `[0, 0, 0, 0]` header bounds) caused by `PMTilesImageryProvider.rectangle`
  rounding past `WebMercatorTilingScheme.rectangle` at the poles.
- Derived `ArchiveCoverage` bounds and tile ranges directly from Cesium's
  `WebMercatorTilingScheme` (`tilingScheme.rectangle` and `positionToTileXY`),
  removing parallel Mercator projection math (including in `fillVoids`) and
  sharing the scheme instance with `PMTilesImageryProvider` and
  `PMTilesTerrainProvider`.
- Tightened `ArchiveCoverage`'s inward boundary tolerance to half a PMTiles E7
  quantization step (`0.5e-7°`) plus `CesiumMath.EPSILON14`, so edge tiles
  genuinely overlapped by rounded headers are preserved without bleeding across
  exact tile boundaries.
- Rejected PMTiles headers whose projected Web Mercator coverage is empty
  (polar-only latitudes or zero-width longitudes such as `[180, -90, -180, 90]`)
  in `ArchiveCoverage`, so neither `PMTilesImageryProvider` nor
  `PMTilesTerrainProvider` advertises tiles outside valid coverage.
- Preserved valid antimeridian-crossing bounds (`west > east`) and skipped
  zero-width half-spans such as `[180, -10, -170, 10]` or `[170, -10, -180, 10]`.

## 0.1.2 (2026-12-26)

- `vectorLayers` option of `PMTilesImageryProvider` and `renderVectorTile`: hides
  parts of the built-in style, such as buildings or road labels.
- `withVectorLayers` and a third parameter of `withVectorTheme` change them without
  fetching vector data again.
- `afterRender` option of `renderVectorTile` to draw your own features on top.
- `fallbackHeight` option of `PMTilesTerrainProvider`: the height, or a function of
  longitude and latitude, for no-data pixels and the area around archives that lack
  the root tile. Archives of ellipsoidal heights need not end in a cliff there.
- Without that option, this area is at `noDataHeight` instead of always at 0 m.
- Black pixels are no-data in the `"mapbox"` encoding, instead of -10000 m.
- Tiles with much land use draw several times faster in Chromium.

## 0.1.1

No changes to the API.

- Releases are published by npm trusted publishing (OIDC), without a token.
- The capacity of the internal `LruCache` is private.
- The screenshots of the light theme show its darker water labels.

## 0.1.0

First release.

- `PMTilesImageryProvider` for raster archives (PNG, WebP, JPEG, AVIF) and
  Protomaps vector basemaps.
- Built-in renderer for the Protomaps basemap schema, versions 3 and 4. It draws
  vector tiles in Web Workers, has a light and a dark theme that can be
  customised, and redraws tiles sharply beyond the archive's maximum zoom.
- `withVectorTheme` switches between themes without fetching vector data again.
- `tileRenderer` option for other vector schemas and styles.
- `PMTilesTerrainProvider` for Terrarium, Mapbox Terrain-RGB and custom-encoded
  elevation archives. `stitchEdges: true` makes tile edges match exactly, at the
  cost of up to nine times as many requests.
- `requestVertexNormals: true` adds normals to the terrain for smooth shading.
- Tiles load in parallel in Chromium, which otherwise serialises requests for the
  same URL.
- `headers`, `credentials` and `bypassHttpCache` options of `fromUrl`.
- Request cancellation, deduplication and caching, parent fallback, and
  automatic fallback to the calling thread where workers are unavailable.
- Diagnostics for unreachable archives, a wrong `encoding`, unsupported vector
  schemas and blocked workers.
- Demo, [online](https://sraoss-india.github.io/cesium-pmtiles/) and with an
  offline mode: `npm run demo`.
