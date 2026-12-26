# Data of the demo

From the plains at Siliguri to Darjeeling, Kanchenjunga and Mount Everest. The map
covers 86.5–88.45° E, 26.7–28.02° N, the terrain 86.5–88.5° E, 26.7–28.1° N.

## himalayas-vector.pmtiles

Made by [`build_vector.py`](https://github.com/sraoss-india/cesium-pmtiles/blob/main/scripts/demo-data/build_vector.py) from the [Protomaps](https://protomaps.com) basemap,
build 20260620.

It contains **no international boundaries**, because several in the wider region are
disputed. The `boundaries` layer is removed from all tiles, and everything outside
the area above is cut off, also in tiles of low zoom levels that reach beyond it.
The area ends short of Naku La (28.0408° N, 88.4802° E) in the north and in the east.
The demo's test (`npm run test:pages`) checks every vertex of every tile.

Zoom levels 7 to 12 cover the whole area, 13 and 14 only what [`detail.geojson`](https://github.com/sraoss-india/cesium-pmtiles/blob/main/scripts/demo-data/detail.geojson)
lists, to keep the file small. Elsewhere the library draws the data of level 12 at
the larger scale.

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The
database is available under the
[Open Database License](https://opendatacommons.org/licenses/odbl/).

Land cover: © [ESA WorldCover](https://esa-worldcover.org/) project 2020 / Contains
modified Copernicus Sentinel data (2020) processed by ESA WorldCover consortium,
licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Protomaps
uses the simplified version of the Daylight Map Distribution; here it is cut to the
area above.

## himalayas-terrain.pmtiles

Zoom levels 0 to 12 made by [`build_terrain.py`](https://github.com/sraoss-india/cesium-pmtiles/blob/main/scripts/demo-data/build_terrain.py) from the
[Copernicus GLO-30](https://registry.opendata.aws/copernicus-dem/) surface model.
Tiles are PNG in Terrarium encoding, with metres above the EGM2008 geoid.
Heights are interpolated bilinearly and rounded to 0.25 m. A 30 m
grid does not resolve summits: Everest is about 8735 m high in it, not 8849 m.

Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and
Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all
rights reserved. The organisations in charge of the Copernicus programme by law or
by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.

Neither archive is authoritative, in particular not for boundaries, and neither is
suitable for navigation.

The page itself is drawn with [CesiumJS](https://cesium.com/platform/cesiumjs/)
(Apache-2.0), which it loads from a CDN.
