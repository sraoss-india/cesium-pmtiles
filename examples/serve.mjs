/**
 * Static server for the demo. HOST and PORT change the address; PORT=0 picks a free port.
 *
 *   npm run demo
 *   npm run demo -- --pmtiles path/to/map.pmtiles
 */
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { basename, extname, join, resolve, sep } from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { LOCAL_HEAD, renderPage } from "./page.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const { pmtiles } = parseArgs({ options: { pmtiles: { type: "string" } } }).values;
const localUrl = pmtiles && `/local/${encodeURIComponent(basename(pmtiles))}`;

// Only what the page needs is served, not the whole working directory.
const PUBLIC_DIRECTORIES = [
  "examples",
  "dist",
  "node_modules/cesium/Build/CesiumUnminified",
  "node_modules/pmtiles/dist",
  "node_modules/fflate/esm",
  "node_modules/pbf",
  "node_modules/@mapbox",
].map((directory) => resolve(root, directory) + sep);

const MIME_TYPES = {
  ".css": "text/css",
  ".html": "text/html",
  ".jpg": "image/jpeg",
  ".js": "text/javascript",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
};

const server = createServer(async (request, response) => {
  try {
    const { pathname } = new URL(request.url, "http://localhost");
    if (pathname === "/") {
      response.setHeader("Content-Type", "text/html");
      response.end(await renderPage({ head: LOCAL_HEAD, notice: "" }));
      return;
    }
    const path = pathname === localUrl ? pmtiles : join(root, decodeURIComponent(pathname));
    const allowed = path === pmtiles || PUBLIC_DIRECTORIES.some((dir) => path.startsWith(dir));
    const file = allowed ? await stat(path).catch(() => undefined) : undefined;
    if (!file?.isFile()) {
      response.writeHead(404).end("Not found");
      return;
    }
    response.setHeader("Content-Type", MIME_TYPES[extname(path)] ?? "application/octet-stream");
    response.setHeader("Cache-Control", "no-cache");
    const range = /^bytes=(\d+)-(\d+)$/.exec(request.headers.range ?? "");
    if (!range) {
      response.setHeader("Content-Length", file.size);
      await pipeline(createReadStream(path), response);
      return;
    }
    const start = Number(range[1]);
    const end = Math.min(Number(range[2]), file.size - 1);
    if (start > end) {
      response.writeHead(416, { "Content-Range": `bytes */${file.size}` }).end();
      return;
    }
    response.writeHead(206, {
      "Content-Length": end - start + 1,
      "Content-Range": `bytes ${start}-${end}/${file.size}`,
    });
    await pipeline(createReadStream(path, { start, end }), response);
  } catch (error) {
    if (response.headersSent) {
      // Usually a browser that cancelled a request.
      response.destroy();
    } else {
      response.writeHead(error instanceof URIError ? 400 : 500).end();
    }
  }
});

server.listen(Number(process.env.PORT || 4173), process.env.HOST || "127.0.0.1", () => {
  const { address, port } = server.address();
  const origin = `http://${address.includes(":") ? `[${address}]` : address}:${port}`;
  console.log(`Demo:              ${origin}/`);
  console.log(`Without internet:  ${origin}/?offline`);
  if (localUrl) {
    console.log(`Your archive:      ${origin}/?pmtiles=${encodeURIComponent(localUrl)}`);
  }
});
