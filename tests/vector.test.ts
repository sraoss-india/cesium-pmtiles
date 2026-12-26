import { VectorTile, type VectorTileFeature, type VectorTileLayer } from "@mapbox/vector-tile";
import { Canvas, createCanvas, Path2D as NodePath2D, type SKRSContext2D } from "@napi-rs/canvas";
import { PbfReader } from "pbf";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { performDecode } from "../src/decode.js";
import {
  DARK_THEME,
  LIGHT_THEME,
  PMTilesImageryProvider,
  type PMTilesImageryProviderOptions,
  renderVectorTile,
  resolveVectorTheme,
  type VectorLayerVisibility,
  type VectorRenderOptions,
  type VectorTheme,
  type VectorTileOverlayContext,
} from "../src/index.js";
import {
  classifyBoundary,
  classifyLine,
  classifyPlace,
  elevationOf,
} from "../src/vector/schema.js";
import type { Context2D } from "../src/vector/view.js";
import { clipLine, interpolate, projectGeometry } from "../src/vector/view.js";
import { type ArchiveOptions, buildArchive, type TileEntry } from "./fixtures/archive.js";
import { encodeMvt, line, type MvtLayers, point, rectangle, townTile } from "./fixtures/mvt.js";
import { memoryArchive, NodeWorker } from "./fixtures/sources.js";

/** Rasterises with Skia, the engine Chromium uses. */
class NodeOffscreenCanvas extends Canvas {}

const cleanups: (() => unknown)[] = [];
beforeEach(() => {
  vi.stubGlobal("Path2D", NodePath2D);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  for (const cleanup of cleanups.splice(0)) cleanup();
});

/** Draws a tile and reads it back; positions are tile units (0..4096). */
function draw(bytes: Uint8Array, options: Partial<VectorRenderOptions> = {}) {
  const settings = { theme: LIGHT_THEME, level: 15, tileSize: 256, pixelRatio: 2, ...options };
  const size = settings.tileSize * settings.pixelRatio;
  const context = createCanvas(size, size).getContext("2d");
  const texts: { text: string; color: string }[] = [];
  const fillText = context.fillText.bind(context);
  context.fillText = (text, x, y) => {
    texts.push({ text, color: String(context.fillStyle) });
    fillText(text, x, y);
  };
  renderVectorTile(context as unknown as Context2D, bytes, settings);
  const { data } = context.getImageData(0, 0, size, size);
  const pixel = (column: number, row: number) => {
    const at = (row * size + column) * 4;
    return hex(data[at], data[at + 1], data[at + 2]);
  };
  const scale = size / 4096;
  const at = (x: number, y: number) => pixel(Math.floor(x * scale), Math.floor(y * scale));
  return { at, pixel, size, texts, data };
}

const hex = (...channels: (number | undefined)[]) =>
  `#${channels.map((value) => (value as number).toString(16).padStart(2, "0")).join("")}`;

describe("built-in vector style", () => {
  describe.each([
    ["light", LIGHT_THEME],
    ["dark", DARK_THEME],
  ])("%s theme", (_name, theme) => {
    it.each([4, 3] as const)("draws a Protomaps v%s tile", (version) => {
      const { at, texts } = draw(townTile(version), { theme });
      expect(at(100, 2400)).toBe(theme.earth);
      expect(at(500, 300)).toBe(theme.water);
      expect(at(3600, 2900)).toBe(theme.forest);
      expect(at(900, 2900)).toBe(theme.residential);
      expect(at(500, 2850)).toBe(theme.building);
      expect(at(200, 1000)).toBe(theme.motorway);
      expect(at(200, 2200)).toBe(theme.local);
      expect(texts).toEqual(
        expect.arrayContaining([
          { text: "Millbrook", color: theme.labelPlace },
          { text: "Mill Lane", color: theme.labelRoad },
          { text: "A1", color: theme.shieldText },
          { text: "Eastgate", color: theme.labelStation },
        ]),
      );
    });

    it("draws railways as a dark band with regular light gaps", () => {
      const { pixel, size } = draw(townTile(4), { theme, level: 16 });
      const row = Math.floor((1600 / 4096) * size);
      const colors = Array.from({ length: 100 }, (_, column) => pixel(column, row));
      const share = (color: string) => colors.filter((c) => c === color).length;
      expect(share(theme.railway)).toBeGreaterThan(30);
      expect(share(theme.railwayGap)).toBeGreaterThan(30);
      // 14 CSS pixels, 28 canvas pixels, from one dash to the next.
      for (let i = 0; i < 70; i++) expect(colors[i + 28]).toBe(colors[i]);
    });

    it("draws railways with ties at medium zooms", () => {
      const { pixel, size } = draw(townTile(4), { theme, level: 13 });
      const row = Math.floor((1600 / 4096) * size);
      const beside = Array.from({ length: 100 }, (_, column) => pixel(column, row + 3));
      const ties = beside.filter((c, i) => c === theme.railway && beside[i - 1] !== c).length;
      expect(ties).toBeGreaterThan(5);
      expect(beside).toContain(theme.earth);
      expect(pixel(50, row)).toBe(theme.railway);
    });
  });

  it("draws a casing on both sides of a road", () => {
    const { pixel } = draw(townTile(4), { level: 17 });
    const column = Array.from({ length: 60 }, (_, i) => pixel(20, 95 + i));
    const casings = column.filter(
      (c, i) => c === LIGHT_THEME.motorwayCasing && column[i - 1] !== c,
    );
    expect(casings).toHaveLength(2);
    expect(column).toContain(LIGHT_THEME.motorway);
  });

  it("stays on the canvas grid for every tile size and pixel ratio", () => {
    for (const [tileSize, pixelRatio] of [
      [256, 1],
      [256, 3],
      [512, 1.5],
    ] as const) {
      const { at } = draw(townTile(4), { tileSize, pixelRatio });
      expect(at(500, 300)).toBe(LIGHT_THEME.water);
      expect(at(3600, 2900)).toBe(LIGHT_THEME.forest);
    }
  });

  it("closes every ring on a path of its own", () => {
    // Closing the rings of a long path one after the other is slow in Chromium.
    const forest = { kind: "forest" };
    const landuse = [0, 1000, 2000].map((x) => rectangle(x, 0, x + 500, 500, forest));
    const closePath = vi.spyOn(NodePath2D.prototype, "closePath");
    const { at } = draw(encodeMvt({ landuse }));
    expect([200, 1200, 2200].map((x) => at(x, 200))).toEqual(Array(3).fill(LIGHT_THEME.forest));
    expect(closePath).toHaveBeenCalledTimes(3);
    expect(new Set(closePath.mock.contexts).size).toBe(3);
  });

  it("applies theme overrides", () => {
    const theme = resolveVectorTheme("dark", { water: "#123456" });
    expect(draw(townTile(4), { theme }).at(500, 300)).toBe("#123456");
    expect(theme.earth).toBe(DARK_THEME.earth);
    expect(DARK_THEME.water).not.toBe("#123456");
  });

  it.each([
    ["light", LIGHT_THEME],
    ["dark", DARK_THEME],
  ])("keeps %s labels legible (WCAG AA)", (_name, theme) => {
    const luminance = (color: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => {
        const c = Number.parseInt(color.slice(i, i + 2), 16) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      }) as [number, number, number];
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a: string, b: string) => {
      const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number];
      return (light + 0.05) / (dark + 0.05);
    };
    for (const key of ["labelPlace", "labelMinor", "labelRoad", "labelStation"] as const) {
      expect(contrast(theme[key], theme.earth), key).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(theme.labelWater, theme.water)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(theme.shieldText, theme.shield)).toBeGreaterThanOrEqual(4.5);
  });

  it("rejects unknown themes, properties and colours", () => {
    expect(() => resolveVectorTheme("sepia" as "light")).toThrow(/"light" or "dark"/);
    expect(() => resolveVectorTheme("constructor" as "light")).toThrow(RangeError);
    expect(() => resolveVectorTheme("light", { sea: "red" } as Partial<VectorTheme>)).toThrow(
      "sea",
    );
    vi.stubGlobal("CSS", { supports: (_: string, value: string) => value !== "blurple" });
    expect(() => resolveVectorTheme("light", { water: "blurple" })).toThrow("water");
    expect(resolveVectorTheme("light", { fontFamily: "blurple" }).fontFamily).toBe("blurple");
  });

  it("skips layers with an invalid extent instead of drawing non-finite coordinates", () => {
    const bytes = encodeMvt({ earth: [rectangle(0, 0, 4096, 4096)] });
    expect(new VectorTile(new PbfReader(bytes)).layers.earth?.extent).toBe(4096);
    bytes[35] = 0;
    expect(new VectorTile(new PbfReader(bytes)).layers.earth?.extent).toBe(0);
    const coordinates: number[] = [];
    class RecordingPath extends NodePath2D {
      override moveTo(x: number, y: number) {
        coordinates.push(x, y);
        super.moveTo(x, y);
      }
      override lineTo(x: number, y: number) {
        coordinates.push(x, y);
        super.lineTo(x, y);
      }
    }
    vi.stubGlobal("Path2D", RecordingPath);
    expect(draw(bytes).at(2000, 2000)).toBe(LIGHT_THEME.background);
    expect(coordinates).toEqual([]);
    // The recorder does see valid tiles.
    draw(townTile(4));
    expect(coordinates.length).toBeGreaterThan(0);
    expect(coordinates.every(Number.isFinite)).toBe(true);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    "projects nothing at extent %s",
    (extent) => {
      const loadGeometry = vi.fn(() => [[{ x: 1, y: 1 }]]);
      const feature = { type: 1, extent, loadGeometry } as unknown as VectorTileFeature;
      const view = { size: 256, magnification: 1, offsetX: 0, offsetY: 0, pixelRatio: 1 };
      expect(projectGeometry(feature, view)).toEqual([]);
      expect(loadGeometry).not.toHaveBeenCalled();
    },
  );

  it("restores the canvas state when a tile is malformed", () => {
    const bytes = encodeMvt({ earth: [rectangle(0, 0, 4096, 4096)] });
    bytes[19] = 11;
    const context = createCanvas(512, 512).getContext("2d");
    const render = () =>
      renderVectorTile(context as unknown as Context2D, bytes, {
        theme: LIGHT_THEME,
        level: 15,
        tileSize: 256,
        pixelRatio: 2,
      });
    expect(render).toThrow("unknown command 3");
    const { a, b, c, d, e, f } = context.getTransform();
    expect([a, b, c, d, e, f]).toEqual([1, 0, 0, 1, 0, 0]);
  });

  it("restores the canvas state when drawing roads or labels fails", () => {
    const tunnel = line(
      [
        [0, 2000],
        [4096, 2000],
      ],
      { kind: "minor_road", kind_detail: "residential", is_tunnel: true, name: "Mill Lane" },
    );
    for (const method of ["stroke", "fillText"] as const) {
      const context = createCanvas(512, 512).getContext("2d");
      context[method] = () => {
        throw new Error("canvas failure");
      };
      const settings = { theme: LIGHT_THEME, level: 16, tileSize: 256, pixelRatio: 2 };
      const bytes = encodeMvt({ roads: [tunnel] });
      expect(() => renderVectorTile(context as unknown as Context2D, bytes, settings)).toThrow(
        "canvas failure",
      );
      const { a, b, e } = context.getTransform();
      expect([a, b, e, context.globalAlpha]).toEqual([1, 0, 0, 1]);
    }
  });

  it("rejects corrupt tiles and draws empty ones as background", () => {
    expect(() => draw(Uint8Array.of(0x1a, 0xff, 0xff, 0x03, 0x78))).toThrow();
    expect(draw(new Uint8Array()).at(2000, 2000)).toBe(LIGHT_THEME.background);
  });
});

describe("vectorLayers", () => {
  const across = (y: number): [number, number][] => [
    [-100, y],
    [4196, y],
  ];
  const district = encodeMvt({
    earth: [rectangle(-100, -100, 4196, 4196)],
    landuse: [
      rectangle(100, 2600, 1000, 3200, { kind: "residential" }),
      rectangle(1200, 2600, 2000, 3200, { kind: "park" }),
    ],
    water: [
      rectangle(400, 100, 3600, 500, { kind: "lake" }),
      point(2048, 300, { kind: "lake", name: "Long Lake" }),
    ],
    buildings: [rectangle(300, 2700, 700, 3000)],
    roads: [
      line(across(1000), { kind: "highway", kind_detail: "motorway", shield_text: "A1" }),
      line(across(2200), { kind: "minor_road", name: "Mill Lane" }),
      line(across(1600), { kind: "rail" }),
    ],
    places: [point(3000, 2900, { kind: "locality", kind_detail: "town", name: "Millbrook" })],
    pois: [point(2048, 1600, { kind: "station", name: "Eastgate" })],
  });
  const { earth, background } = LIGHT_THEME;
  const shapes = [
    { layer: "earth", at: [100, 3800], on: earth, off: background },
    { layer: "water", at: [500, 300], on: LIGHT_THEME.water, off: earth },
    { layer: "landuse", at: [900, 2900], on: LIGHT_THEME.residential, off: earth },
    { layer: "parks", at: [1600, 2900], on: LIGHT_THEME.park, off: earth },
    { layer: "buildings", at: [500, 2850], on: LIGHT_THEME.building, off: LIGHT_THEME.residential },
    { layer: "roads", at: [200, 1000], on: LIGHT_THEME.motorway, off: earth },
    { layer: "railways", at: [64, 1600], on: LIGHT_THEME.railway, off: earth },
  ] as const;

  it.each(shapes)("$layer: false hides nothing else", ({ layer }) => {
    const { at } = draw(district, { vectorLayers: { [layer]: false, labels: false } });
    for (const shape of shapes) {
      const [x, y] = shape.at;
      expect(at(x, y), shape.layer).toBe(shape.layer === layer ? shape.off : shape.on);
    }
  });

  it.each<[Partial<VectorLayerVisibility>, string[]]>([
    [{}, ["A1", "Eastgate", "Long Lake", "Mill Lane", "Millbrook"]],
    [{ placeLabels: false }, ["A1", "Long Lake", "Mill Lane"]],
    [{ roadLabels: false }, ["Eastgate", "Long Lake", "Millbrook"]],
    [{ waterLabels: false }, ["A1", "Eastgate", "Mill Lane", "Millbrook"]],
    [{ labels: false, placeLabels: true, roadLabels: true, waterLabels: true }, []],
    [{ roads: false, water: false }, ["A1", "Eastgate", "Long Lake", "Mill Lane", "Millbrook"]],
  ])("%j leaves the labels %j", (vectorLayers, expected) => {
    const { texts } = draw(district, { vectorLayers });
    expect(texts.map(({ text }) => text).sort()).toEqual(expected);
  });

  it("changes nothing by default", () => {
    expect(draw(district, { vectorLayers: { labels: true } }).data).toEqual(draw(district).data);
  });

  it("rejects unknown layers and values that are not booleans", () => {
    const drawWith = (vectorLayers: object) => () => draw(district, { vectorLayers });
    expect(drawWith({ building: false })).toThrow('Unknown vector layer "building"');
    expect(drawWith({ roads: "no" })).toThrow('Invalid value for vector layer "roads": no');
    expect(drawWith({ roads: undefined })).not.toThrow();
  });
});

describe("afterRender", () => {
  const drawStations = (context: Context2D, { tile, project }: VectorTileOverlayContext) => {
    const { pois } = tile.layers;
    context.fillStyle = "#ff0000";
    for (let i = 0; i < (pois?.length ?? 0); i++) {
      for (const [vertex] of project((pois as VectorTileLayer).feature(i))) {
        if (vertex) context.fillRect(vertex.x - 4, vertex.y - 4, 8, 8);
      }
    }
  };

  it("draws features of the tile on top of the map", () => {
    const { at } = draw(townTile(4), { afterRender: drawStations });
    expect(at(2048, 1600)).toBe("#ff0000");
    expect(at(2048 - 80, 1600)).not.toBe("#ff0000");
    expect(at(500, 300)).toBe(LIGHT_THEME.water);
  });

  it("projects features of an ancestor into the drawn tile", () => {
    const offset = { levels: 1, x: 0, y: 0 };
    const town = encodeMvt({ pois: [point(1024, 512)] });
    const { at } = draw(town, { level: 16, offset, afterRender: drawStations });
    expect(at(2048, 1024)).toBe("#ff0000");
  });

  it("isolates the canvas state in both directions, even if the callback throws", () => {
    const context = createCanvas(512, 512).getContext("2d");
    context.textAlign = "right";
    const settings = { theme: LIGHT_THEME, level: 15, tileSize: 256, pixelRatio: 2 };
    const render = (afterRender: VectorRenderOptions["afterRender"]) =>
      renderVectorTile(context as unknown as Context2D, townTile(4), { ...settings, afterRender });
    const misbehave = vi.fn((own: Context2D) => {
      expect([own.getTransform().a, own.textAlign]).toEqual([2, "right"]);
      own.translate(50, 50);
      own.globalAlpha = 0.5;
    });
    const expectUntouched = () => {
      const { a, e } = context.getTransform();
      expect([a, e, context.globalAlpha]).toEqual([1, 0, 1]);
    };
    render(misbehave);
    expectUntouched();
    expect(() =>
      render((own) => {
        misbehave(own);
        throw new Error("overlay failure");
      }),
    ).toThrow("overlay failure");
    expectUntouched();
    expect(misbehave).toHaveBeenCalledTimes(2);
  });
});

describe("vector overzoom", () => {
  /** Water west of x = 1300 and a road at y = 512, both inside tile 1/0 two levels down. */
  const shore = encodeMvt({
    earth: [rectangle(-100, -100, 4196, 4196)],
    water: [rectangle(-100, -100, 1300, 4196)],
    roads: [
      line(
        [
          [-100, 512],
          [4196, 512],
        ],
        { kind: "major_road", kind_detail: "primary" },
      ),
    ],
  });
  const child = { level: 17, offset: { levels: 2, x: 1, y: 0 } };

  it("redraws the right part of the ancestor with a razor-sharp edge", () => {
    const { pixel, size } = draw(shore, child);
    // The child covers 1024..2048, so the shore is at (1300 - 1024) / 1024 of its width.
    const row = size - 20;
    const colors = Array.from({ length: size }, (_, column) => pixel(column, row));
    const edge = colors.lastIndexOf(LIGHT_THEME.water);
    expect(Math.abs(edge - (276 / 1024) * size)).toBeLessThanOrEqual(1);
    const blended = colors.filter((c) => c !== LIGHT_THEME.water && c !== LIGHT_THEME.earth);
    // Enlarging the ancestor's pixels four times would blur several columns.
    expect(blended.length).toBeLessThanOrEqual(1);
  });

  it("draws lines at the width of the requested zoom, not magnified", () => {
    const roadRows = (options: Partial<VectorRenderOptions>) => {
      const { pixel, size } = draw(shore, options);
      return Array.from({ length: size }, (_, row) => pixel(size - 5, row)).filter(
        (c) => c === LIGHT_THEME.primary,
      ).length;
    };
    expect(roadRows(child)).toBe(roadRows({ level: 17, offset: undefined }));
    expect(roadRows(child)).toBeLessThan(roadRows({ level: 15 }) * 4);
  });

  it("shows a label only in the child that contains it", () => {
    const town = encodeMvt({ places: [point(3000, 1000, { kind: "locality", name: "Here" })] });
    const shown = [0, 1].flatMap((y) =>
      [0, 1].map((x) => draw(town, { level: 16, offset: { levels: 1, x, y } }).texts.length),
    );
    expect(shown).toEqual([0, 1, 0, 0]);
  });
});

describe("labels", () => {
  /** Records text with a fixed-width font, so that results do not depend on installed fonts. */
  function labels(layers: MvtLayers, options: Partial<VectorRenderOptions> = {}) {
    const size = options.tileSize ?? 256;
    const context = createCanvas(size, size).getContext("2d") as SKRSContext2D;
    const placed: { text: string; x: number; y: number; angle: number; width: number }[] = [];
    const widthOf = (text: string) =>
      (text.length * Number(/(\d+(\.\d+)?)px/.exec(context.font)?.[1])) / 2;
    context.measureText = ((text: string) => ({
      width: widthOf(text),
    })) as unknown as SKRSContext2D["measureText"];
    context.fillText = (text, x, y) => {
      const m = context.getTransform();
      const px = m.a * x + m.c * y + m.e;
      const py = m.b * x + m.d * y + m.f;
      placed.push({ text, x: px, y: py, angle: Math.atan2(m.b, m.a), width: widthOf(text) });
    };
    renderVectorTile(context as unknown as Context2D, encodeMvt(layers), {
      theme: LIGHT_THEME,
      level: 15,
      tileSize: size,
      pixelRatio: 1,
      ...options,
    });
    return placed;
  }
  const town = (x: number, y: number, name: string, extra = {}) =>
    point(x, y, { kind: "locality", kind_detail: "town", name, ...extra });

  it("prefers the larger of two places that collide", () => {
    const placed = labels({
      places: [
        town(2000, 2000, "Smallville", { population_rank: 3 }),
        town(2050, 2050, "Bigton", { population_rank: 9 }),
        town(2000, 3500, "Faraway"),
      ],
    });
    expect(placed.map(({ text }) => text)).toEqual(["Bigton", "Faraway"]);
  });

  it("keeps labels inside the tile, and leaves those outside to the neighbour", () => {
    const placed = labels({
      places: [town(5, 4090, "Corner"), town(-50, 2000, "Outside"), town(4096, 100, "Next tile")],
    });
    expect(placed).toHaveLength(1);
    const [{ x, y, width }] = placed as [(typeof placed)[0]];
    expect(x - width / 2).toBeGreaterThanOrEqual(0);
    expect(y).toBeLessThan(256 - 7);
  });

  it("wraps long names and follows min_zoom", () => {
    const places = [
      town(2000, 2000, "Saint Something upon the River"),
      town(2000, 500, "Later", { min_zoom: 18 }),
    ];
    const placed = labels({ places });
    expect(placed.length).toBeGreaterThan(1);
    expect(placed.map(({ text }) => text).join(" ")).toBe("Saint Something upon the River");
  });

  it("uses the preferred language, falling back to the local name", () => {
    const places = [town(2000, 1000, "Köln", { "name:en": "Cologne" }), town(2000, 3000, "Bonn")];
    expect(labels({ places }, { language: "en" }).map((l) => l.text)).toEqual(["Cologne", "Bonn"]);
    expect(labels({ places }).map((l) => l.text)).toEqual(["Köln", "Bonn"]);
  });

  it("writes street names along the street, upright, once and only where it is straight", () => {
    const street = (points: [number, number][], name: string) =>
      line(points, { kind: "minor_road", kind_detail: "residential", name });
    const zigzag = Array.from({ length: 40 }, (_, i): [number, number] => [
      i * 100,
      3000 + (i % 2) * 300,
    ]);
    const roads = [
      // Drawn from right to left: the text must not be upside down.
      street(
        [
          [4096, 4096],
          [0, 0],
        ],
        "Diagonal Street",
      ),
      street(
        [
          [4096, 3800],
          [2300, 2000],
        ],
        "Diagonal Street",
      ),
      street(zigzag, "Zigzag Lane"),
    ];
    const placed = labels({ roads });
    expect(placed.map(({ text }) => text)).toEqual(["Diagonal Street"]);
    expect(placed[0]?.angle).toBeCloseTo(Math.PI / 4);
    expect(placed[0]?.x).toBeCloseTo(placed[0]?.y as number, 0);
  });
});

describe("schema", () => {
  it("classifies roads, railways and their elevation in both versions", () => {
    expect(classifyLine({ kind: "major_road", kind_detail: "trunk_link" })).toBe("trunk");
    expect(classifyLine({ "pmap:kind": "medium_road" })).toBe("secondary");
    expect(classifyLine({ "pmap:kind": "major_road" })).toBe("primary");
    expect(classifyLine({ kind: "rail", service: "yard" })).toBe("railService");
    expect(classifyLine({ railway: "narrow_gauge" })).toBe("rail");
    expect(classifyLine({ kind: "aeroway", kind_detail: "runway" })).toBe("runway");
    expect(classifyLine({ kind: "constructor" })).toBeUndefined();
    expect(elevationOf({ is_tunnel: true })).toBe(-1);
    expect(elevationOf({ is_bridge: true })).toBe(1);
    expect(elevationOf({ "pmap:level": -1 })).toBe(-1);
    expect(elevationOf({ "pmap:level": 1 })).toBe(1);
    expect(elevationOf({})).toBe(0);
  });

  it("classifies boundaries and places in both versions", () => {
    expect(classifyBoundary({ kind: "country" })).toBe("country");
    expect(classifyBoundary({ "pmap:min_admin_level": 4 })).toBe("region");
    expect(classifyBoundary({ kind: "county", kind_detail: 6 })).toBe("local");
    expect(classifyPlace({ "pmap:kind": "state" })).toBe("region");
    expect(classifyPlace({ kind: "locality", kind_detail: "hamlet" })).toBe("village");
    expect(classifyPlace({ kind: "planet" })).toBeUndefined();
  });

  it("interpolates between stops and clips lines", () => {
    expect(
      interpolate(
        [
          [5, 1],
          [10, 3],
        ],
        4,
      ),
    ).toBe(1);
    expect(
      interpolate(
        [
          [5, 1],
          [10, 3],
        ],
        12,
      ),
    ).toBe(3);
    const middle = interpolate(
      [
        [5, 1],
        [10, 3],
      ],
      7.5,
    );
    expect(middle).toBeGreaterThan(1);
    expect(middle).toBeLessThan(2);
    const runs = clipLine(
      [-10, 5, 15, 15, 5].map((x, i) => ({ x, y: i * 2 })),
      10,
    );
    expect(runs).toHaveLength(2);
    expect(runs[0]?.map(({ x }) => x)).toEqual([0, 5, 10]);
    expect(runs[1]?.map(({ x }) => x)).toEqual([10, 5]);
  });
});

describe("PMTilesImageryProvider with a vector archive", () => {
  interface FakeBitmap {
    source: Canvas;
    args: unknown[];
    width: number;
    height: number;
  }

  async function open(
    options: PMTilesImageryProviderOptions = {},
    archiveOptions: ArchiveOptions = {},
    tiles: TileEntry[] = [{ z: 0, x: 0, y: 0, data: townTile(4) }],
  ) {
    vi.stubGlobal("OffscreenCanvas", NodeOffscreenCanvas);
    vi.stubGlobal("createImageBitmap", async (source: Canvas, ...args: unknown[]) => ({
      source,
      args,
      width: source.width,
      height: source.height,
    }));
    const bytes = buildArchive(tiles, { tileType: 1, gzip: true, ...archiveOptions });
    const { archive, source } = memoryArchive(bytes);
    const provider = await PMTilesImageryProvider.fromPMTiles(archive, options);
    cleanups.push(() => provider.destroy());
    return { provider, source };
  }
  const load = async (provider: PMTilesImageryProvider, x: number, y: number, level: number) =>
    (await provider.requestImage(x, y, level)) as unknown as FakeBitmap;
  const colorAt = ({ source }: FakeBitmap, x: number, y: number) =>
    hex(...[...source.getContext("2d").getImageData(x, y, 1, 1).data].slice(0, 3));

  it("needs no configuration and makes 512 px images of 256 px tiles", async () => {
    const { provider } = await open();
    expect(provider).toMatchObject({ tileWidth: 256, minimumLevel: 0, maximumLevel: 4 });
    const image = await load(provider, 0, 0, 0);
    expect([image.width, image.height]).toEqual([512, 512]);
    expect(image.args).toEqual([{ imageOrientation: "flipY", premultiplyAlpha: "none" }]);
    expect(colorAt(image, 250, 37)).toBe(LIGHT_THEME.water);
  });

  it("supports the dark theme, overrides, tileSize and pixelRatio", async () => {
    const { provider } = await open({
      vectorTheme: "dark",
      vectorThemeOverrides: { forest: "#010203" },
      tileSize: 512,
      pixelRatio: 1.5,
    });
    expect(provider.tileWidth).toBe(512);
    const image = await load(provider, 0, 0, 0);
    expect(image.width).toBe(768);
    expect(colorAt(image, 375, 56)).toBe(DARK_THEME.water);
    expect(colorAt(image, 675, 544)).toBe("#010203");
  });

  it("redraws ancestors beyond the last level from one fetch", async () => {
    const { provider, source } = await open();
    const before = source.reads.length;
    // The lake covers 100..500 of 4096 units, so all of tile 2/1/0 above the middle.
    const [a, b] = await Promise.all([load(provider, 1, 0, 2), load(provider, 2, 0, 2)]);
    expect(source.reads.length - before).toBe(1);
    expect([a.width, b.width]).toEqual([512, 512]);
    expect(colorAt(a, 256, 150)).toBe(LIGHT_THEME.water);
    expect(colorAt(a, 256, 20)).toBe(LIGHT_THEME.earth);
    // Not a crop of an image: that would pass source rectangle arguments.
    expect(a.args).toHaveLength(1);
    const { provider: strict } = await open({ fallbackToParent: false });
    expect(strict.maximumLevel).toBe(0);
    await expect(strict.requestImage(0, 0, 1)).resolves.toBeUndefined();
    const { provider: limited } = await open({ maxOverzoom: 1 });
    expect(limited.maximumLevel).toBe(1);
  });

  it.each([0, 1])("draws nothing beyond maximumLevel (workerCount: %s)", async (workerCount) => {
    const tiles = [{ z: 4, x: 4, y: 0, data: townTile(4) }];
    const workers = { workerCount, createWorker: () => new NodeWorker() };
    const { provider, source } = await open({ maxOverzoom: 0, ...workers }, { minZoom: 0 }, tiles);
    expect(provider.maximumLevel).toBe(4);
    const reads = source.reads.length;
    await expect(provider.requestImage(8, 0, 5)).resolves.toBeUndefined();
    expect(source.reads.length).toBe(reads);
    // The same request is fine when overzoom allows it.
    const { provider: deeper } = await open({ maxOverzoom: 1 }, { minZoom: 0 }, tiles);
    expect(await load(deeper, 8, 0, 5)).toMatchObject({ width: 512 });
    await expect(deeper.requestImage(16, 0, 6)).resolves.toBeUndefined();
  });

  it("caches images and frees them on destroy", async () => {
    const { provider } = await open();
    expect(await load(provider, 0, 0, 0)).toBe(await load(provider, 0, 0, 0));
    const pending = load(provider, 0, 0, 1);
    provider.destroy();
    await expect(pending).rejects.toThrow("destroyed");
  });

  it("falls back to a canvas element without OffscreenCanvas", async () => {
    const { provider } = await open();
    vi.stubGlobal("OffscreenCanvas", undefined);
    await expect(provider.requestImage(0, 0, 0)).rejects.toThrow("OffscreenCanvas or a DOM");
    vi.stubGlobal("document", { createElement: () => createCanvas(1, 1) });
    expect((await load(provider, 0, 0, 0)).width).toBe(512);
  });

  it("validates its options", async () => {
    await expect(open({ pixelRatio: 0 })).rejects.toThrow(RangeError);
    await expect(open({ pixelRatio: Number.NaN })).rejects.toThrow(RangeError);
    await expect(open({ tileSize: 4096 })).rejects.toThrow("at most 4096");
    await expect(open({ maxOverzoom: -1 })).rejects.toThrow("maxOverzoom");
    await expect(open({ vectorTheme: "blue" as "light" })).rejects.toThrow("vectorTheme");
  });

  describe("withVectorTheme", () => {
    const tiles = [
      { z: 0, x: 0, y: 0, data: townTile(4) },
      { z: 1, x: 0, y: 0, data: townTile(4) },
    ];

    it("draws tiles loaded before without reading the archive", async () => {
      const { provider, source } = await open({ language: "en" }, {}, tiles);
      const seen = [
        [0, 0, 0],
        [0, 0, 1],
        [1, 1, 1],
        [1, 0, 3],
      ] as const;
      const light = await Promise.all(seen.map(([x, y, z]) => load(provider, x, y, z)));
      const reads = source.reads.length;
      const dark = provider.withVectorTheme("dark");
      cleanups.push(() => dark.destroy());
      const images = await Promise.all(seen.map(([x, y, z]) => load(dark, x, y, z)));
      expect(source.reads.length).toBe(reads);
      expect(colorAt(light[0] as FakeBitmap, 250, 37)).toBe(LIGHT_THEME.water);
      expect(colorAt(images[0] as FakeBitmap, 250, 37)).toBe(DARK_THEME.water);
      expect(colorAt(images[1] as FakeBitmap, 250, 37)).toBe(DARK_THEME.water);
      // And back.
      const again = dark.withVectorTheme("light", { water: "#123456" });
      cleanups.push(() => again.destroy());
      expect(colorAt(await load(again, 0, 0, 0), 250, 37)).toBe("#123456");
      expect(source.reads.length).toBe(reads);
      expect(again).toMatchObject({ maximumLevel: provider.maximumLevel, header: provider.header });
    });

    it("joins fetches that are still under way", async () => {
      const { provider, source } = await open();
      const reads = source.reads.length;
      source.pause();
      const first = provider.requestImage(0, 0, 0);
      const dark = provider.withVectorTheme("dark");
      cleanups.push(() => dark.destroy());
      const second = load(dark, 0, 0, 0);
      provider.destroy();
      source.resume();
      await expect(first).rejects.toThrow("destroyed");
      expect(colorAt(await second, 250, 37)).toBe(DARK_THEME.water);
      expect(source.reads.length - reads).toBe(1);
    });

    it.each<[string, (provider: PMTilesImageryProvider) => PMTilesImageryProvider]>([
      ["withVectorTheme", (provider) => provider.withVectorTheme("dark")],
      ["withVectorLayers", (provider) => provider.withVectorLayers({ water: false })],
    ])("%s keeps workers and data until the last provider is destroyed", async (_name, restyle) => {
      const workers: NodeWorker[] = [];
      const createWorker = () => {
        const worker = new NodeWorker();
        workers.push(worker);
        return worker;
      };
      const { provider, source } = await open({ workerCount: 1, createWorker });
      // The worker has no canvas here, but its answer shows that it is alive.
      await provider.requestImage(0, 0, 0)?.catch(() => {});
      const reads = source.reads.length;
      const restyled = restyle(provider);
      provider.destroy();
      provider.destroy();
      expect(workers.map(({ terminated }) => terminated)).toEqual([false]);
      await restyled.requestImage(0, 0, 0)?.catch(() => {});
      expect(source.reads.length).toBe(reads);
      restyled.destroy();
      expect(workers.map(({ terminated }) => terminated)).toEqual([true]);
    });

    it("refetches what maxVectorDataBytes does not hold", async () => {
      const { provider, source } = await open({ maxVectorDataBytes: 0 });
      await load(provider, 0, 0, 0);
      const reads = source.reads.length;
      const dark = provider.withVectorTheme("dark");
      cleanups.push(() => dark.destroy());
      await load(dark, 0, 0, 0);
      expect(source.reads.length - reads).toBe(1);
      await expect(open({ maxVectorDataBytes: -1 })).rejects.toThrow("maxVectorDataBytes");
    });

    it("rejects misuse without affecting the provider", async () => {
      const { provider } = await open();
      expect(() => provider.withVectorTheme("blue" as "light")).toThrow("vectorTheme");
      expect((await load(provider, 0, 0, 0)).width).toBe(512);
      const { provider: custom } = await open({ tileRenderer: () => createCanvas(1, 1) as never });
      expect(() => custom.withVectorTheme("dark")).toThrow("built-in vector style");
      provider.destroy();
      expect(() => provider.withVectorTheme("dark")).toThrow("destroyed");
    });
  });

  it("changes visible layers without reading the archive", async () => {
    const { provider, source } = await open({
      vectorTheme: "dark",
      vectorLayers: { water: false },
    });
    const lake = async (restyled: PMTilesImageryProvider) => {
      cleanups.push(() => restyled.destroy());
      return colorAt(await load(restyled, 0, 0, 0), 250, 37);
    };
    expect(await lake(provider)).toBe(DARK_THEME.earth);
    const reads = source.reads.length;
    // The theme is kept, and layers that are not mentioned become visible again.
    expect(await lake(provider.withVectorLayers({ roads: false }))).toBe(DARK_THEME.water);
    expect(await lake(provider.withVectorTheme("light"))).toBe(LIGHT_THEME.earth);
    expect(await lake(provider.withVectorTheme("light", {}, {}))).toBe(LIGHT_THEME.water);
    expect(source.reads.length).toBe(reads);
    expect(() => provider.withVectorLayers({ sea: false } as object)).toThrow("sea");
  });

  it("warns about archives with another schema, unless they have a renderer", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const layered = (...ids: string[]) => ({
      metadata: { vector_layers: ids.map((id) => ({ id })) },
    });
    await open({}, layered("earth", "roads"));
    await open({}, {});
    await open({ tileRenderer: () => createCanvas(1, 1) as never }, layered("parcels"));
    expect(warn).not.toHaveBeenCalled();
    const { provider } = await open({}, layered("parcels"));
    provider.withVectorTheme("dark").destroy();
    expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("parcels"));
  });

  it("reports corrupt vector tiles", async () => {
    vi.stubGlobal("OffscreenCanvas", NodeOffscreenCanvas);
    const input = { theme: LIGHT_THEME, level: 0, tileSize: 8, pixelRatio: 1 };
    const junk = Uint8Array.of(0x1a, 0xff, 0xff, 0x03).buffer;
    await expect(performDecode("vector", junk, input)).rejects.toThrow();
  });
});
