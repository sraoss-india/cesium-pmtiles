import { defineConfig } from "vitest/config";
import { viteInlineWorker } from "../../scripts/inline-worker.mjs";

/** Timings depend on the machine, so they are kept out of `npm test`. */
export default defineConfig({
  plugins: [viteInlineWorker()],
  test: { include: ["tests/bench/*.bench.ts"], maxWorkers: 1, testTimeout: 60_000 },
});
