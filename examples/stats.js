// Measurements for the table in the demo's panel. Not needed to use the library.

const element = (id) => document.getElementById(id);

/** Durations in milliseconds: time on the network and, apart from that, time in the workers. */
export const stats = {
  requests: 0,
  bytes: 0,
  map: { tiles: 0, network: [], queued: [], work: [] },
  terrain: { tiles: 0, network: [], queued: [], work: [] },
};

const MAX_SAMPLES = 50;

/** Keeps only the latest durations, however long the page stays open. */
function record(samples, duration) {
  samples.push(duration);
  if (samples.length > MAX_SAMPLES) {
    samples.shift();
  }
}

/** Creates the library's own worker, but times its jobs. */
export function timedWorkers(url, times) {
  return () => {
    const worker = new Worker(url);
    const post = worker.postMessage.bind(worker);
    let start;
    worker.postMessage = (message) => {
      start = performance.now();
      post(message);
    };
    worker.addEventListener("message", ({ data }) => {
      if (data.type === "done") {
        record(times.work, performance.now() - start);
      }
    });
    return worker;
  };
}

/** Makes `provider[method]` count the tiles it delivers. */
export function countTiles(provider, method, times) {
  const original = provider[method].bind(provider);
  provider[method] = (...args) => {
    const result = original(...args);
    result?.then(
      (tile) => {
        times.tiles += tile ? 1 : 0;
      },
      () => {},
    );
    return result;
  };
  return provider;
}

function median(times) {
  const sorted = times.toSorted((a, b) => a - b);
  return sorted.length ? `${sorted[sorted.length >> 1].toFixed(0)} ms` : "–";
}

/** Measures requests for the archives at `urls` and keeps the table up to date. */
export function showStats(urls) {
  const nativeFetch = window.fetch;
  window.fetch = async (input, init) => {
    const response = await nativeFetch(input, init);
    if (response.status === 206) {
      stats.requests++;
      stats.bytes += Number(response.headers.get("Content-Length"));
    }
    return response;
  };

  // The browser knows how long a request waited for a free connection before it
  // was sent. Servers on other origins have to permit that (Timing-Allow-Origin).
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      const times = { [urls.map]: stats.map, [urls.terrain]: stats.terrain }[entry.name];
      if (times) {
        record(times.network, entry.duration);
        if (entry.requestStart > 0) {
          record(times.queued, entry.requestStart - entry.startTime);
        }
      }
    }
  }).observe({ type: "resource" });

  setInterval(() => {
    element("requests").textContent = `${stats.requests} · ${(stats.bytes / 1e6).toFixed(1)} MB`;
    for (const name of ["map", "terrain"]) {
      const { tiles, network, queued, work } = stats[name];
      element(`${name}-tiles`).textContent = String(tiles);
      element(`${name}-network`).textContent = median(network);
      element(`${name}-queued`).textContent = median(queued);
      element(`${name}-work`).textContent = median(work);
    }
  }, 500);
}
