/**
 * Assembles the public demo, a directory of static files for any web server
 * that supports HTTP Range requests, such as GitHub Pages.
 *
 *   npm run build:pages -- <output directory>
 *
 * The output directory must contain data/himalayas-vector.pmtiles and
 * data/himalayas-terrain.pmtiles, which are kept out of this repository.
 */
import { createHash } from "node:crypto";
import { access, copyFile, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { renderPage } from "../examples/page.mjs";
import { bundleWorker } from "./inline-worker.mjs";
import { bundledPackages, thirdPartyLicenses } from "./licenses.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
if (!process.argv[2]) {
  throw new Error("Usage: npm run build:pages -- <output directory>");
}
const output = resolve(process.argv[2]);
const data = { map: "data/himalayas-vector.pmtiles", terrain: "data/himalayas-terrain.pmtiles" };
for (const path of Object.values(data)) {
  await access(join(output, path));
}

const cesium = join(root, "node_modules/cesium");
const { version } = JSON.parse(await readFile(join(cesium, "package.json"), "utf8"));
const cdn = `https://cdn.jsdelivr.net/npm/cesium@${version}/Build/Cesium/`;
/** The CDN serves the files of the npm package unchanged, so local ones tell the hash. */
async function integrity(path) {
  const content = await readFile(join(cesium, "Build/Cesium", path));
  return `sha384-${createHash("sha384").update(content).digest("base64")}`;
}

// The worker is already inside the library, as text.
const packages = bundledPackages((await bundleWorker()).metafile);
async function bundle(entry, name, external) {
  const { metafile } = await build({
    absWorkingDir: root,
    entryPoints: [entry],
    outfile: join(output, name),
    bundle: true,
    external,
    metafile: true,
    format: "esm",
    target: "es2022",
    banner: { js: "// @sraoss-india/cesium-pmtiles, MIT licence. See THIRD_PARTY_LICENSES.txt." },
  });
  for (const name of bundledPackages(metafile)) {
    packages.add(name);
  }
}
await bundle("dist/index.js", "cesium-pmtiles.esm.js", ["cesium"]);
await bundle("examples/demo.js", "demo.js", ["cesium", "@sraoss-india/cesium-pmtiles"]);
await copyFile(join(root, "dist/decode-worker.js"), join(output, "decode-worker.js"));
await copyFile(join(root, "LICENSE"), join(output, "LICENSE"));
await copyFile(join(root, "docs/assets/social.jpg"), join(output, "social.jpg"));
await writeFile(join(output, "THIRD_PARTY_LICENSES.txt"), await thirdPartyLicenses(packages));
// Without this file GitHub Pages runs the site through Jekyll.
await writeFile(join(output, ".nojekyll"), "");

const css = "Widgets/CesiumWidget/CesiumWidget.css";
const settings = {
  worker: "decode-worker.js",
  ...data,
  terrainCredit:
    '<a href="https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM" target="_blank">Copernicus GLO-30</a>',
};
const importMap = {
  imports: { "@sraoss-india/cesium-pmtiles": "./cesium-pmtiles.esm.js", cesium: `${cdn}index.js` },
  integrity: { [`${cdn}index.js`]: await integrity("index.js") },
};
const site = "https://sraoss-india.github.io/cesium-pmtiles/";
const social = {
  "og:type": "website",
  "og:url": site,
  "og:title": "Protomaps basemaps and terrain in CesiumJS, from PMTiles files",
  "og:description":
    "The Himalayas in 3D from two static files. No tile server, no API key. Light and dark themes that switch without refetching.",
  "og:image": `${site}social.jpg`,
  "og:image:width": "1200",
  "og:image:height": "630",
  "og:image:alt": "Darjeeling and its mountain railway on a 3D map in the light theme",
};
const head = `${Object.entries(social)
  .map(([property, content]) => `<meta property="${property}" content="${content}" />`)
  .join("\n    ")}
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="stylesheet" href="${cdn}${css}" integrity="${await integrity(css)}" crossorigin="anonymous" />
    <script>
      window.CESIUM_BASE_URL = ${JSON.stringify(cdn)};
      window.DEMO = ${JSON.stringify(settings, null, 2).replaceAll("\n", "\n      ")};
    </script>
    <script type="importmap">
      ${JSON.stringify(importMap, null, 2).replaceAll("\n", "\n      ")}
    </script>
    <script type="module" src="demo.js"></script>`;
const notice = `<p><small>Terrain: © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018
          provided under COPERNICUS by the European Union and ESA; all rights reserved.
          Land cover: © ESA WorldCover project 2020 / Contains modified Copernicus Sentinel data (2020)
          processed by ESA WorldCover consortium, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.
          <a href="https://github.com/sraoss-india/cesium-pmtiles/tree/gh-pages/data">About the data</a></small></p>`;

await writeFile(join(output, "index.html"), await renderPage({ head, notice }));
console.log(`Built ${output} with Cesium ${version}`);
