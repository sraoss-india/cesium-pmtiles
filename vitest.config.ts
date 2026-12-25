import { defineConfig } from "vitest/config";
import { viteInlineWorker } from "./scripts/inline-worker.mjs";

export default defineConfig({
  plugins: [viteInlineWorker()],
  test: {
    include: ["tests/*.test.ts"],
    maxWorkers: 4,
    coverage: { include: ["src/**"], reporter: ["text"] },
    testTimeout: 20_000,
  },
});
