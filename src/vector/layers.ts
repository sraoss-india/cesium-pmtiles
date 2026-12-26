/** Which parts of the built-in vector style are drawn. Boundaries always are. */
export interface VectorLayerVisibility {
  /** Land. Without it, the theme's `background` shows. */
  earth: boolean;
  /** Seas, lakes, rivers and streams. Without it, seas show the theme's `background`. */
  water: boolean;
  /** Land cover and land use other than `parks`. */
  landuse: boolean;
  /** Parks, gardens and nature reserves. */
  parks: boolean;
  buildings: boolean;
  /** Roads, paths, ferries, and runways drawn as lines. */
  roads: boolean;
  railways: boolean;
  /** `false` hides all labels, whatever the next three say. */
  labels: boolean;
  /** Names of places and of points of interest, including stations. */
  placeLabels: boolean;
  /** Names and numbers of roads. */
  roadLabels: boolean;
  waterLabels: boolean;
}

const ALL_VISIBLE: Readonly<VectorLayerVisibility> = {
  earth: true,
  water: true,
  landuse: true,
  parks: true,
  buildings: true,
  roads: true,
  railways: true,
  labels: true,
  placeLabels: true,
  roadLabels: true,
  waterLabels: true,
};

/** Fills in the defaults, rejecting unknown names and values that are not booleans. */
export function resolveVectorLayers(
  layers: Partial<VectorLayerVisibility> = {},
): VectorLayerVisibility {
  const visible = { ...ALL_VISIBLE };
  for (const [key, value] of Object.entries(layers)) {
    if (!Object.hasOwn(visible, key)) {
      throw new RangeError(`Unknown vector layer "${key}"`);
    }
    if (value === undefined) {
      continue;
    }
    if (typeof value !== "boolean") {
      throw new RangeError(`Invalid value for vector layer "${key}": ${String(value)}`);
    }
    visible[key as keyof VectorLayerVisibility] = value;
  }
  return visible;
}
