/**
 * Minimal Mapbox Vector Tile writer for tests, written from the specification
 * and, like the other fixtures, independent of the libraries under test.
 */
type Value = string | number | boolean;
type Point = readonly [number, number];

export interface MvtFeature {
  type: "point" | "line" | "polygon";
  /** Points, lines or closed rings (without repeating the first vertex), in 0..4096. */
  geometry: readonly (readonly Point[])[];
  properties?: Record<string, Value>;
}

export type MvtLayers = Record<string, readonly MvtFeature[]>;

const EXTENT = 4096;

function varint(value: number): number[] {
  const bytes: number[] = [];
  let rest = value;
  while (rest > 127) {
    bytes.push((rest % 128) + 128);
    rest = Math.floor(rest / 128);
  }
  return [...bytes, rest];
}

const zigzag = (value: number) => (value < 0 ? -value * 2 - 1 : value * 2);
const intField = (field: number, value: number) => [...varint(field * 8), ...varint(value)];
const bytesField = (field: number, bytes: readonly number[]) => [
  ...varint(field * 8 + 2),
  ...varint(bytes.length),
  ...bytes,
];
const textField = (field: number, text: string) => bytesField(field, [...Buffer.from(text)]);

function encodeValue(value: Value): number[] {
  if (typeof value === "string") return textField(1, value);
  if (typeof value === "boolean") return intField(7, value ? 1 : 0);
  const double = Buffer.alloc(8);
  double.writeDoubleLE(value);
  return [3 * 8 + 1, ...double];
}

function encodeGeometry({ type, geometry }: MvtFeature): number[] {
  const commands: number[] = [];
  let [x, y] = [0, 0];
  const move = ([toX, toY]: Point) => {
    commands.push(...varint(zigzag(toX - x)), ...varint(zigzag(toY - y)));
    [x, y] = [toX, toY];
  };
  for (const [first, ...rest] of geometry) {
    commands.push(...varint(1 * 8 + 1));
    move(first as Point);
    if (rest.length > 0) {
      commands.push(...varint(rest.length * 8 + 2));
      rest.forEach(move);
    }
    if (type === "polygon") commands.push(...varint(1 * 8 + 7));
  }
  return commands;
}

export function encodeMvt(layers: MvtLayers): Uint8Array<ArrayBuffer> {
  const tile = Object.entries(layers).flatMap(([name, features]) => {
    const keys: string[] = [];
    const values: Value[] = [];
    const indexIn = <T>(list: T[], item: T) => {
      if (!list.includes(item)) list.push(item);
      return list.indexOf(item);
    };
    const encoded = features.flatMap((feature) => {
      const tags = Object.entries(feature.properties ?? {}).flatMap(([key, value]) => [
        ...varint(indexIn(keys, key)),
        ...varint(indexIn(values, value)),
      ]);
      return bytesField(2, [
        ...bytesField(2, tags),
        ...intField(3, { point: 1, line: 2, polygon: 3 }[feature.type]),
        ...bytesField(4, encodeGeometry(feature)),
      ]);
    });
    return bytesField(3, [
      ...intField(15, 2),
      ...textField(1, name),
      ...encoded,
      ...keys.flatMap((key) => textField(3, key)),
      ...values.flatMap((value) => bytesField(4, encodeValue(value))),
      ...intField(5, EXTENT),
    ]);
  });
  return Uint8Array.from(tile);
}

/** An axis-aligned rectangle, wound clockwise on screen as outer rings must be. */
export function rectangle(
  left: number,
  top: number,
  right: number,
  bottom: number,
  properties: Record<string, Value> = {},
): MvtFeature {
  const ring: Point[] = [
    [left, top],
    [right, top],
    [right, bottom],
    [left, bottom],
  ];
  return { type: "polygon", geometry: [ring], properties };
}

export function line(points: readonly Point[], properties: Record<string, Value> = {}): MvtFeature {
  return { type: "line", geometry: [points], properties };
}

export function point(x: number, y: number, properties: Record<string, Value> = {}): MvtFeature {
  return { type: "point", geometry: [[[x, y]]], properties };
}

/**
 * The same small town in either version of the Protomaps schema. From north to
 * south: a lake, a motorway, a railway, a residential street and a stream; to
 * the east a forest, to the west a building; labels between them.
 */
export function townTile(version: 3 | 4): Uint8Array<ArrayBuffer> {
  const isV4 = version === 4;
  // Version 3 prefixes the attributes that do not come from OpenStreetMap.
  const p = (properties: Record<string, Value>) =>
    isV4
      ? properties
      : Object.fromEntries(Object.entries(properties).map(([k, v]) => [`pmap:${k}`, v]));
  const across = (y: number): Point[] => [
    [-100, y],
    [4196, y],
  ];
  const rail = line(across(1600), p({ kind: "rail", kind_detail: "rail" }));
  const stream = line(across(3600), p({ kind: "stream" }));
  const forest = rectangle(3200, 2600, 4000, 3200, p({ kind: "forest" }));
  const layers: MvtLayers = {
    earth: [rectangle(-100, -100, 4196, 4196, p({ kind: "earth" }))],
    water: [rectangle(400, 100, 3600, 500, p({ kind: "lake" })), ...(isV4 ? [stream] : [])],
    ...(isV4 ? {} : { physical_line: [stream], natural: [forest], transit: [rail] }),
    landuse: [
      rectangle(100, 2600, 1000, 3200, p({ kind: "residential" })),
      ...(isV4 ? [forest] : []),
    ],
    buildings: [rectangle(300, 2700, 700, 3000, p({ kind: "building" }))],
    roads: [
      line(across(1000), {
        ...p({ kind: "highway", kind_detail: "motorway", shield_text: "A1" }),
        ref: "A1",
      }),
      line(across(2200), {
        ...p({ kind: "minor_road", kind_detail: "residential" }),
        name: "Mill Lane",
      }),
      ...(isV4 ? [rail] : []),
    ],
    boundaries: [
      line(across(3900), p(isV4 ? { kind: "country", kind_detail: 2 } : { min_admin_level: 2 })),
    ],
    places: [
      point(2048, 2700, { ...p({ kind: "locality", kind_detail: "town" }), name: "Millbrook" }),
    ],
    pois: [point(2048, 1600, { ...p({ kind: "station", min_zoom: 11 }), name: "Eastgate" })],
  };
  return encodeMvt(layers);
}
