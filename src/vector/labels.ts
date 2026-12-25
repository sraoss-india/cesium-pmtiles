import { type Context2D, clipLine, type Vertex } from "./view.js";

interface LabelStyle {
  text: string;
  /** Lower numbers are placed first and win collisions. */
  priority: number;
  fontSize: number;
  fontWeight: number;
  italic?: boolean;
  color: string;
}

export interface PointLabel extends LabelStyle {
  kind: "point";
  anchor: Vertex;
  /** Draws a square of this colour at the anchor and the text beneath it. */
  marker?: string;
}

export interface LineLabel extends LabelStyle {
  kind: "line";
  lines: Vertex[][];
}

/** A road number in a box. */
export interface ShieldLabel extends LabelStyle {
  kind: "shield";
  lines: Vertex[][];
  fill: string;
  outline: string;
}

export type Label = PointLabel | LineLabel | ShieldLabel;

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const PADDING = 2;
const MARKER_SIZE = 6;
const LINE_HEIGHT = 1.15;
/** Lines are wrapped beyond this many times the font size. */
const WRAP_EMS = 9;
const MAX_LINE_ATTEMPTS = 24;

/**
 * Places labels greedily by priority. A tile knows nothing of its neighbours,
 * so a label must fit inside it completely: one that crossed the edge would be
 * cut off there.
 */
export class LabelPlacer {
  readonly #context: Context2D;
  readonly #size: number;
  readonly #fontFamily: string;
  readonly #halo: string;
  readonly #boxes: Box[] = [];

  constructor(context: Context2D, size: number, fontFamily: string, halo: string) {
    this.#context = context;
    this.#size = size;
    this.#fontFamily = fontFamily;
    this.#halo = halo;
  }

  placeAll(labels: Label[]): void {
    const context = this.#context;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.lineJoin = "round";
    context.setLineDash([]);
    const seen = new Set<string>();
    // The sort is stable, so equal priorities keep the order of the archive.
    for (const label of [...labels].sort((a, b) => a.priority - b.priority)) {
      const key = `${label.kind}/${label.text}`;
      if (!label.text || seen.has(key)) {
        continue;
      }
      context.font = `${label.italic ? "italic " : ""}${label.fontWeight} ${label.fontSize}px ${this.#fontFamily}`;
      const placed =
        label.kind === "point"
          ? this.#placePoint(label)
          : label.kind === "line"
            ? this.#placeAlongLine(label)
            : this.#placeShield(label);
      if (placed) {
        seen.add(key);
      }
    }
  }

  #placePoint(label: PointLabel): boolean {
    const { anchor, fontSize, marker } = label;
    const size = this.#size;
    if (anchor.x < 0 || anchor.y < 0 || anchor.x >= size || anchor.y >= size) {
      return false;
    }
    const lines = this.#wrap(label.text, fontSize * WRAP_EMS);
    const width = Math.max(...lines.map((line) => this.#context.measureText(line).width));
    const lineHeight = fontSize * LINE_HEIGHT;
    const markerSpace = marker ? MARKER_SIZE + 2 : 0;
    const height = lines.length * lineHeight + markerSpace;
    const halfWidth = width / 2 + PADDING;
    const halfHeight = height / 2 + PADDING;
    if (halfWidth * 2 > size || halfHeight * 2 > size) {
      return false;
    }
    // Labels near the edge move inwards; the marker keeps marking the spot.
    const x = Math.min(Math.max(anchor.x, halfWidth), size - halfWidth);
    const wantedY = marker ? anchor.y - MARKER_SIZE / 2 + height / 2 : anchor.y;
    const y = Math.min(Math.max(wantedY, halfHeight), size - halfHeight);
    const box = {
      left: x - halfWidth,
      top: y - halfHeight,
      right: x + halfWidth,
      bottom: y + halfHeight,
    };
    if (!this.#claim([box])) {
      return false;
    }
    const top = y - height / 2;
    if (marker) {
      const half = MARKER_SIZE / 2;
      const markerX = Math.min(Math.max(anchor.x, half + 1), size - half - 1);
      this.#context.fillStyle = this.#halo;
      this.#context.fillRect(markerX - half - 1, top - 1, MARKER_SIZE + 2, MARKER_SIZE + 2);
      this.#context.fillStyle = marker;
      this.#context.fillRect(markerX - half, top, MARKER_SIZE, MARKER_SIZE);
    }
    lines.forEach((line, i) => {
      this.#drawText(line, x, top + markerSpace + (i + 0.5) * lineHeight, label);
    });
    return true;
  }

  #placeAlongLine(label: LineLabel): boolean {
    const { fontSize } = label;
    const width = this.#context.measureText(label.text).width + PADDING * 2;
    return this.#tryPositions(label.lines, width, (start, middle, end) => {
      const chord = Math.hypot(end.x - start.x, end.y - start.y);
      const sag =
        Math.abs(
          (end.x - start.x) * (middle.y - start.y) - (end.y - start.y) * (middle.x - start.x),
        ) / chord;
      // Text is drawn straight, so the road has to be nearly straight as well.
      if (chord < width * 0.97 || sag > fontSize * 0.3) {
        return false;
      }
      const boxes: Box[] = [];
      const half = fontSize * 0.6 + PADDING / 2;
      const count = Math.max(2, Math.ceil(width / fontSize));
      for (let i = 0; i <= count; i++) {
        const x = start.x + ((end.x - start.x) * i) / count;
        const y = start.y + ((end.y - start.y) * i) / count;
        boxes.push({ left: x - half, top: y - half, right: x + half, bottom: y + half });
      }
      if (!this.#claim(boxes)) {
        return false;
      }
      let angle = Math.atan2(end.y - start.y, end.x - start.x);
      if (Math.abs(angle) > Math.PI / 2) {
        angle += Math.PI;
      }
      const context = this.#context;
      context.save();
      try {
        context.translate((start.x + end.x) / 2, (start.y + end.y) / 2);
        context.rotate(angle);
        this.#drawText(label.text, 0, 0, label);
      } finally {
        context.restore();
      }
      return true;
    });
  }

  #placeShield(label: ShieldLabel): boolean {
    const width = this.#context.measureText(label.text).width + 6;
    const height = label.fontSize + 4;
    return this.#tryPositions(label.lines, 1, (_start, { x, y }) => {
      const left = x - width / 2;
      const top = y - height / 2;
      const box = {
        left: left - 1,
        top: top - 1,
        right: left + width + 1,
        bottom: top + height + 1,
      };
      if (!this.#claim([box])) {
        return false;
      }
      const context = this.#context;
      context.fillStyle = label.fill;
      context.fillRect(left, top, width, height);
      context.strokeStyle = label.outline;
      context.lineWidth = 1;
      context.strokeRect(left, top, width, height);
      context.fillStyle = label.color;
      context.fillText(label.text, x, y + 0.5);
      return true;
    });
  }

  /** Offers stretches of the given length, the middle of the longest line first. */
  #tryPositions(
    lines: Vertex[][],
    length: number,
    accept: (start: Vertex, middle: Vertex, end: Vertex) => boolean,
  ): boolean {
    const runs = lines
      .flatMap((line) => clipLine(line, this.#size))
      .map((run) => new Polyline(run))
      .filter((run) => run.length >= length)
      .sort((a, b) => b.length - a.length);
    let attempts = 0;
    for (const run of runs) {
      const slack = (run.length - length) / 2;
      const step = Math.max(length / 2, 12);
      for (let shift = 0; shift <= slack; shift = shift > 0 ? -shift : step - shift) {
        if (++attempts > MAX_LINE_ATTEMPTS) {
          return false;
        }
        const center = run.length / 2 + shift;
        const half = length / 2;
        if (accept(run.at(center - half), run.at(center), run.at(center + half))) {
          return true;
        }
      }
    }
    return false;
  }

  /** Reserves space, unless it is taken or leaves the tile. */
  #claim(boxes: Box[]): boolean {
    const free = boxes.every(
      (box) =>
        box.left >= 0 &&
        box.top >= 0 &&
        box.right <= this.#size &&
        box.bottom <= this.#size &&
        !this.#boxes.some(
          (other) =>
            box.left < other.right &&
            box.right > other.left &&
            box.top < other.bottom &&
            box.bottom > other.top,
        ),
    );
    if (free) {
      this.#boxes.push(...boxes);
    }
    return free;
  }

  #wrap(text: string, maxWidth: number): string[] {
    const lines: string[] = [];
    let line = "";
    for (const word of text.split(/\s+/)) {
      const longer = line ? `${line} ${word}` : word;
      if (line && this.#context.measureText(longer).width > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = longer;
      }
    }
    lines.push(line);
    return lines;
  }

  #drawText(text: string, x: number, y: number, { color, fontSize }: LabelStyle): void {
    const context = this.#context;
    context.strokeStyle = this.#halo;
    context.lineWidth = Math.max(2, fontSize / 4);
    context.strokeText(text, x, y);
    context.fillStyle = color;
    context.fillText(text, x, y);
  }
}

/** A line that can be addressed by distance from its start. */
class Polyline {
  readonly length: number;
  readonly #vertices: readonly Vertex[];
  readonly #distances: number[] = [0];

  constructor(vertices: readonly Vertex[]) {
    this.#vertices = vertices;
    let length = 0;
    for (let i = 1; i < vertices.length; i++) {
      const a = vertices[i - 1] as Vertex;
      const b = vertices[i] as Vertex;
      length += Math.hypot(b.x - a.x, b.y - a.y);
      this.#distances.push(length);
    }
    this.length = length;
  }

  at(distance: number): Vertex {
    const next = this.#distances.findIndex((d) => d >= distance);
    const end = next < 0 ? this.#vertices.length - 1 : Math.max(next, 1);
    const a = this.#vertices[end - 1] as Vertex;
    const b = this.#vertices[end] as Vertex;
    const from = this.#distances[end - 1] as number;
    const span = (this.#distances[end] as number) - from;
    const t = span > 0 ? Math.min(Math.max((distance - from) / span, 0), 1) : 0;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }
}
