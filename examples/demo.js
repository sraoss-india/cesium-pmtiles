import {
  DARK_THEME,
  LIGHT_THEME,
  PMTilesImageryProvider,
  PMTilesTerrainProvider,
} from "@sraoss-india/cesium-pmtiles";
import * as Cesium from "cesium";
import { countTiles, showStats, stats, timedWorkers } from "./stats.js";
import { syntheticBasemap, syntheticTerrain, TILE_TYPES, townLocation } from "./synthetic.js";

/**
 * Query parameters:
 *   pmtiles   URL of a map archive: Protomaps vector tiles, or raster images
 *   terrain   URL of an elevation archive
 *   encoding  its encoding, "terrarium" (default) or "mapbox"
 *   offline   use generated tiles instead of the network
 */
const parameters = new URLSearchParams(location.search);
/** Addresses that depend on where the page is hosted; see page.mjs. */
const defaults = window.DEMO;

const element = (id) => document.getElementById(id);
const say = (text) => {
  element("status").textContent = text;
};

/** The absolute form of an address that may be relative, or `undefined` if it is unusable. */
function webAddress(text) {
  try {
    const { protocol, href } = new URL(text, location.href);
    return protocol === "http:" || protocol === "https:" ? href : undefined;
  } catch {
    return undefined;
  }
}

const form = document.forms[0];
const ADDRESS_FIELDS = { pmtiles: "map", terrain: "terrain" };

/** Marks the address fields that cannot be used and returns their names. */
function checkAddresses() {
  const invalid = Object.keys(ADDRESS_FIELDS).filter((name) => {
    const field = form.elements[name];
    const usable = webAddress(field.value) !== undefined;
    field.setAttribute("aria-invalid", String(!usable));
    return !usable;
  });
  const names = invalid.map((name) => ADDRESS_FIELDS[name]).join(" and ");
  element("problem").textContent = invalid.length
    ? `The address of the ${names} is not valid. Use a relative, http: or https: address.`
    : "";
  return invalid;
}

// Fields that were left empty are submitted too, and stand for the default.
for (const name of [...Object.keys(ADDRESS_FIELDS), "encoding"]) {
  if (parameters.get(name)) {
    form.elements[name].value = parameters.get(name);
  }
}
// Defaults take the place of addresses that cannot be used, so that the page still works.
const rejected = checkAddresses();
const addressOf = (name, fallback) =>
  webAddress((!rejected.includes(name) && parameters.get(name)) || fallback);
const mapUrl = addressOf("pmtiles", defaults.map);
const terrainUrl = addressOf("terrain", defaults.terrain);
// A select has no value if it lacks the option.
form.elements.encoding.value ||= "terrarium";

form.addEventListener("submit", (event) => {
  const [first] = checkAddresses();
  if (first) {
    event.preventDefault();
    form.elements[first].focus();
  }
});

showStats({ map: mapUrl, terrain: terrainUrl });

// Nothing here uses Cesium ion, whose logo would otherwise be shown.
Cesium.CreditDisplay.cesiumCredit = new Cesium.Credit(
  '<a href="https://cesium.com/platform/cesiumjs/" target="_blank">CesiumJS</a>',
  true,
);
const widget = new Cesium.CesiumWidget("globe", {
  baseLayer: false,
  skyBox: false,
});
const { scene, camera } = widget;
scene.globe.depthTestAgainstTerrain = true;

/** Credits for the default archives. Those of others come from their metadata. */
const onScreen = (html) => html && new Cesium.Credit(html, true);
const MAP_CREDIT =
  '<a href="https://www.openstreetmap.org/copyright" target="_blank">© OpenStreetMap contributors</a>, ' +
  '<a href="https://protomaps.com" target="_blank">Protomaps</a>, ' +
  '<a href="https://esa-worldcover.org/" target="_blank">© ESA WorldCover</a>';

// Cesium stretches the edges of its lowest layer over the whole globe. With an
// invisible layer beneath, a regional map simply ends where its data ends.
const { TRANSPARENT } = Cesium.Color;
scene.imageryLayers.addImageryProvider(
  new Cesium.GridImageryProvider({
    cells: 1,
    color: TRANSPARENT,
    glowColor: TRANSPARENT,
    backgroundColor: TRANSPARENT,
  }),
);

/**
 * Shades slopes as if lit from the north-west, whatever the time of day. `light`
 * is zero on level ground and positive on slopes that face the light. Needs
 * terrain with normals; without, Cesium ignores the material.
 */
const relief = new Cesium.Material({
  fabric: {
    uniforms: { highlight: 0, shadow: 0 },
    source: `
      czm_material czm_getMaterial(czm_materialInput materialInput) {
        czm_material material = czm_getDefaultMaterial(materialInput);
        vec3 position = -materialInput.positionToEyeEC;
        vec3 up = normalize(czm_normal3D * normalize((czm_inverseView3D * vec4(position, 1.0)).xyz));
        vec3 west = normalize(cross(up, czm_normal3D * vec3(0.0, 0.0, 1.0)));
        vec3 north = cross(west, up);
        float light = dot(materialInput.normalEC, normalize(up + 0.7 * (north + west))) - 0.71;
        material.diffuse = vec3(step(0.0, light));
        material.alpha = clamp(light > 0.0 ? highlight * light : -shadow * light, 0.0, 0.4);
        return material;
      }`,
  },
});

/** Archives replaced by generated ones, on request or because they could not be opened. */
const generated = { map: parameters.has("offline"), terrain: parameters.has("offline") };
let basemap;
let terrain;

async function openBasemap() {
  const options = {
    vectorTheme: element("theme").value,
    language: "en",
    credit: mapUrl === new URL(defaults.map, location.href).href ? onScreen(MAP_CREDIT) : undefined,
    createWorker: timedWorkers(defaults.worker, stats.map),
  };
  return generated.map
    ? PMTilesImageryProvider.fromPMTiles(syntheticBasemap(), {
        ...options,
        credit: "Generated map",
      })
    : PMTilesImageryProvider.fromUrl(mapUrl, options);
}

async function openTerrain() {
  const options = {
    encoding: form.elements.encoding.value,
    gridSize: Number(element("gridSize").value),
    stitchEdges: element("stitchEdges").checked,
    requestVertexNormals: element("relief").checked,
    credit:
      terrainUrl === new URL(defaults.terrain, location.href).href
        ? onScreen(defaults.terrainCredit)
        : undefined,
    createWorker: timedWorkers(defaults.worker, stats.terrain),
  };
  const provider = generated.terrain
    ? await PMTilesTerrainProvider.fromPMTiles(syntheticTerrain(), {
        ...options,
        credit: "Generated terrain",
      })
    : await PMTilesTerrainProvider.fromUrl(terrainUrl, options);
  return countTiles(provider, "requestTileGeometry", stats.terrain);
}

function reportErrors(provider) {
  // Without a listener, Cesium only logs failed tiles to the console.
  provider.errorEvent.addEventListener((error) => {
    // A provider that was just replaced rejects whatever it was still loading.
    if (provider === basemap || provider === terrain) {
      say(`Tile error: ${error.message}`);
    }
  });
  return provider;
}

/** Resolves once the globe has everything for the current view, or after ten seconds. */
async function viewLoaded() {
  const deadline = performance.now() + 10_000;
  let frames = 0;
  while (performance.now() < deadline && (frames < 3 || !scene.globe.tilesLoaded)) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
    frames++;
  }
}

let basemapLayer;

/** Draws a provider over the previous one, which stays until its successor is complete. */
async function useBasemap(provider) {
  // Where a regional map ends, the ground continues in the colour of its land.
  const dark = element("theme").value === "dark";
  const { earth } = dark ? DARK_THEME : LIGHT_THEME;
  scene.globe.baseColor = Cesium.Color.fromCssColorString(earth);
  // Shadows hardly show on dark ground.
  Object.assign(
    relief.uniforms,
    dark ? { highlight: 0.6, shadow: 0.9 } : { highlight: 0.7, shadow: 0.65 },
  );
  const previous = basemap;
  const previousLayer = basemapLayer;
  basemap = reportErrors(countTiles(provider, "requestImage", stats.map));
  basemapLayer = scene.imageryLayers.addImageryProvider(basemap);
  if (previous) {
    await viewLoaded();
    scene.imageryLayers.remove(previousLayer);
    previous.destroy();
  }
}

async function showBasemap() {
  await useBasemap(await openBasemap());
}

/** Draws the vector data that is already in memory in other colours, without the network. */
async function changeTheme() {
  await useBasemap(basemap.withVectorTheme(element("theme").value));
}

async function showTerrain() {
  const previous = terrain;
  terrain = element("terrain").checked ? reportErrors(await openTerrain()) : undefined;
  widget.terrainProvider = terrain ?? new Cesium.EllipsoidTerrainProvider();
  previous?.destroy();
}

/** Moves the camera to `range` metres from a point, looking at it. */
function flyTo({ longitude, latitude, height = 0, heading = 0, pitch = -35, range }, duration = 2) {
  camera.flyToBoundingSphere(
    new Cesium.BoundingSphere(Cesium.Cartesian3.fromDegrees(longitude, latitude, height)),
    {
      offset: new Cesium.HeadingPitchRange(
        Cesium.Math.toRadians(heading),
        Cesium.Math.toRadians(pitch),
        range,
      ),
      duration,
    },
  );
}

/** Shown if the map covers them. The page opens with the first. */
const PLACES = {
  // The town and its mountain railway.
  Darjeeling: {
    longitude: 88.258,
    latitude: 27.029,
    height: 2100,
    heading: 8,
    pitch: -45,
    range: 5200,
  },
  Everest: {
    longitude: 86.925,
    latitude: 27.988,
    height: 7800,
    heading: 60,
    pitch: -14,
    range: 17_000,
  },
  Kanchenjunga: {
    longitude: 88.147,
    latitude: 27.703,
    height: 7300,
    heading: 35,
    pitch: -14,
    range: 19_000,
  },
  Matterhorn: {
    longitude: 7.6586,
    latitude: 45.9766,
    height: 3800,
    heading: 200,
    pitch: -14,
    range: 9000,
  },
  "Grand Canyon": { longitude: -112.1, latitude: 36.09, height: 1500, pitch: -25, range: 14_000 },
  "New Delhi": { longitude: 77.2167, latitude: 28.63, height: 200, range: 12_000 },
  Florence: { longitude: 11.2558, latitude: 43.7731, height: 50, range: 9000 },
};

function presets() {
  if (generated.map) {
    const [longitude, latitude] = townLocation(1040, 700);
    return {
      Town: { longitude, latitude, range: 11_000 },
      Streets: { longitude, latitude, range: 2000, pitch: -60 },
      Region: { longitude, latitude, range: 70_000 },
    };
  }
  const { minLon, maxLon, minLat, maxLat } = basemap.header;
  const views = Object.fromEntries(
    Object.entries(PLACES).filter(
      ([, { longitude, latitude }]) =>
        longitude > minLon && longitude < maxLon && latitude > minLat && latitude < maxLat,
    ),
  );
  if (Object.keys(views).length === 0) {
    views.Map = {
      longitude: (minLon + maxLon) / 2,
      latitude: (minLat + maxLat) / 2,
      range: Math.max(3000, (maxLat - minLat) * 111_000 * 1.6),
    };
  }
  const [first] = Object.values(views);
  views["Straight down"] = { ...first, heading: 0, pitch: -90, range: 1.4 * first.range };
  return views;
}

function handle(id, event, action) {
  element(id).addEventListener(event, () => {
    Promise.resolve(action()).catch((error) => say(error.message));
  });
}

handle("theme", "change", changeTheme);
for (const id of ["terrain", "relief", "stitchEdges", "gridSize"]) {
  handle(id, "change", showTerrain);
}
handle("relief", "change", showRelief);
handle("exaggeration", "input", () => {
  const value = Number(element("exaggeration").value);
  if ("verticalExaggeration" in scene) {
    scene.verticalExaggeration = value;
  } else {
    scene.globe.terrainExaggeration = value;
  }
});

function showRelief() {
  scene.globe.material = element("relief").checked ? relief : undefined;
}
showRelief();

/** Shows an archive or, if it cannot be opened, a generated one in its place. */
async function showOrGenerate(name, show) {
  try {
    await show();
    return generated[name] ? `Showing a generated ${name}.` : "";
  } catch (error) {
    if (generated[name]) {
      throw error;
    }
    console.warn(error);
    generated[name] = true;
    await show();
    return `Showing a generated ${name} instead. ${error.message}`;
  }
}

async function start() {
  const messages = await Promise.all([
    showOrGenerate("map", showBasemap),
    showOrGenerate("terrain", showTerrain),
  ]);
  say(messages.filter(Boolean).join(" "));
  // Raster maps have no themes.
  element("theme").disabled = basemap.header.tileType !== TILE_TYPES.mvt;
  const places = Object.entries(presets());
  for (const [name, view] of places) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    button.addEventListener("click", () => flyTo(view));
    element("presets").append(button);
  }
  flyTo(places[0][1], 0);
}

start().then(
  () => {
    window.demo = { widget, stats, generated, flyTo };
  },
  (error) => say(error.message),
);
