import type { Metafile } from "esbuild";

export function bundledPackages(metafile: Metafile): Set<string>;
export function thirdPartyLicenses(packages: Iterable<string>): Promise<string>;
