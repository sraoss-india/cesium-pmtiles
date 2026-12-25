import { readFile } from "node:fs/promises";

/**
 * Fills in index.html. `head` tells where Cesium, this library and the demo's
 * data are; `notice` is legal text at the end of the panel.
 */
export async function renderPage({ head, notice }) {
  const template = await readFile(new URL("index.html", import.meta.url), "utf8");
  return template
    .replace("<!-- {{head}} -->", () => head)
    .replace("<!-- {{notice}} -->", () => notice);
}

/** The files of this repository, as served by serve.mjs. */
export const LOCAL_HEAD = `<link rel="stylesheet" href="/node_modules/cesium/Build/CesiumUnminified/Widgets/CesiumWidget/CesiumWidget.css" />
<script>
  window.CESIUM_BASE_URL = "/node_modules/cesium/Build/CesiumUnminified/";
  window.DEMO = {
    worker: "/dist/decode-worker.js",
    // A small extract of Florence, and a global elevation archive.
    map: "https://pmtiles.io/protomaps(vector)ODbL_firenze.pmtiles",
    terrain: "https://download.mapterhorn.com/planet.pmtiles",
    terrainCredit: '<a href="https://mapterhorn.com/attribution/">Mapterhorn</a>',
  };
</script>
<script type="importmap">
  {
    "imports": {
      "@sraoss-india/cesium-pmtiles": "/dist/index.js",
      "cesium": "/node_modules/cesium/Build/CesiumUnminified/index.js",
      "pmtiles": "/node_modules/pmtiles/dist/esm/index.js",
      "fflate": "/node_modules/fflate/esm/browser.js",
      "pbf": "/node_modules/pbf/index.js",
      "@mapbox/vector-tile": "/node_modules/@mapbox/vector-tile/index.js",
      "@mapbox/point-geometry": "/node_modules/@mapbox/point-geometry/index.js"
    }
  }
</script>
<script type="module" src="/examples/demo.js"></script>`;
