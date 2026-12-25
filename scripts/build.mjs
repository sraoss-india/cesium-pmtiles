import { execFileSync } from "node:child_process";
import { rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { bundleWorker, esbuildInlineWorker } from "./inline-worker.mjs";
import { bundledPackages, thirdPartyLicenses } from "./licenses.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
await rm(`${root}/dist`, { recursive: true, force: true });

const worker = await bundleWorker();
const { metafile } = await build({
  absWorkingDir: root,
  entryPoints: ["src/index.ts", "src/imagery.ts", "src/terrain.ts", "src/vector.ts"],
  outdir: "dist",
  bundle: true,
  splitting: true,
  format: "esm",
  target: "es2022",
  external: ["cesium", "pmtiles", "@mapbox/vector-tile", "pbf"],
  chunkNames: "shared-[hash]",
  metafile: true,
  plugins: [esbuildInlineWorker(worker.source)],
});
// For sites whose CSP forbids blob: workers.
await writeFile(`${root}/dist/decode-worker.js`, worker.source);
const packages = [worker.metafile, metafile].flatMap((file) => [...bundledPackages(file)]);
await writeFile(
  `${root}/dist/THIRD_PARTY_LICENSES.txt`,
  await thirdPartyLicenses(new Set(packages)),
);

execFileSync(
  process.execPath,
  [`${root}/node_modules/typescript/bin/tsc`, "-p", "tsconfig.build.json"],
  {
    cwd: root,
    stdio: "inherit",
  },
);
