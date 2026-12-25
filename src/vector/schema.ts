/**
 * Maps the Protomaps basemap schemas to the classes this renderer draws.
 *
 * Version 4 calls its attributes `kind`, `kind_detail` and so on. Version 3
 * prefixes them (`pmap:kind`) and has more layers: `natural`, `physical_line`,
 * `physical_point` and `transit`, which version 4 merged into the others.
 */
import type { VectorTheme } from "./theme.js";

export type Properties = Readonly<Record<string, string | number | boolean>>;

/** Layers present in every Protomaps basemap of either version. */
export const REQUIRED_LAYERS = ["earth", "roads"] as const;

export function property(
  properties: Properties,
  key: string,
): string | number | boolean | undefined {
  return properties[`pmap:${key}`] ?? properties[key];
}

export function textProperty(properties: Properties, key: string): string {
  const value = property(properties, key);
  return value === undefined ? "" : String(value);
}

export function numberProperty(properties: Properties, key: string): number | undefined {
  const value = Number(property(properties, key) ?? Number.NaN);
  return Number.isFinite(value) ? value : undefined;
}

export type RoadClass =
  "motorway" | "trunk" | "primary" | "secondary" | "local" | "service" | "path";

/** Tracks other than the main line, such as sidings, are drawn more lightly. */
export type LineClass = RoadClass | "rail" | "railService" | "runway" | "taxiway" | "ferry";

/** -1 for tunnels, 0 at grade, 1 for bridges. */
export type Elevation = -1 | 0 | 1;

const ROAD_BY_DETAIL = new Map<string, RoadClass>([
  ["motorway", "motorway"],
  ["trunk", "trunk"],
  ["primary", "primary"],
  ["secondary", "secondary"],
  ["tertiary", "secondary"],
  ["residential", "local"],
  ["unclassified", "local"],
  ["living_street", "local"],
  ["road", "local"],
  ["service", "service"],
]);

const ROAD_BY_KIND = new Map<string, RoadClass>([
  ["highway", "motorway"],
  ["major_road", "primary"],
  ["medium_road", "secondary"],
  ["minor_road", "local"],
  ["path", "path"],
  ["other", "path"],
]);

const RAILWAY_TAGS = new Set([
  "rail",
  "narrow_gauge",
  "light_rail",
  "subway",
  "tram",
  "monorail",
  "funicular",
  "preserved",
]);

/** Classifies a line of the `roads` or, in version 3, `transit` layer. */
export function classifyLine(properties: Properties): LineClass | undefined {
  const kind = textProperty(properties, "kind");
  const detail = textProperty(properties, "kind_detail").replace(/_link$/, "");
  if (kind === "rail" || RAILWAY_TAGS.has(textProperty(properties, "railway"))) {
    return textProperty(properties, "service") ? "railService" : "rail";
  }
  if (kind === "ferry") {
    return "ferry";
  }
  if (detail === "runway" || detail === "taxiway") {
    return detail;
  }
  return ROAD_BY_KIND.has(kind)
    ? (ROAD_BY_DETAIL.get(detail) ?? ROAD_BY_KIND.get(kind))
    : undefined;
}

export function isLink(properties: Properties): boolean {
  return (
    Boolean(property(properties, "is_link")) ||
    Number(property(properties, "link") ?? 0) > 0 ||
    textProperty(properties, "kind_detail").endsWith("_link")
  );
}

export function elevationOf(properties: Properties): Elevation {
  // Version 3 has a signed level instead of two flags.
  const level = Number(properties["pmap:level"] ?? 0);
  if (level < 0 || property(properties, "is_tunnel")) {
    return -1;
  }
  return level > 0 || property(properties, "is_bridge") ? 1 : 0;
}

export type FillKey = Extract<
  keyof VectorTheme,
  | "reserve"
  | "residential"
  | "farmland"
  | "scrub"
  | "park"
  | "forest"
  | "wetland"
  | "sand"
  | "glacier"
  | "commercial"
  | "industrial"
  | "institution"
  | "military"
  | "aerodrome"
  | "pedestrian"
  | "runway"
>;

/** Kinds of the `landcover`, `natural` and `landuse` layers, in drawing order. */
const LAND_FILLS: readonly (readonly [FillKey, readonly string[]])[] = [
  ["reserve", ["nature_reserve", "national_park", "protected_area"]],
  ["residential", ["residential", "urban_area", "neighbourhood"]],
  ["farmland", ["farmland", "farmyard", "orchard", "vineyard"]],
  ["scrub", ["scrub", "heath", "shrub", "grassland"]],
  ["sand", ["sand", "beach", "barren", "desert", "bare_rock", "scree"]],
  ["forest", ["forest", "wood"]],
  ["wetland", ["wetland", "marsh"]],
  ["glacier", ["glacier"]],
  ["military", ["military", "naval_base", "airfield"]],
  ["aerodrome", ["aerodrome"]],
  ["industrial", ["industrial", "railway", "quarry", "port", "landfill"]],
  ["commercial", ["commercial", "retail"]],
  ["institution", ["school", "university", "college", "kindergarten", "hospital"]],
  [
    "park",
    [
      "park",
      "garden",
      "grass",
      "meadow",
      "village_green",
      "recreation_ground",
      "golf_course",
      "allotments",
      "cemetery",
      "playground",
      "pitch",
      "zoo",
    ],
  ],
  ["pedestrian", ["pedestrian", "footway", "platform", "pier", "dam"]],
  ["runway", ["runway", "taxiway", "apron"]],
];

export const LAND_FILL_ORDER: readonly FillKey[] = LAND_FILLS.map(([key]) => key);

const FILL_BY_KIND = new Map(
  LAND_FILLS.flatMap(([key, kinds]) => kinds.map((kind) => [kind, key])),
);

export function classifyLand(properties: Properties): FillKey | undefined {
  return FILL_BY_KIND.get(textProperty(properties, "kind"));
}

export type BoundaryClass = "country" | "region" | "local";

export function classifyBoundary(properties: Properties): BoundaryClass {
  const kind = textProperty(properties, "kind");
  const level =
    numberProperty(properties, "min_admin_level") ?? numberProperty(properties, "kind_detail");
  if (kind === "country" || (level !== undefined && level <= 2)) {
    return "country";
  }
  return kind === "region" || (level !== undefined && level <= 4) ? "region" : "local";
}

export type PlaceClass = "country" | "region" | "city" | "town" | "village" | "neighbourhood";

export function classifyPlace(properties: Properties): PlaceClass | undefined {
  const kind = textProperty(properties, "kind");
  switch (kind) {
    case "country":
    case "neighbourhood":
      return kind;
    case "region":
    case "state":
      return "region";
    case "city":
    case "town":
    case "village":
      return kind;
    case "locality": {
      const detail = textProperty(properties, "kind_detail");
      return detail === "city" || detail === "town" ? detail : "village";
    }
    default:
      return undefined;
  }
}

/** Points of interest worth a label on a basemap, with the style zoom they appear at. */
const POI_MIN_ZOOM = new Map([
  ["station", 11],
  ["train_station", 11],
  ["halt", 12],
  ["aerodrome", 10],
  ["national_park", 9],
  ["peak", 12],
  ["fort", 14],
  ["park", 14],
  ["university", 14],
  ["hospital", 15],
  ["college", 15],
  ["stadium", 15],
  ["bus_station", 15],
]);

export function poiMinZoom(kind: string): number | undefined {
  return POI_MIN_ZOOM.get(kind);
}

export function isStation(kind: string): boolean {
  return kind === "station" || kind === "train_station" || kind === "halt";
}
