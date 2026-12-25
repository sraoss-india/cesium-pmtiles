import { Credit } from "cesium";
import {
  type Entry,
  FetchSource,
  type Header,
  PMTiles,
  SharedPromiseCache,
  type Source,
  TileType,
} from "pmtiles";
import { ArchiveCoverage } from "./coverage.js";
import { errorMessage } from "./errors.js";

/**
 * The key `SharedPromiseCache` stores a directory under. This is an internal
 * detail of pmtiles, so a test fails if an upgrade changes it. In production a
 * wrong key does no harm, see `RetryingCache`.
 */
export function directoryCacheKey(
  source: Source,
  header: Header,
  offset: number,
  length: number,
): string {
  return `${source.getKey()}|${header.etag || ""}|${offset}|${length}`;
}

/**
 * Works around `SharedPromiseCache` keeping rejected promises: a single failed
 * directory fetch, say during a short loss of connection, would break every
 * tile below that directory until the page reloads. This drops failed entries,
 * so that the next request tries again.
 *
 * pmtiles offers no way to do that, hence the access to its `cache` map. Should
 * its keys ever change, nothing is found and nothing deleted. Tiles still load,
 * and errors are still reported; only the workaround is lost.
 */
class RetryingCache extends SharedPromiseCache {
  override async getHeader(source: Source): Promise<Header> {
    return this.#forgetOnFailure(source.getKey(), super.getHeader(source));
  }

  override async getDirectory(
    source: Source,
    offset: number,
    length: number,
    header: Header,
    signal?: AbortSignal,
  ): Promise<Entry[]> {
    return this.#forgetOnFailure(
      directoryCacheKey(source, header, offset, length),
      super.getDirectory(source, offset, length, header, signal),
    );
  }

  async #forgetOnFailure<T>(key: string, result: Promise<T>): Promise<T> {
    const entry = this.cache?.get(key);
    try {
      return await result;
    } catch (error) {
      // Keep the entry if another request has replaced it meanwhile.
      if (entry && this.cache.get(key) === entry) {
        this.cache.delete(key);
      }
      throw error;
    }
  }
}

/**
 * Chromium lets only one request at a time use the HTTP cache entry of a URL.
 * All tiles of an archive share one URL, so they would load strictly one after
 * another, each taking a full round trip. Bypassing the cache avoids that.
 */
function isChromium(): boolean {
  return typeof navigator !== "undefined" && /Chrom(e|ium)\//.test(navigator.userAgent ?? "");
}

/** How the `fromUrl` methods request an archive. */
export interface ArchiveRequestOptions {
  /** Headers sent with every request, such as `Authorization`. */
  headers?: HeadersInit;
  /** Set to `"include"` to send cookies to other origins. Defaults to `"same-origin"`. */
  credentials?: "same-origin" | "include";
  /**
   * Neither read nor fill the browser's HTTP cache. Defaults to `true` in
   * Chromium, where tiles would otherwise load one after another, and to `false`
   * elsewhere.
   */
  bypassHttpCache?: boolean;
}

export function archiveFromUrl(url: string | URL, options: ArchiveRequestOptions = {}): PMTiles {
  const { headers, credentials, bypassHttpCache = isChromium() } = options;
  const source = new FetchSource(String(url), new Headers(headers), credentials);
  // Despite its name, this makes pmtiles fetch with `cache: "no-store"` in any browser.
  source.chromeWindowsNoCache = bypassHttpCache;
  return new PMTiles(source, new RetryingCache());
}

export interface OpenedArchive {
  archive: PMTiles;
  header: Header;
  coverage: ArchiveCoverage;
  credit: Credit | undefined;
  /** Names of the vector layers listed in the metadata, if any. */
  vectorLayers: string[] | undefined;
}

/** Names an archive in messages, without secrets such as those in signed URLs. */
function describeSource(archive: PMTiles): string {
  const key = archive.source.getKey();
  return key.replace(/^([a-z][a-z\d+.-]*:\/\/)[^/?#]*@/i, "$1").replace(/[?#].*$/s, "?…");
}

async function readHeader(archive: PMTiles): Promise<Header> {
  try {
    return await archive.getHeader();
  } catch (error) {
    throw new Error(
      `Could not open ${describeSource(archive)}: ${errorMessage(error)} (check URL, Range support and CORS)`,
      { cause: error },
    );
  }
}

/** Reads the header and metadata. The archive's attribution is used unless there is a credit. */
export async function openArchive(
  archive: PMTiles,
  credit: Credit | string | undefined,
): Promise<OpenedArchive> {
  const header = await readHeader(archive);
  const coverage = new ArchiveCoverage(header);
  const needsMetadata = credit === undefined || header.tileType === TileType.Mvt;
  const metadata = needsMetadata ? await readMetadata(archive) : {};
  const text = credit ?? metadata.attribution;
  return {
    archive,
    header,
    coverage,
    credit: typeof text === "string" ? new Credit(text) : text,
    vectorLayers: metadata.vectorLayers,
  };
}

interface Metadata {
  attribution?: string;
  vectorLayers?: string[];
}

async function readMetadata(archive: PMTiles): Promise<Metadata> {
  try {
    const raw = (await archive.getMetadata()) as {
      attribution?: unknown;
      vector_layers?: unknown;
    } | null;
    const metadata: Metadata = {};
    if (typeof raw?.attribution === "string" && raw.attribution) {
      metadata.attribution = raw.attribution;
    }
    if (Array.isArray(raw?.vector_layers)) {
      metadata.vectorLayers = raw.vector_layers.map((layer) => String(layer?.id));
    }
    return metadata;
  } catch {
    // Metadata is optional; tiles remain usable without it.
    return {};
  }
}
