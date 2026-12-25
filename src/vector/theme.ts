/**
 * Colours of the built-in vector style. Every value is a CSS colour except
 * `fontFamily`. A flat object, so that a theme can be sent to a worker.
 */
export interface VectorTheme {
  /** Fills the tile first; shows where the archive has neither land nor water. */
  background: string;
  /** Land without any other use. */
  earth: string;
  /** Seas, lakes and wide rivers. */
  water: string;
  /** Rivers and streams drawn as lines. */
  waterway: string;

  forest: string;
  /** Parks, gardens and other maintained green. */
  park: string;
  /** Large nature reserves and national parks, drawn beneath other land use. */
  reserve: string;
  /** Scrub, grassland and heath. */
  scrub: string;
  /** Farmland and orchards. */
  farmland: string;
  wetland: string;
  /** Beaches, dunes and bare ground. */
  sand: string;
  glacier: string;
  residential: string;
  /** Shops and offices. */
  commercial: string;
  industrial: string;
  /** Schools, universities and hospitals. */
  institution: string;
  military: string;
  aerodrome: string;
  /** Runways and taxiways. */
  runway: string;
  /** Squares and pedestrian areas. */
  pedestrian: string;
  building: string;
  buildingOutline: string;

  motorway: string;
  motorwayCasing: string;
  trunk: string;
  trunkCasing: string;
  primary: string;
  primaryCasing: string;
  /** Secondary and tertiary roads. */
  secondary: string;
  secondaryCasing: string;
  /** Residential, unclassified and service roads. */
  local: string;
  localCasing: string;
  /** Footpaths, tracks and cycleways. */
  path: string;
  railway: string;
  /** Gaps between the ties of a railway line. */
  railwayGap: string;
  ferry: string;

  boundaryCountry: string;
  /** Borders between states or regions. */
  boundaryRegion: string;

  labelPlace: string;
  /** Suburbs, villages, states and points of interest. */
  labelMinor: string;
  labelRoad: string;
  labelWater: string;
  labelStation: string;
  /** Outline that sets labels off from the map. */
  labelHalo: string;
  shield: string;
  shieldOutline: string;
  shieldText: string;

  /** CSS `font-family` list. Fonts must be installed or loaded; tiles are drawn in workers. */
  fontFamily: string;
}

/** Names of the built-in themes. */
export type VectorThemeName = "light" | "dark";

const FONT_FAMILY = 'system-ui, "Noto Sans", "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

/** The default theme: pale land with coloured roads. */
export const LIGHT_THEME: Readonly<VectorTheme> = {
  background: "#a9d3e6",
  earth: "#f6f4ee",
  water: "#a9d3e6",
  waterway: "#8fc3dc",

  forest: "#cde3c0",
  park: "#d8ebc8",
  reserve: "#e6f0da",
  scrub: "#e3ebcf",
  farmland: "#f2efda",
  wetland: "#d3e6dc",
  sand: "#f3e9cb",
  glacier: "#fbfdff",
  residential: "#edeae3",
  commercial: "#f3e6df",
  industrial: "#e9e4e9",
  institution: "#f2ead6",
  military: "#eadfd9",
  aerodrome: "#e6e7ee",
  runway: "#cfd2de",
  pedestrian: "#efece9",
  building: "#dfd8cc",
  buildingOutline: "#c6bcab",

  motorway: "#f0915a",
  motorwayCasing: "#c8622b",
  trunk: "#f8b36b",
  trunkCasing: "#d0843a",
  primary: "#fcd88a",
  primaryCasing: "#cfa448",
  secondary: "#fff1b8",
  secondaryCasing: "#c9b877",
  local: "#ffffff",
  localCasing: "#c9c4ba",
  path: "#b09a80",
  railway: "#4c4f58",
  railwayGap: "#ffffff",
  ferry: "#5d94b8",

  boundaryCountry: "#7d5f8c",
  boundaryRegion: "#a58fb0",

  labelPlace: "#22252b",
  labelMinor: "#4d525c",
  labelRoad: "#4a4338",
  labelWater: "#1f5a78",
  labelStation: "#2e3f73",
  labelHalo: "rgba(255, 255, 255, 0.9)",
  shield: "#ffffff",
  shieldOutline: "#7a6f5d",
  shieldText: "#3a352c",

  fontFamily: FONT_FAMILY,
};

/** A theme for dark interfaces. */
export const DARK_THEME: Readonly<VectorTheme> = {
  background: "#0e1c2a",
  earth: "#1b1e24",
  water: "#0e1c2a",
  waterway: "#1d3f58",

  forest: "#1b2b22",
  park: "#1e3025",
  reserve: "#1b2622",
  scrub: "#20291f",
  farmland: "#21231f",
  wetland: "#19292b",
  sand: "#2c2a22",
  glacier: "#2c343d",
  residential: "#22252c",
  commercial: "#2a2629",
  industrial: "#25252c",
  institution: "#2a2823",
  military: "#2a2325",
  aerodrome: "#23262f",
  runway: "#3b4150",
  pedestrian: "#292c33",
  building: "#2e323b",
  buildingOutline: "#434956",

  motorway: "#c9723f",
  motorwayCasing: "#5e2f16",
  trunk: "#b07a3f",
  trunkCasing: "#4d3216",
  primary: "#94773d",
  primaryCasing: "#3d3018",
  secondary: "#6e664c",
  secondaryCasing: "#2b2820",
  local: "#474c57",
  localCasing: "#15181d",
  path: "#5e5749",
  railway: "#a5adbd",
  railwayGap: "#1b1e24",
  ferry: "#3f6b88",

  boundaryCountry: "#a487b5",
  boundaryRegion: "#6d5c78",

  labelPlace: "#eceff4",
  labelMinor: "#b4bac6",
  labelRoad: "#cfc8b8",
  labelWater: "#7db4d2",
  labelStation: "#a9bdf5",
  labelHalo: "rgba(12, 14, 18, 0.88)",
  shield: "#2b2f38",
  shieldOutline: "#8b8371",
  shieldText: "#eae4d6",

  fontFamily: FONT_FAMILY,
};

const THEMES: Readonly<Record<VectorThemeName, Readonly<VectorTheme>>> = {
  light: LIGHT_THEME,
  dark: DARK_THEME,
};

function isCssColor(value: string): boolean {
  // Node.js and workers cannot tell; a canvas would silently keep its previous colour.
  return typeof CSS === "undefined" || !CSS.supports || CSS.supports("color", value);
}

/** Combines a built-in theme with overrides, rejecting unknown names and invalid colours. */
export function resolveVectorTheme(
  name: VectorThemeName = "light",
  overrides: Partial<VectorTheme> = {},
): VectorTheme {
  if (!Object.hasOwn(THEMES, name)) {
    throw new RangeError(
      `Unknown vectorTheme ${JSON.stringify(name)}; expected "light" or "dark" (customise with vectorThemeOverrides)`,
    );
  }
  const theme: VectorTheme = { ...THEMES[name] };
  for (const [key, value] of Object.entries(overrides)) {
    if (!Object.hasOwn(theme, key)) {
      throw new RangeError(`Unknown vector theme property "${key}"`);
    }
    if (value === undefined) {
      continue;
    }
    if (typeof value !== "string" || (key !== "fontFamily" && !isCssColor(value))) {
      throw new RangeError(`Invalid value for vector theme property "${key}": ${String(value)}`);
    }
    theme[key as keyof VectorTheme] = value;
  }
  return theme;
}
