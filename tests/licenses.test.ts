import { expect, it } from "vitest";
import { bundleWorker } from "../scripts/inline-worker.mjs";
import { bundledPackages, thirdPartyLicenses } from "../scripts/licenses.mjs";

it("collects the complete licences of everything in the worker", async () => {
  const packages = bundledPackages((await bundleWorker()).metafile);
  expect([...packages].sort()).toEqual(["@mapbox/point-geometry", "@mapbox/vector-tile", "pbf"]);
  const text = await thirdPartyLicenses(packages);
  expect(text.match(/^Copyright \(c\) \d+, Mapbox$/gm)).toHaveLength(3);
  expect(text.match(/THE POSSIBILITY OF SUCH\s+DAMAGE/g)).toHaveLength(2);
});

it("has the licence that the pmtiles package lacks", async () => {
  const text = await thirdPartyLicenses(["pmtiles"]);
  expect(text).toMatch(/Copyright 2021 Protomaps LLC\s+Redistribution and use/);
  expect(text).toContain("POSSIBILITY OF SUCH DAMAGE");
});

it("fails without a licence", async () => {
  await expect(thirdPartyLicenses(["not-installed"])).rejects.toThrow(
    "No complete licence text for the bundled package not-installed",
  );
});
