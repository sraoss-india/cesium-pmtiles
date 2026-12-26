export type { ArchiveRequestOptions } from "./archive.js";
export {
  type BuiltInElevationEncoding,
  DEFAULT_ELEVATION_GUARDS,
  decodeElevations,
  decodeMapboxTerrainRgb,
  decodeTerrarium,
  type ElevationDecoder,
  type ElevationEncoding,
  type ElevationGuards,
} from "./encoding.js";
export type { FallbackHeight } from "./height-grid.js";
export { PMTilesTerrainProvider, type PMTilesTerrainProviderOptions } from "./terrain-provider.js";
export type { WorkerLike, WorkerPoolOptions } from "./worker-pool.js";
export type { RgbaImage } from "./worker-protocol.js";
