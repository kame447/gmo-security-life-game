import { IsoPainter, makeIsoSprite, type IsoPoint, type ProjectedItem } from '../render/isometric-props';
import type { C2D } from '../render/draw';
import type { Sprite } from '../render/sprites';
import { lineFootY, type TownRailLayout } from '../world/rail-layout';
import { CAR_COUNT, CAR_GAP, CAR_LENGTH, CAR_DOOR_CENTERS, DOOR_STEPS } from './car';
import { crossingVisual } from './crossing-render';
import type { Crossing, CrossingState } from './crossings';
import type { TrainFrame } from './service';

// A rail tile is 16px deep. The body overhangs the near rail by two pixels;
// the wheel plane stays on that rail instead of sharing the outside wall.
const DEPTH = 16;
const WHEEL_PLANE = DEPTH - 3;
const trainArt = new Map<string, Sprite>(), gateArt = new Map<string, Sprite>();

/** Clip geometry in world X before projection so a train cannot paint beyond its actual track strip. */
class TrackPainter extends IsoPainter {
  constructor(p: IsoPainter, private readonly first: number, private readonly last: number) { super(p.c, p.ox, p.oy); }
  override face(vertices: readonly IsoPoint[], color: string, edge?: string): void {
    let clipped = [...vertices];
    for (const [boundary, sign] of [[this.first, 1], [this.last, -1]]) {
      const output: IsoPoint[] = [];
      for (let i = 0; i < clipped.length; i++) {
        const a = clipped[i], b = clipped[(i + 1) % clipped.length];
        const ain = (a[0] - boundary) * sign >= 0, bin = (b[0] - boundary) * sign >= 0;
        if (ain) output.push(a);
        if (ain !== bin) {
          const t = (boundary - a[0]) / (b[0] - a[0]);
          output.push([boundary, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
        }
      }
      clipped = output;
    }
    if (clipped.length >= 3) super.face(clipped, color, edge);
  }
  override line(a: IsoPoint, b: IsoPoint, color: string, thickness = 1): void {
    if (Math.max(a[0], b[0]) < this.first || Math.min(a[0], b[0]) > this.last) return;
    const dx = b[0] - a[0];
    const at = (t: number): IsoPoint => [a[0] + dx * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const range = dx ? [(this.first - a[0]) / dx, (this.last - a[0]) / dx].sort((x, y) => x - y) : [0, 1];
    super.line(at(Math.max(0, range[0])), at(Math.min(1, range[1])), color, thickness);
  }
  override dot(point: IsoPoint, color: string, w = 1, h = 1): void {
    if (point[0] >= this.first && point[0] <= this.last) super.dot(point, color, w, h);
  }
}

function trimCache(cache: Map<string, Sprite>, maximum: number): void {
  while (cache.size > maximum) cache.delete(cache.keys().next().value!);
}

function carriage(heading: 'left' | 'right', index: number, open: number, from: number, to: number): Sprite {
  const step = Math.max(0, Math.min(DOOR_STEPS, Math.round(open * DOOR_STEPS)));
  const key = `${heading}:${index}:${step}:${from}:${to}`, old = trainArt.get(key); if (old) return old;
  const sprite = makeIsoSprite(CAR_LENGTH + CAR_GAP, DEPTH, 39, basic => {
    const p = new TrackPainter(basic, from, to), right = CAR_LENGTH - 1;
    p.box(1, 1, CAR_LENGTH - 2, DEPTH - 2, 4, 28, '#e0e9e9');
    p.box(1, 1, CAR_LENGTH - 2, DEPTH - 2, 32, 2, '#b7c9ca');
    for (const x of [8, 38]) p.box(x, 4, 17, 5, 34, 3, '#d6e0db');
    p.front(1, DEPTH - 1, 10, CAR_LENGTH - 2, 3, '#327fa5');
    p.front(1, DEPTH - 1, 13, CAR_LENGTH - 2, 1, '#e0b755');
    p.front(1, DEPTH - 1, 4, CAR_LENGTH - 2, 3, '#4b5b63');
    for (const x of [3, 26, 34, 56]) {
      p.front(x, DEPTH - 1, 18, 5, 10, '#315368', '#374851');
      p.front(x, DEPTH - 1, 25, 5, 2, '#8bafb8');
    }
    for (const center of CAR_DOOR_CENTERS) {
      const x = center - 7, gap = Math.round(12 * step / DOOR_STEPS), half = (14 - gap) / 2;
      p.front(x - 1, DEPTH - 1, 4, 16, 26, '#46565d');
      p.front(x, DEPTH - 1, 5, 14, 24, '#293c49');
      for (const [dx, width] of [[0, Math.ceil(half)], [14 - Math.floor(half), Math.floor(half)]]) {
        if (width < 1) continue;
        p.front(x + dx, DEPTH - 1, 5, width, 24, '#cad6d6');
        if (width >= 4) p.front(x + dx + 1, DEPTH - 1, 18, width - 2, 8, '#547c91');
      }
      p.front(x, DEPTH - 1, 4, 14, 1, '#a5b8b4');
    }
    for (const x of [6, 45]) { p.front(x, WHEEL_PLANE, 0, 12, 4, '#293942'); p.front(x + 2, WHEEL_PLANE, 1, 8, 1, '#80908d'); }
    const front = heading === 'right' ? index === CAR_COUNT - 1 : index === 0;
    if (front) {
      const x = heading === 'right' ? 54 : 2;
      p.front(x, DEPTH - 1, 18, 7, 11, '#335b70', '#374851');
      p.front(x + (heading === 'right' ? 4 : 0), DEPTH - 1, 8, 3, 2, '#ffe3a0');
    }
    if (index === CAR_COUNT - 1) {
      p.side(right, 3, 18, DEPTH - 6, 10, '#416d83', '#374851');
      for (const v of [3, DEPTH - 5]) p.side(right, v, 8, 2, 2, heading === 'right' ? '#ffe3a0' : '#d86c5b');
    } else p.box(CAR_LENGTH - 1, 4, CAR_GAP + 1, DEPTH - 8, 8, 15, '#596b72');
  });
  trainArt.set(key, sprite); trimCache(trainArt, 128); return sprite;
}

/** Each carriage keeps the existing switch centreline and schedule; only its visible planes change. */
export function projectedTrainParts(frame: TrainFrame, layout?: TownRailLayout, doorOpen = 0): readonly ProjectedItem[] {
  const result: ProjectedItem[] = [], x = Math.round(frame.x);
  for (let index = 0; index < CAR_COUNT; index++) {
    const worldX = x + index * (CAR_LENGTH + CAR_GAP), width = CAR_LENGTH + (index < CAR_COUNT - 1 ? CAR_GAP : 0);
    const first = Math.max(0, frame.strip.left - worldX), last = Math.min(width, frame.strip.right - worldX);
    if (last <= first) continue;
    const footY = layout ? lineFootY(layout, frame.direction, worldX + CAR_LENGTH / 2) : frame.footY;
    const worldY = Math.round(footY) - DEPTH;
    result.push({ sprite: carriage(frame.heading, index, doorOpen, first, last), worldX, worldY,
      depth: worldX + last + worldY + DEPTH,
      footprint: { x: worldX + first, y: worldY, w: last - first, h: DEPTH } });
  }
  return result;
}

export function drawProjectedCrossingStopLines(c: C2D, crossing: Crossing): void {
  const p = new IsoPainter(c), left = crossing.left + 2, right = crossing.right - 2;
  for (const y of [crossing.northWaitY + 1, crossing.southWaitY - 2]) {
    p.face([[left, y - 1, 0], [right, y - 1, 0], [right, y + 3, 0], [left, y + 3, 0]], '#58716a');
    p.face([[left, y, 0], [right, y, 0], [right, y + 2, 0], [left, y + 2, 0]], '#f2ecd5');
  }
}

/** Four poles stand at the same real ground addresses; arms turn from world Z into world X. */
export function projectedCrossingGates(crossing: Crossing, state: CrossingState, time: number, reduced: boolean): readonly ProjectedItem[] {
  const result: ProjectedItem[] = [], visual = crossingVisual(state, time, reduced);
  const length = Math.ceil((crossing.right - crossing.left) / 2) + 5, pose = Math.round(visual.armDown * 48);
  for (const y of [crossing.northGateY, crossing.southGateY]) for (const [x, sign] of [[crossing.left - 4, 1], [crossing.right + 4, -1]]) {
    const key = `${length}:${sign}:${pose}:${visual.lamps.join(':')}`;
    const u = sign > 0 ? 5 : length + 5, v = 4;
    let sprite = gateArt.get(key);
    if (!sprite) {
      sprite = makeIsoSprite(length + 12, 9, length + 23, p => {
        p.box(u - 2, v - 2, 5, 5, 0, 2, '#a9b5a4');
        p.box(u - 1, v - 1, 3, 3, 2, 17, '#536d67');
        for (let z = 3; z < 16; z += 6) p.front(u - 1, v + 2, z, 3, 3, '#ebcb6c');
        p.box(u - 4, v - 1, 10, 3, 17, 5, '#405954');
        for (let n = 0; n < 2; n++) p.front(u - 3 + n * 5, v + 2, 18, 3, 3, visual.lamps[n] ? '#ef775b' : '#4a5957');
        const angle = (1 - pose / 48) * Math.PI / 2;
        const at = (n: number): IsoPoint => [u + sign * Math.cos(angle) * n, v, 8 + Math.sin(angle) * n];
        p.line(at(0), at(length), '#3e5555', 3);
        for (let n = 0; n <= length; n++) p.dot(at(n), Math.floor(n / 5) % 2 ? '#405855' : '#ebcb6c', 2, 2);
        p.dot([u, v, 9], '#e8e1be', 3, 3);
      });
      gateArt.set(key, sprite); trimCache(gateArt, 96);
    }
    result.push({ sprite, worldX: x - u, worldY: y - v, depth: x + y + 4,
      footprint: { x: x - 2, y: y - 2, w: 5, h: 5 } });
  }
  return result;
}
