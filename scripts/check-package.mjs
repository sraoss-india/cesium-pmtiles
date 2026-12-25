/**
 * Installs the packed tarball into an empty project and uses it the ways a
 * consumer would: Node.js ESM, TypeScript, esbuild and Vite. Needs the network.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const { devDependencies } = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
const project = await mkdtemp(join(tmpdir(), "cesium-pmtiles-"));
const run = (command, args, cwd = project) =>
  execFileSync(command, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
const bin = (name) => join(project, "node_modules", ".bin", name);

try {
  const [pack] = JSON.parse(run("npm", ["pack", "--json", "--pack-destination", project], root));
  console.log(`${pack.filename}: ${pack.entryCount} files, ${pack.size} bytes packed`);
  const paths = pack.files.map(({ path }) => path);
  for (const path of ["dist/THIRD_PARTY_LICENSES.txt", "dist/decode-worker.js"]) {
    assert.ok(paths.includes(path), `${path} is packed`);
  }
  assert.deepEqual(
    paths.filter((path) => !/^dist\/[\w./-]+\.(js|d\.ts|txt)$/.test(path)).sort(),
    ["CHANGELOG.md", "LICENSE", "README.md", "package.json"],
    "nothing else is packed",
  );

  await writeFile(join(project, "package.json"), '{ "private": true, "type": "module" }');
  run("npm", [
    "install",
    "--no-audit",
    "--no-fund",
    join(project, pack.filename),
    ...["cesium", "esbuild", "typescript"].map((name) => `${name}@${devDependencies[name]}`),
    "vite",
  ]);

  await writeFile(
    join(project, "node.mjs"),
    `import * as all from "@sraoss-india/cesium-pmtiles";
     import * as imagery from "@sraoss-india/cesium-pmtiles/imagery";
     import * as terrain from "@sraoss-india/cesium-pmtiles/terrain";
     import * as vector from "@sraoss-india/cesium-pmtiles/vector";
     const same = all.PMTilesImageryProvider === imagery.PMTilesImageryProvider &&
       all.PMTilesTerrainProvider === terrain.PMTilesTerrainProvider &&
       all.LIGHT_THEME === vector.LIGHT_THEME && all.decodeTerrarium(128, 0, 0) === 0;
     console.log(same ? "ok" : "broken");`,
  );
  assert.equal(run("node", ["node.mjs"]).trim(), "ok");
  console.log("ok - Node.js ESM");

  const entry = `import { ImageryLayer, Viewer } from "cesium";
import {
  PMTilesImageryProvider,
  type PMTilesImageryProviderOptions,
  PMTilesTerrainProvider,
} from "@sraoss-india/cesium-pmtiles";
import { DARK_THEME, type VectorTheme } from "@sraoss-india/cesium-pmtiles/vector";

const overrides: Partial<VectorTheme> = { water: DARK_THEME.water };
const options: PMTilesImageryProviderOptions = {
  vectorTheme: "dark",
  vectorThemeOverrides: overrides,
};
new Viewer("map", {
  baseLayer: new ImageryLayer(await PMTilesImageryProvider.fromUrl("/map.pmtiles", options)),
  terrainProvider: await PMTilesTerrainProvider.fromUrl("/terrain.pmtiles"),
});
`;
  await writeFile(join(project, "main.ts"), entry);
  await writeFile(join(project, "index.html"), '<script type="module" src="/main.ts"></script>');
  run("node", [
    join(project, "node_modules/typescript/bin/tsc"),
    "--noEmit",
    "--strict",
    "--skipLibCheck",
    "--target",
    "es2022",
    "--module",
    "esnext",
    "--moduleResolution",
    "bundler",
    "--types",
    "",
    "main.ts",
  ]);
  console.log("ok - TypeScript");

  const worker = await readFile(
    join(project, "node_modules/@sraoss-india/cesium-pmtiles/dist/decode-worker.js"),
    "utf8",
  );
  // A piece of the worker's text that no bundler rewrites.
  const marker = /Corrupt PNG[^"'`]*/.exec(worker)[0];
  const includesWorker = async (directory) => {
    for (const name of await readdir(join(project, directory), { recursive: true })) {
      if (
        name.endsWith(".js") &&
        (await readFile(join(project, directory, name), "utf8")).includes(marker)
      ) {
        return true;
      }
    }
    return false;
  };
  run(bin("esbuild"), [
    "main.ts",
    "--bundle",
    "--format=esm",
    "--outdir=out-esbuild",
    "--log-level=warning",
    "--external:url",
    "--external:http",
    "--external:https",
    "--external:zlib",
  ]);
  assert.ok(await includesWorker("out-esbuild"));
  console.log("ok - esbuild");
  run(bin("vite"), ["build", "--logLevel", "error", "--outDir", "out-vite", "--target", "es2022"]);
  assert.ok(await includesWorker("out-vite"));
  console.log("ok - Vite");
} finally {
  await rm(project, { recursive: true, force: true });
}
