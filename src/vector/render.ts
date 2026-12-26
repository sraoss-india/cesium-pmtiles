import { VectorTile, type VectorTileFeature, type VectorTileLayer } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import type { AncestorOffset } from "../tile-store.js";
import { type Label, LabelPlacer } from "./labels.js";
import { resolveVectorLayers, type VectorLayerVisibility } from "./layers.js";
import {
  type BoundaryClass,
  classifyBoundary,
  classifyLand,
  classifyLine,
  classifyPlace,
  type Elevation,
  elevationOf,
  isLink,
  isStation,
  LAND_FILL_ORDER,
  type LineClass,
  numberProperty,
  type Properties,
  poiMinZoom,
  textProperty,
} from "./schema.js";
import {
  AEROWAY_WIDTHS,
  BUILDING_OUTLINE_ZOOM,
  BUILDING_ZOOM,
  CASING_WIDTH,
  LARGE_CITY_EXTRA_SIZE,
  LARGE_CITY_RANK,
  LINK_WIDTH_RATIO,
  MAX_LARGE_LABEL_ROAD_RANK,
  MAX_POPULATION_RANK,
  MAX_SHIELD_LENGTH,
  MAX_SHIELD_ROAD_RANK,
  MINOR_ROAD_LABEL,
  PLACE_STYLES,
  POI_LABEL,
  RAIL_BAND_ZOOM,
  RAIL_TIES_ZOOM,
  RAIL_WIDTH,
  RIVER_WIDTH,
  ROAD_LABEL,
  ROAD_LABEL_ZOOMS,
  ROAD_ORDER,
  ROAD_WIDTHS,
  SHIELD_LABEL,
  SHIELD_ZOOM,
  STATION_LABEL,
  STREAM_WIDTH,
  TUNNEL_OPACITY,
  WATER_LABEL,
  WATERWAY_LABEL,
  WATERWAY_LABEL_ZOOM,
} from "./styles.js";
import type { VectorTheme } from "./theme.js";
import {
  type Context2D,
  interpolate,
  projectGeometry,
  type TileView,
  tracePath,
  type Vertex,
} from "./view.js";

/** What `afterRender` is told about the tile it draws on. */
export interface VectorTileOverlayContext {
  /** The decoded tile, with the features of each layer in `tile.layers`. */
  tile: VectorTile;
  level: number;
  /** Width and height of the drawn tile in CSS pixels. */
  tileSize: number;
  /** Points, lines or rings of a feature in CSS pixels, the units `afterRender` draws in. */
  project(feature: VectorTileFeature): Vertex[][];
}

/** Everything needed to draw a tile. */
export interface VectorRenderOptions {
  /** Colours and font, such as `LIGHT_THEME` or the result of `resolveVectorTheme`. */
  theme: VectorTheme;
  /** Zoom level of the tile being drawn. */
  level: number;
  /** Width and height of the drawn tile in CSS pixels. */
  tileSize: number;
  /** Canvas pixels per CSS pixel. */
  pixelRatio: number;
  /** Preferred language of labels, such as `"en"`; otherwise the local name is used. */
  language?: string | undefined;
  /** Set when the data belongs to an ancestor: which part of it to draw. */
  offset?: AncestorOffset | undefined;
  /** Parts of the map to leave out, such as `{ buildings: false }`. */
  vectorLayers?: Partial<VectorLayerVisibility> | undefined;
  /**
   * Draws on top of the finished tile, in CSS pixels. The canvas state is
   * restored afterwards.
   */
  afterRender?: ((context: Context2D, overlay: VectorTileOverlayContext) => void) | undefined;
}

interface Frame {
  context: Context2D;
  theme: VectorTheme;
  view: TileView;
  /** Zoom level in the convention of 512 px tiles, which the widths here are written for. */
  zoom: number;
  language: string | undefined;
}

/**
 * Draws a Protomaps basemap tile (schema version 3 or 4) onto a canvas of
 * `tileSize * pixelRatio` pixels. Data of an ancestor tile is redrawn at the
 * requested zoom, so lines and text stay sharp beyond the archive's last level.
 */
export function renderVectorTile(
  context: Context2D,
  bytes: ArrayBuffer | Uint8Array,
  options: VectorRenderOptions,
): void {
  const { theme, level, tileSize, pixelRatio, language, offset, afterRender } = options;
  const visible = resolveVectorLayers(options.vectorLayers);
  const tile = new VectorTile(
    new PbfReader(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)),
  );
  const { layers } = tile;
  const zoom = level + Math.log2(tileSize / 512);
  const view: TileView = {
    size: tileSize,
    magnification: 2 ** (offset?.levels ?? 0),
    offsetX: offset?.x ?? 0,
    offsetY: offset?.y ?? 0,
    pixelRatio,
  };
  const frame: Frame = { context, theme, zoom, language, view };

  context.save();
  try {
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.lineJoin = "round";
    context.clearRect(0, 0, tileSize, tileSize);
    context.fillStyle = theme.background;
    context.fillRect(0, 0, tileSize, tileSize);

    if (visible.earth) {
      fillLayer(frame, layers.earth, theme.earth);
    }
    drawLand(frame, [layers.landcover, layers.natural, layers.landuse], visible);
    if (visible.water) {
      drawWater(frame, layers);
    }
    const lines = collectLines([layers.roads, layers.transit]);
    const visibleLines = lines.filter(({ line }) =>
      line === "rail" || line === "railService" ? visible.railways : visible.roads,
    );
    drawAeroways(frame, visibleLines);
    drawRoads(frame, visibleLines, -1);
    if (visible.buildings) {
      drawBuildings(frame, layers.buildings);
    }
    drawRoads(frame, visibleLines, 0);
    drawRoads(frame, visibleLines, 1);
    drawBoundaries(frame, layers.boundaries);

    if (visible.labels) {
      const labels = [
        ...(visible.placeLabels ? placeLabels(frame, layers.places) : []),
        ...(visible.placeLabels ? poiLabels(frame, layers.pois) : []),
        ...(visible.waterLabels ? waterLabels(frame, layers) : []),
        ...(visible.roadLabels ? roadLabels(frame, lines) : []),
      ];
      new LabelPlacer(context, tileSize, theme.fontFamily, theme.labelHalo).placeAll(labels);
    }
  } finally {
    context.restore();
  }

  if (afterRender) {
    context.save();
    try {
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      const project = (feature: VectorTileFeature) => projectGeometry(feature, view);
      afterRender(context, { tile, level, tileSize, project });
    } finally {
      context.restore();
    }
  }
}

function* featuresOf(layer: VectorTileLayer | undefined): Generator<VectorTileFeature> {
  for (let i = 0; i < (layer?.length ?? 0); i++) {
    yield (layer as VectorTileLayer).feature(i);
  }
}

/** Sorts items into groups, dropping those without one. */
function groupBy<T, K>(items: Iterable<T>, keyOf: (item: T) => K | undefined): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    if (key !== undefined) {
      const group = groups.get(key);
      if (group) {
        group.push(item);
      } else {
        groups.set(key, [item]);
      }
    }
  }
  return groups;
}

function pathOf(features: readonly VectorTileFeature[], view: TileView): Path2D {
  const path = new Path2D();
  for (const feature of features) {
    tracePath(path, feature, view);
  }
  return path;
}

function isPolygon(feature: VectorTileFeature): boolean {
  return feature.type === 3;
}

function isLine(feature: VectorTileFeature): boolean {
  return feature.type === 2;
}

function polygonsOf(layer: VectorTileLayer | undefined): VectorTileFeature[] {
  return [...featuresOf(layer)].filter(isPolygon);
}

function fillLayer({ context, view }: Frame, layer: VectorTileLayer | undefined, color: string) {
  const polygons = polygonsOf(layer);
  if (polygons.length > 0) {
    context.fillStyle = color;
    context.fill(pathOf(polygons, view));
  }
}

interface StrokeStyle {
  color: string;
  width: number;
  dash?: number[];
  cap?: CanvasLineCap;
}

function stroke({ context }: Frame, path: Path2D, { color, width, dash, cap }: StrokeStyle): void {
  context.strokeStyle = color;
  context.lineWidth = width;
  context.lineCap = cap ?? "butt";
  context.setLineDash(dash ?? []);
  context.stroke(path);
}

function drawLand(
  frame: Frame,
  layers: (VectorTileLayer | undefined)[],
  { landuse, parks }: VectorLayerVisibility,
): void {
  const { context, theme, view } = frame;
  const groups = groupBy(layers.flatMap(polygonsOf), ({ properties }) => classifyLand(properties));
  for (const key of LAND_FILL_ORDER) {
    const group = groups.get(key);
    if (group && (key === "park" || key === "reserve" ? parks : landuse)) {
      context.fillStyle = theme[key];
      context.fill(pathOf(group, view));
    }
  }
}

function drawWater(frame: Frame, layers: Record<string, VectorTileLayer>): void {
  const { theme, view, zoom } = frame;
  // Version 3 keeps rivers and streams in a layer of their own.
  const waterways = [layers.water, layers.physical_line].flatMap((layer) =>
    [...featuresOf(layer)].filter(isLine),
  );
  const groups = groupBy(waterways, ({ properties }) =>
    ["river", "canal"].includes(textProperty(properties, "kind")) ? "river" : "stream",
  );
  for (const [key, widths] of [
    ["stream", STREAM_WIDTH],
    ["river", RIVER_WIDTH],
  ] as const) {
    const group = groups.get(key);
    if (group && zoom >= widths[0][0]) {
      stroke(frame, pathOf(group, view), {
        color: theme.waterway,
        width: interpolate(widths, zoom),
        cap: "round",
      });
    }
  }
  fillLayer(frame, layers.water, theme.water);
}

interface Line {
  feature: VectorTileFeature;
  line: LineClass;
  elevation: Elevation;
}

function collectLines(layers: (VectorTileLayer | undefined)[]): Line[] {
  const lines: Line[] = [];
  for (const feature of layers.flatMap((layer) => [...featuresOf(layer)])) {
    const line = isLine(feature) ? classifyLine(feature.properties) : undefined;
    if (line) {
      lines.push({ feature, line, elevation: elevationOf(feature.properties) });
    }
  }
  return lines;
}

function drawAeroways(frame: Frame, lines: Line[]): void {
  for (const key of ["taxiway", "runway"] as const) {
    const group = lines.filter(({ line }) => line === key).map(({ feature }) => feature);
    if (group.length > 0) {
      stroke(frame, pathOf(group, frame.view), {
        color: frame.theme.runway,
        width: interpolate(AEROWAY_WIDTHS[key], frame.zoom),
      });
    }
  }
}

/** Draws roads and railways of one elevation: casings first, so that junctions merge. */
function drawRoads(frame: Frame, lines: Line[], elevation: Elevation): void {
  const { context, theme, view, zoom } = frame;
  const groups = groupBy(
    lines.filter((line) => line.elevation === elevation),
    ({ feature, line }) => (isLink(feature.properties) ? (`${line}/link` as const) : line),
  );
  if (groups.size === 0) {
    return;
  }
  const featuresIn = (key: LineClass | `${LineClass}/link`) =>
    groups.get(key)?.map(({ feature }) => feature);
  const tunnel = elevation < 0;
  context.save();
  try {
    if (tunnel) {
      context.globalAlpha = TUNNEL_OPACITY;
    }

    const roads = ROAD_ORDER.flatMap((road) => {
      const widths = ROAD_WIDTHS[road];
      if (zoom < widths[0][0]) {
        return [];
      }
      return [`${road}/link` as const, road].flatMap((key) => {
        const group = featuresIn(key);
        const width = interpolate(widths, zoom) * (key === road ? 1 : LINK_WIDTH_RATIO);
        return group ? [{ path: pathOf(group, view), width, road }] : [];
      });
    });
    const casing = interpolate(CASING_WIDTH, zoom);
    if (casing > 0) {
      for (const { path, width, road } of roads) {
        const key = road === "service" ? "local" : road;
        const style = { color: theme[`${key}Casing`], width: width + casing * 2 };
        stroke(frame, path, tunnel ? { ...style, dash: [4, 2] } : style);
      }
    }
    for (const { path, width, road } of roads) {
      // Without casings, white minor roads would vanish on light ground.
      const key = road === "service" ? "local" : road;
      const color = casing > 0 ? theme[key] : theme[road === "secondary" ? "secondaryCasing" : key];
      stroke(frame, path, { color, width, cap: elevation === 0 ? "round" : "butt" });
    }

    const paths = featuresIn("path");
    const pathWidths = ROAD_WIDTHS.path;
    if (paths && zoom >= pathWidths[0][0]) {
      const width = interpolate(pathWidths, zoom);
      stroke(frame, pathOf(paths, view), {
        color: theme.path,
        width,
        dash: [width * 3, width * 2],
      });
    }
    const ferries = featuresIn("ferry");
    if (ferries) {
      stroke(frame, pathOf(ferries, view), { color: theme.ferry, width: 1, dash: [4, 3] });
    }
    drawRailway(frame, featuresIn("railService"), 0.6);
    drawRailway(frame, featuresIn("rail"), 1);
  } finally {
    context.restore();
  }
}

/** Draws a line crossed by evenly spaced ties. */
function drawRailway(
  frame: Frame,
  features: VectorTileFeature[] | undefined,
  emphasis: number,
): void {
  if (!features) {
    return;
  }
  const { theme, view, zoom } = frame;
  const path = pathOf(features, view);
  const width = interpolate(RAIL_WIDTH, zoom) * emphasis;
  if (zoom >= RAIL_BAND_ZOOM && emphasis === 1) {
    // Close up, a dark band with light gaps reads better than thin ties.
    const band = width + 1.6;
    stroke(frame, path, { color: theme.railway, width: band });
    stroke(frame, path, { color: theme.railwayGap, width: band - 1.4, dash: [7, 7] });
    return;
  }
  stroke(frame, path, { color: theme.railway, width });
  if (zoom >= RAIL_TIES_ZOOM) {
    const tie = Math.max(0.9, width * 0.8);
    stroke(frame, path, { color: theme.railway, width: width + 3.2 * emphasis, dash: [tie, 5] });
  }
}

function drawBuildings(frame: Frame, layer: VectorTileLayer | undefined): void {
  const { context, theme, view, zoom } = frame;
  if (zoom < BUILDING_ZOOM) {
    return;
  }
  const polygons = polygonsOf(layer);
  if (polygons.length === 0) {
    return;
  }
  const path = pathOf(polygons, view);
  context.fillStyle = theme.building;
  context.fill(path);
  if (zoom >= BUILDING_OUTLINE_ZOOM) {
    stroke(frame, path, { color: theme.buildingOutline, width: 0.6 });
  }
}

function drawBoundaries(frame: Frame, layer: VectorTileLayer | undefined): void {
  const { theme, view, zoom } = frame;
  const groups = groupBy([...featuresOf(layer)].filter(isLine), ({ properties }) =>
    classifyBoundary(properties),
  );
  const styles: readonly (readonly [BoundaryClass, StrokeStyle, number])[] = [
    ["local", { color: theme.boundaryRegion, width: 0.6, dash: [2, 3] }, 8],
    [
      "region",
      { color: theme.boundaryRegion, width: zoom < 6 ? 0.7 : 1.1, dash: [6, 2, 1.5, 2] },
      3,
    ],
    [
      "country",
      { color: theme.boundaryCountry, width: zoom < 6 ? 1.1 : 1.8, dash: [8, 2, 2, 2] },
      0,
    ],
  ];
  for (const [key, style, minZoom] of styles) {
    const group = groups.get(key);
    if (group && zoom >= minZoom) {
      stroke(frame, pathOf(group, view), style);
    }
  }
}

function nameOf(properties: Properties, language: string | undefined): string {
  const translated = language ? textProperty(properties, `name:${language}`) : "";
  return (translated || textProperty(properties, "name")).trim();
}

/** Whether the archive wants a labelled feature shown at this zoom already. */
function isDue(properties: Properties, zoom: number): boolean {
  return (numberProperty(properties, "min_zoom") ?? 0) <= zoom + 1;
}

function* pointsOf(
  { view }: Frame,
  layer: VectorTileLayer | undefined,
): Generator<{ properties: Properties; anchor: { x: number; y: number } }> {
  for (const feature of featuresOf(layer)) {
    const anchor = feature.type === 1 ? projectGeometry(feature, view)[0]?.[0] : undefined;
    if (anchor) {
      yield { properties: feature.properties, anchor };
    }
  }
}

function* placeLabels(frame: Frame, layer: VectorTileLayer | undefined): Generator<Label> {
  const { theme, zoom, language } = frame;
  for (const { properties, anchor } of pointsOf(frame, layer)) {
    const place = classifyPlace(properties);
    if (!place || !isDue(properties, zoom)) {
      continue;
    }
    const { priority, size, weight, from, to } = PLACE_STYLES[place];
    if (zoom < from || zoom > to) {
      continue;
    }
    // The largest places win within their class.
    const rank = numberProperty(properties, "population_rank") ?? 0;
    const minor = place === "village" || place === "neighbourhood" || place === "region";
    yield {
      kind: "point",
      text: nameOf(properties, language),
      priority: priority + (MAX_POPULATION_RANK - Math.min(rank, MAX_POPULATION_RANK)) / 2,
      fontSize:
        interpolate(size, zoom, 1.01) +
        (place === "city" && rank >= LARGE_CITY_RANK ? LARGE_CITY_EXTRA_SIZE : 0),
      fontWeight: weight,
      color: minor ? theme.labelMinor : theme.labelPlace,
      anchor,
    };
  }
}

function* poiLabels(frame: Frame, layer: VectorTileLayer | undefined): Generator<Label> {
  const { theme, zoom, language } = frame;
  for (const { properties, anchor } of pointsOf(frame, layer)) {
    const kind = textProperty(properties, "kind");
    const minZoom = poiMinZoom(kind);
    if (minZoom === undefined || zoom < minZoom) {
      continue;
    }
    const station = isStation(kind);
    const color = station ? theme.labelStation : theme.labelMinor;
    yield {
      kind: "point",
      text: nameOf(properties, language),
      ...(station ? STATION_LABEL : POI_LABEL),
      color,
      anchor,
      marker: color,
    };
  }
}

function* waterLabels(frame: Frame, layers: Record<string, VectorTileLayer>): Generator<Label> {
  const { theme, zoom, language, view } = frame;
  const style = { italic: true, color: theme.labelWater };
  for (const layer of [layers.water, layers.physical_point]) {
    for (const { properties, anchor } of pointsOf(frame, layer)) {
      const kind = textProperty(properties, "kind");
      const relevant = ["ocean", "sea", "bay", "strait", "fjord", "lake", "water"].includes(kind);
      if (relevant && isDue(properties, zoom)) {
        const text = nameOf(properties, language);
        yield { ...style, kind: "point", text, ...WATER_LABEL, anchor };
      }
    }
  }
  if (zoom < WATERWAY_LABEL_ZOOM) {
    return;
  }
  for (const layer of [layers.water, layers.physical_line]) {
    for (const feature of featuresOf(layer)) {
      const text = isLine(feature) ? nameOf(feature.properties, language) : "";
      if (text) {
        const lines = projectGeometry(feature, view);
        yield { ...style, kind: "line", text, ...WATERWAY_LABEL, lines };
      }
    }
  }
}

function* roadLabels(frame: Frame, lines: Line[]): Generator<Label> {
  const { theme, view, zoom, language } = frame;
  for (const { feature, line } of lines) {
    const nameZoom = ROAD_LABEL_ZOOMS[line];
    if (nameZoom === undefined) {
      continue;
    }
    const { properties } = feature;
    const rank = ROAD_ORDER.length - ROAD_ORDER.indexOf(line as (typeof ROAD_ORDER)[number]);
    const shield = textProperty(properties, "shield_text") || textProperty(properties, "ref");
    if (
      shield &&
      shield.length <= MAX_SHIELD_LENGTH &&
      rank <= MAX_SHIELD_ROAD_RANK &&
      zoom >= SHIELD_ZOOM
    ) {
      yield {
        kind: "shield",
        text: shield,
        ...SHIELD_LABEL,
        priority: SHIELD_LABEL.priority + rank,
        color: theme.shieldText,
        fill: theme.shield,
        outline: theme.shieldOutline,
        lines: projectGeometry(feature, view),
      };
    }
    const text = zoom >= nameZoom ? nameOf(properties, language) : "";
    if (text) {
      yield {
        kind: "line",
        text,
        ...(rank <= MAX_LARGE_LABEL_ROAD_RANK ? ROAD_LABEL : MINOR_ROAD_LABEL),
        priority: ROAD_LABEL.priority + rank,
        color: theme.labelRoad,
        lines: projectGeometry(feature, view),
      };
    }
  }
}
