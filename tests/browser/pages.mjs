/**
 * Checks the static public demo as GitHub Pages would serve it: below a path,
 * with Range requests and nothing else. Loads Cesium from the CDN.
 *
 *   npm run test:pages -- <directory made by build:pages> [directory for screenshots]
 */
import assert from "node:assert/strict";
import { open, readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";
import { addCanvasNoise } from "../fixtures/canvas-noise.ts";
import { checkArea } from "./check-area.mjs";

const [directory, screenshots] = process.argv.slice(2);
if (!directory) {
  throw new Error("Usage: npm run test:pages -- <directory> [directory for screenshots]");
}
const root = resolve(directory);
const BOUNDS = [86.5, 26.7, 88.45, 28.02];
/** Places close to disputed boundaries, which the map must not reach. */
const EXCLUDED = { "Naku La": [88.4802, 28.0408] };
const PREFIX = "/cesium-pmtiles/";
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8" };

const server = createServer(async (request, response) => {
  const { pathname } = new URL(request.url, "http://localhost");
  const name = pathname.startsWith(PREFIX) && decodeURIComponent(pathname.slice(PREFIX.length));
  const path = join(root, normalize(`/${name || "index.html"}`));
  const file = name !== false && (await stat(path).catch(() => undefined));
  if (!file?.isFile()) {
    response.writeHead(404).end();
    return;
  }
  const headers = { "Content-Type": types[extname(path)] ?? "application/octet-stream" };
  const range = /^bytes=(\d+)-(\d+)$/.exec(request.headers.range ?? "");
  if (!range) {
    response.writeHead(200, headers).end(await readFile(path));
    return;
  }
  const [start, end] = [Number(range[1]), Math.min(Number(range[2]), file.size - 1)];
  const handle = await open(path);
  const { buffer } = await handle.read(Buffer.alloc(end - start + 1), 0, end - start + 1, start);
  await handle.close();
  response.writeHead(206, { ...headers, "Content-Range": `bytes ${start}-${end}/${file.size}` });
  response.end(buffer);
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const address = `http://127.0.0.1:${server.address().port}${PREFIX}`;

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});

/** Opens the page and records whatever goes wrong or goes out. */
async function visit(viewport, query = "", prepare = undefined) {
  const page = await browser.newPage({ viewport });
  await prepare?.(page);
  const log = { problems: [], hosts: new Set(), ranges: 0 };
  page.on("pageerror", (error) => log.problems.push(error.message));
  page.on("console", (message) => {
    if (["error", "warning"].includes(message.type())) log.problems.push(message.text());
  });
  page.on("requestfailed", (request) => log.problems.push(`failed: ${request.url()}`));
  page.on("response", (response) => {
    if (response.status() >= 400) log.problems.push(`${response.status()} ${response.url()}`);
  });
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith("http")) log.hosts.add(url.host);
    if (url.pathname.endsWith(".pmtiles")) log.ranges++;
  });
  await page.goto(address + query);
  return { page, log };
}

/** Waits until every tile is there and no theme change is under way. */
async function settle(page) {
  for (let quiet = 0, tries = 0; quiet < 6; tries++) {
    assert.ok(tries < 600, "the globe finishes loading");
    await page.waitForTimeout(150);
    const idle = await page.evaluate(() => {
      const { stats, widget } = window.demo ?? {};
      return (
        stats?.map.tiles > 0 &&
        widget.scene.globe.tilesLoaded &&
        widget.scene.imageryLayers.length === 2 &&
        !widget.camera._currentFlight
      );
    });
    quiet = idle ? quiet + 1 : 0;
  }
}

/** Mean brightness, 0 to 255, of the middle of what is drawn. */
async function brightness(page) {
  const picture = (await page.screenshot()).toString("base64");
  return page.evaluate(async (data) => {
    const image = await createImageBitmap(await (await fetch(`data:;base64,${data}`)).blob());
    const { width, height } = image;
    const context = new OffscreenCanvas(width, height).getContext("2d");
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(width / 2, height / 2, width / 3, height / 3).data;
    return (
      pixels.reduce((sum, value, i) => (i % 4 === 3 ? sum : sum + value), 0) / pixels.length / 0.75
    );
  }, picture);
}

async function checkDesktop() {
  const { page, log } = await visit({ width: 960, height: 540 });
  await settle(page);
  assert.equal(await page.textContent("#status"), "", "nothing was replaced by generated data");
  assert.deepEqual(await page.locator("#presets button").allTextContents(), [
    "Darjeeling",
    "Everest",
    "Kanchenjunga",
    "Straight down",
  ]);
  for (const credit of [
    "OpenStreetMap",
    "Protomaps",
    "ESA WorldCover",
    "Copernicus GLO-30",
    "CesiumJS",
  ]) {
    assert.ok((await page.textContent(".cesium-widget-credits")).includes(credit), credit);
  }
  assert.equal(await page.locator(".cesium-widget-credits img").count(), 0, "no ion logo");
  const shaded = await page.evaluate(() => {
    const { globe } = window.demo.widget.scene;
    return globe.terrainProvider.hasVertexNormals && globe.material !== undefined;
  });
  assert.ok(shaded, "relief is shaded with the normals of the terrain");

  const heights = await page.evaluate(async () => {
    const { Cartographic, sampleTerrainMostDetailed } = await import("cesium");
    const places = [
      [86.925, 27.9881],
      [88.1475, 27.7025],
      [88.3953, 26.7271],
    ].map(([longitude, latitude]) => Cartographic.fromDegrees(longitude, latitude));
    const sampled = await sampleTerrainMostDetailed(window.demo.widget.terrainProvider, places);
    return sampled.map(({ height }) => height);
  });
  const [everest, kanchenjunga, siliguri] = heights;
  assert.ok(everest > 8650 && everest < 8850, `Everest: ${everest}`);
  assert.ok(kanchenjunga > 8450 && kanchenjunga < 8600, `Kanchenjunga: ${kanchenjunga}`);
  assert.ok(siliguri > 100 && siliguri < 145, `Siliguri: ${siliguri}`);
  console.log(`ok - heights: ${heights.map((height) => `${height.toFixed(0)} m`).join(", ")}`);

  // Software rendering takes very long to draw the fine default grid again and again.
  await page.selectOption("#gridSize", "17");
  for (const place of ["Darjeeling", "Everest", "Kanchenjunga"]) {
    await page.click(`#presets button:has-text("${place}")`);
    await page.waitForTimeout(500);
    await settle(page);
    const measured = {};
    const { ranges } = log;
    for (const theme of ["dark", "light"]) {
      await page.selectOption("#theme", theme);
      await page.waitForFunction(() => window.demo.widget.scene.imageryLayers.length === 3);
      await settle(page);
      measured[theme] = await brightness(page);
      if (screenshots) {
        await page.evaluate(() => {
          document.getElementById("overlay").style.display = "none";
        });
        await page.screenshot({ path: join(screenshots, `${place.toLowerCase()}-${theme}.png`) });
        await page.evaluate(() => {
          document.getElementById("overlay").style.display = "";
        });
      }
    }
    assert.ok(measured.light > measured.dark + 60, `${place}: ${JSON.stringify(measured)}`);
    assert.equal(log.ranges, ranges, "changing the theme makes no requests");
    console.log(`ok - ${place} in both themes, 0 requests for changing them`);
  }
  // The map starts at zoom 7, so views from further away draw its first tiles smaller.
  for (const [name, range] of Object.entries({ region: 400_000, space: 6_000_000 })) {
    await page.evaluate((range) => {
      window.demo.flyTo({ longitude: 87.5, latitude: 27.4, pitch: -90, range }, 0);
    }, range);
    await page.waitForTimeout(500);
    await settle(page);
    if (screenshots) await page.screenshot({ path: join(screenshots, `${name}.png`) });
  }
  console.log("ok - zoomed out");
  await page.close();
  return log;
}

async function checkPhone() {
  const { page, log } = await visit({ width: 390, height: 844 });
  assert.ok(await page.isHidden("#panel"), "the panel is collapsed from the start");
  await settle(page);
  assert.ok(await page.isHidden("#panel"));
  if (screenshots) await page.screenshot({ path: join(screenshots, "phone.png") });
  await page.click("#toggle");
  assert.equal(await page.getAttribute("#toggle", "aria-expanded"), "true");
  const box = await page.locator("#panel").boundingBox();
  assert.ok(box.x >= 0 && box.x + box.width <= 390 && box.y + box.height <= 844, "the panel fits");
  if (screenshots) await page.screenshot({ path: join(screenshots, "phone-open.png") });
  // The form loads other archives; here the same map again, by its address.
  await page.click("summary:has-text('custom')");
  await page.fill("[name=pmtiles]", "data/himalayas-vector.pmtiles");
  await Promise.all([page.waitForURL(/pmtiles=data/), page.click("form button")]);
  await settle(page);
  assert.equal(await page.textContent("#status"), "");
  console.log("ok - phone: collapsed panel, custom URL form");
  await page.close();
  return log;
}

/** Browsers that alter canvas pixels against fingerprinting, such as Safari in private windows. */
async function checkAlteredCanvases() {
  let workers = 0;
  const viewport = { width: 390, height: 844 };
  const normal = await visit(viewport);
  const altered = await visit(viewport, "", async (page) => {
    await page.addInitScript(addCanvasNoise);
    await page.route("**/decode-worker.js", async (route) => {
      workers++;
      const response = await route.fetch();
      await route.fulfill({ response, body: `(${addCanvasNoise})();${await response.text()}` });
    });
  });
  const pictures = [];
  const heights = [];
  for (const [i, { page }] of [normal, altered].entries()) {
    await settle(page);
    heights.push(
      await page.evaluate(async () => {
        const { Cartographic, sampleTerrain } = await import("cesium");
        const places = Array.from({ length: 900 }, (_, i) =>
          Cartographic.fromDegrees(88.2 + (i % 30) / 250, 26.98 + Math.floor(i / 30) / 250),
        );
        const { terrainProvider } = window.demo.widget;
        return (await sampleTerrain(terrainProvider, 12, places)).map(({ height }) => height);
      }),
    );
    const path = screenshots && join(screenshots, `phone-${i ? "altered" : "normal"}.png`);
    pictures.push((await page.screenshot({ path })).toString("base64"));
  }
  assert.ok(workers > 0, "canvases are altered in the workers too");
  assert.deepEqual(heights[1], heights[0], "heights around Darjeeling are exact");
  const difference = await normal.page.evaluate(async (pictures) => {
    const [a, b] = await Promise.all(
      pictures.map(async (data) => {
        const image = await createImageBitmap(await (await fetch(`data:;base64,${data}`)).blob());
        const context = new OffscreenCanvas(image.width, image.height).getContext("2d");
        context.drawImage(image, 0, 0);
        return context.getImageData(0, 0, image.width, image.height).data;
      }),
    );
    return a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length;
  }, pictures);
  assert.ok(difference < 1, `the pictures are the same: ${difference}`);
  console.log(
    `ok - altered canvases: 900 heights exact, mean difference of pictures ${difference.toFixed(3)}`,
  );
  await normal.page.close();
  await altered.page.close();
  return altered.log;
}

/** Addresses that cannot be used are explained, and the default map appears all the same. */
async function checkBadAddress(query) {
  const { page, log } = await visit({ width: 800, height: 600 }, query);
  await settle(page);
  assert.match(await page.textContent("#problem"), /address of the map is not valid/);
  assert.equal(await page.textContent("#status"), "", "the default map took its place");
  // The form does not submit such an address either, and accepts a corrected one.
  const { url } = await page.evaluate(() => {
    document.querySelector("details").open = true;
    return { url: location.href };
  });
  await page.click("form button");
  assert.equal(page.url(), url);
  assert.equal(await page.getAttribute("[name=pmtiles]", "aria-invalid"), "true");
  await page.fill("[name=pmtiles]", "data/himalayas-vector.pmtiles");
  await Promise.all([page.waitForURL(/pmtiles=data/), page.click("form button")]);
  await settle(page);
  assert.equal(await page.textContent("#problem"), "");
  console.log(`ok - ${query}: explained, and can be corrected`);
  await page.close();
  return log;
}

try {
  const licenses = await readFile(join(root, "THIRD_PARTY_LICENSES.txt"), "utf8");
  for (const name of [
    "pmtiles",
    "fflate",
    "pbf",
    "@mapbox/vector-tile",
    "@mapbox/point-geometry",
  ]) {
    assert.ok(licenses.includes(`\n${name} `), `the licence of ${name} is there`);
  }
  assert.match(licenses, /Copyright 2021 Protomaps LLC/);
  const html = await readFile(join(root, "index.html"), "utf8");
  for (const property of ["og:title", "og:description", "og:image"]) {
    assert.ok(html.includes(`<meta property="${property}" content="`), property);
  }
  assert.ok((await stat(join(root, "social.jpg"))).size > 0);
  console.log("ok - licences and link preview");

  const area = await checkArea(join(root, "data/himalayas-vector.pmtiles"), BOUNDS, EXCLUDED);
  console.log(
    `ok - no boundaries: ${area.tiles} tiles of zoom ${area.zooms.join(" to ")} with ` +
      `${area.vertices} vertices, all within ${area.extent.map((x) => x.toFixed(4)).join(", ")}`,
  );
  console.log(`ok - nothing is drawn at or beyond ${Object.keys(EXCLUDED).join(", ")}`);
  // One after another: two globes at once are too slow for software rendering.
  const logs = [
    await checkDesktop(),
    await checkPhone(),
    await checkAlteredCanvases(),
    await checkBadAddress("?pmtiles=http%3A%2F%2F%5B"),
    await checkBadAddress("?pmtiles=javascript:alert(1)"),
  ];
  for (const { problems, hosts } of logs) {
    assert.deepEqual(problems, []);
    assert.deepEqual([...hosts].sort(), [new URL(address).host, "cdn.jsdelivr.net"].sort());
  }
  console.log("ok - no errors or warnings, and no hosts other than this one and the CDN");
} finally {
  await browser.close();
  server.close();
}
