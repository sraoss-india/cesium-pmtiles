import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const SPECIFIER = "virtual:decode-worker";
const entry = fileURLToPath(new URL("../src/decode-worker.ts", import.meta.url));

/** Bundles the decode worker into one self-contained classic script. Also returns the metafile. */
export async function bundleWorker() {
  const result = await build({
    entryPoints: [entry],
    banner: {
      js: "/*! @sraoss-india/cesium-pmtiles, MIT. Third-party code: see THIRD_PARTY_LICENSES.txt */",
    },
    bundle: true,
    format: "iife",
    legalComments: "none",
    metafile: true,
    minify: true,
    platform: "browser",
    target: "es2022",
    write: false,
  });
  return { source: result.outputFiles[0].text, metafile: result.metafile };
}

/** Resolves `virtual:decode-worker` for esbuild. */
export function esbuildInlineWorker(source) {
  return {
    name: "inline-worker",
    setup(context) {
      const namespace = "inline-worker";
      context.onResolve({ filter: /^virtual:decode-worker$/ }, ({ path }) => ({ path, namespace }));
      context.onLoad({ filter: /.*/, namespace }, () => ({ contents: source, loader: "text" }));
    },
  };
}

/** Resolves `virtual:decode-worker` for Vite and Vitest. */
export function viteInlineWorker() {
  return {
    name: "inline-worker",
    resolveId: (id) => (id === SPECIFIER ? `\0${SPECIFIER}` : undefined),
    load: async (id) =>
      id === `\0${SPECIFIER}`
        ? `export default ${JSON.stringify((await bundleWorker()).source)};`
        : undefined,
  };
}
