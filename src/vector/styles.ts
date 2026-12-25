/**
 * How wide, how large and from which zoom the built-in style draws things.
 * Colours are in `theme.ts`. Sizes are in CSS pixels, and zoom levels follow the
 * convention of 512 px tiles.
 */
import type { LineClass, PlaceClass, RoadClass } from "./schema.js";
import type { Stops } from "./view.js";

/** Line widths in CSS pixels. A class appears at its first zoom. */
export const ROAD_WIDTHS: Readonly<Record<RoadClass, Stops>> = {
  motorway: [
    [3, 0.5],
    [8, 1.5],
    [12, 3],
    [15, 7],
    [18, 20],
  ],
  trunk: [
    [5, 0.5],
    [8, 1.3],
    [12, 2.6],
    [15, 6.5],
    [18, 18],
  ],
  primary: [
    [7, 0.6],
    [10, 1.2],
    [12, 2.1],
    [15, 5.5],
    [18, 16],
  ],
  secondary: [
    [8, 0.4],
    [12, 1.5],
    [15, 4.5],
    [18, 14],
  ],
  local: [
    [11, 0.4],
    [13, 1],
    [15, 3],
    [18, 11],
  ],
  service: [
    [13, 0.5],
    [15, 1.6],
    [18, 7],
  ],
  path: [
    [13, 0.6],
    [15, 1],
    [18, 2.5],
  ],
};
export const CASING_WIDTH: Stops = [
  [9, 0],
  [11, 0.4],
  [15, 0.8],
  [18, 1.4],
];
/** From the least to the most important, which is drawn on top. */
export const ROAD_ORDER: readonly Exclude<RoadClass, "path">[] = [
  "service",
  "local",
  "secondary",
  "primary",
  "trunk",
  "motorway",
];
/** Slip roads are narrower than the road they belong to. */
export const LINK_WIDTH_RATIO = 0.65;
export const TUNNEL_OPACITY = 0.45;
export const RAIL_WIDTH: Stops = [
  [9, 0.7],
  [13, 1.2],
  [16, 1.8],
  [18, 3],
];
/** From here on, railways have ties, and further on a dark band with light gaps. */
export const RAIL_TIES_ZOOM = 10;
export const RAIL_BAND_ZOOM = 14;
export const RIVER_WIDTH: Stops = [
  [8, 0.5],
  [12, 1.4],
  [15, 3.5],
  [18, 10],
];
export const STREAM_WIDTH: Stops = [
  [12, 0.5],
  [15, 1.4],
  [18, 4],
];
export const AEROWAY_WIDTHS: Readonly<Record<"runway" | "taxiway", Stops>> = {
  runway: [
    [9, 1],
    [12, 4],
    [15, 20],
    [18, 90],
  ],
  taxiway: [
    [12, 0.7],
    [15, 5],
    [18, 24],
  ],
};

export const BUILDING_ZOOM = 12.5;
export const BUILDING_OUTLINE_ZOOM = 14;

interface PlaceStyle {
  /** Lower numbers win collisions. Up to 10 is added the fewer inhabitants a place has. */
  priority: number;
  size: Stops;
  weight: number;
  /** First and last zoom at which the names are shown. */
  from: number;
  to: number;
}

export const PLACE_STYLES: Readonly<Record<PlaceClass, PlaceStyle>> = {
  country: {
    priority: 0,
    size: [
      [1, 10],
      [6, 15],
    ],
    weight: 600,
    from: 0,
    to: 7,
  },
  city: {
    priority: 10,
    size: [
      [4, 10.5],
      [9, 14],
      [14, 18],
    ],
    weight: 600,
    from: 3,
    to: 17,
  },
  region: {
    priority: 25,
    size: [
      [4, 9.5],
      [8, 12],
    ],
    weight: 500,
    from: 4,
    to: 8,
  },
  town: {
    priority: 30,
    size: [
      [7, 10],
      [12, 13],
      [15, 15],
    ],
    weight: 600,
    from: 6,
    to: 18,
  },
  village: {
    priority: 60,
    size: [
      [10, 9.5],
      [15, 12.5],
    ],
    weight: 500,
    from: 10,
    to: 20,
  },
  neighbourhood: {
    priority: 70,
    size: [
      [12, 9.5],
      [16, 12],
    ],
    weight: 500,
    from: 12,
    to: 20,
  },
};

/** `population_rank` runs from 0 to about 18. */
export const MAX_POPULATION_RANK = 20;
export const LARGE_CITY_RANK = 12;
export const LARGE_CITY_EXTRA_SIZE = 1.5;

export const STATION_LABEL = { priority: 22, fontSize: 11, fontWeight: 600 };
export const POI_LABEL = { priority: 80, fontSize: 10, fontWeight: 400 };
export const WATER_LABEL = { priority: 45, fontSize: 11, fontWeight: 500 };
export const WATERWAY_LABEL = { priority: 55, fontSize: 10.5, fontWeight: 500 };
export const WATERWAY_LABEL_ZOOM = 11;

// Roads are ranked from 1, motorways, to 6, service roads. The rank is added to the priority.
export const SHIELD_LABEL = { priority: 35, fontSize: 8.5, fontWeight: 600 };
export const SHIELD_ZOOM = 7;
export const MAX_SHIELD_LENGTH = 8;
/** Motorways, trunk and primary roads have shields. */
export const MAX_SHIELD_ROAD_RANK = 3;
export const ROAD_LABEL = { priority: 50, fontSize: 10.5, fontWeight: 500 };
export const MINOR_ROAD_LABEL = { ...ROAD_LABEL, fontSize: 9.5 };
/** Secondary roads and above have the larger names. */
export const MAX_LARGE_LABEL_ROAD_RANK = 4;
/** First zoom with names, by class of road. */
export const ROAD_LABEL_ZOOMS: Partial<Record<LineClass, number>> = {
  motorway: 11,
  trunk: 11,
  primary: 12,
  secondary: 13,
  local: 14,
  service: 16,
};
