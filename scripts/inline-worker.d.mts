import type { Plugin as EsbuildPlugin, Metafile } from "esbuild";
import type { Plugin as VitePlugin } from "vitest/config";

export function bundleWorker(): Promise<{ source: string; metafile: Metafile }>;
export function esbuildInlineWorker(source: string): EsbuildPlugin;
export function viteInlineWorker(): VitePlugin;
