import { TILE } from '../core/coords';
import { projectWorld } from '../core/projection';
import type { ObjectDef } from '../core/types';
import { carPalette } from './car-sprite';
import { makeCanvas, R, type C2D } from './draw';
import { drawSignText } from './sign-font';
import { registerProjectedSignText } from './projected-sign-text';
import type { Sprite } from './sprites';

export type IsoPoint = readonly [number, number, number];
export type GroundRect = { x: number; y: number; w: number; h: number };
export interface ProjectedItem {
  readonly sprite: Sprite;
  readonly worldX: number;
  readonly worldY: number;
  readonly depth: number;
  readonly footprint: GroundRect;
  readonly character?: boolean;
  readonly decal?: boolean;
}

const EDGE = '#39464a';

export function shadeIso(color: string, amount: number): string {
  return '#' + [1, 3, 5].map(at => Math.max(0, Math.min(255,
    Math.round(parseInt(color.slice(at, at + 2), 16) * amount))).toString(16).padStart(2, '0')).join('');
}

/** Upright height is independent of the two projected ground axes. All edges use opaque native pixels. */
export class IsoPainter {
  constructor(readonly c: C2D, readonly ox = 0, readonly oy = 0) {}
  point([x, y, z]: IsoPoint): { x: number; y: number } {
    const p = projectWorld(x, y, z);
    return { x: p.x - this.ox, y: p.y - this.oy };
  }
  dot(p: IsoPoint, color: string, w = 1, h = 1): void {
    const a = this.point(p); R(this.c, color, Math.round(a.x), Math.round(a.y), w, h);
  }
  line(a: IsoPoint, b: IsoPoint, color: string, thickness = 1): void {
    const from = this.point(a), to = this.point(b);
    let x = Math.round(from.x), y = Math.round(from.y);
    const endX = Math.round(to.x), endY = Math.round(to.y), dx = Math.abs(endX - x), dy = -Math.abs(endY - y);
    const sx = x < endX ? 1 : -1, sy = y < endY ? 1 : -1;
    let error = dx + dy;
    for (;;) {
      R(this.c, color, x, y, thickness, thickness);
      if (x === endX && y === endY) break;
      const twice = error * 2;
      if (twice >= dy) { error += dy; x += sx; }
      if (twice <= dx) { error += dx; y += sy; }
    }
  }
  face(vertices: readonly IsoPoint[], color: string, edge?: string): void {
    const points = vertices.map(p => this.point(p));
    const top = Math.floor(Math.min(...points.map(p => p.y))), bottom = Math.ceil(Math.max(...points.map(p => p.y)));
    for (let y = top; y < bottom; y++) {
      const cuts: number[] = [], sample = y + 0.5;
      for (let i = 0; i < points.length; i++) {
        const a = points[i], b = points[(i + 1) % points.length];
        if ((a.y <= sample && b.y > sample) || (b.y <= sample && a.y > sample)) cuts.push(a.x + (sample - a.y) * (b.x - a.x) / (b.y - a.y));
      }
      cuts.sort((a, b) => a - b);
      for (let i = 0; i + 1 < cuts.length; i += 2) {
        const x = Math.ceil(cuts[i]), right = Math.ceil(cuts[i + 1]);
        if (right > x) R(this.c, color, x, y, right - x, 1);
      }
    }
    if (edge) vertices.forEach((a, i) => this.line(a, vertices[(i + 1) % vertices.length], edge));
  }
  box(x: number, y: number, w: number, d: number, z: number, h: number, color: string): void {
    const u = x + w, v = y + d, top = z + h;
    this.face([[u, y, z], [u, v, z], [u, v, top], [u, y, top]], shadeIso(color, 0.70), EDGE);
    this.face([[x, v, z], [u, v, z], [u, v, top], [x, v, top]], shadeIso(color, 0.88), EDGE);
    this.face([[x, y, top], [u, y, top], [u, v, top], [x, v, top]], color, EDGE);
  }
  front(x: number, y: number, z: number, w: number, h: number, color: string, edge?: string): void {
    this.face([[x, y, z], [x + w, y, z], [x + w, y, z + h], [x, y, z + h]], color, edge);
  }
  side(x: number, y: number, z: number, d: number, h: number, color: string, edge?: string): void {
    this.face([[x, y, z], [x, y + d, z], [x, y + d, z + h], [x, y, z + h]], color, edge);
  }
  sign(text: string, x: number, y: number, z: number, w: number, color: string): void {
    const c = this.c, painter = this;
    // Glyphs remain hand-authored dots on a vertical sign plane, including their stepped baseline.
    const faceContext = new Proxy(c, {
      get(target, key) {
        if (key === 'fillRect') return (xx: number, yy: number, ww: number, hh: number) => {
          for (let i = 0; i < ww; i++) for (let j = 0; j < hh; j++) painter.dot([x + xx + i, y, z - yy - j], String(target.fillStyle));
        };
        const value = Reflect.get(target, key, target); return typeof value === 'function' ? value.bind(target) : value;
      },
      set(target, key, value) { return Reflect.set(target, key, value, target); },
    });
    registerProjectedSignText(faceContext, c, (xx, yy) => painter.point([x + xx, y, z - yy]));
    // 看板の幅に収まらない文字は小さくする（2026-12-08 のテストプレイの指摘：「しりょうかん」が看板からはみ出る）。
    drawSignText(faceContext, text, w / 2, 0, color, { maxWidth: w });
  }
}

/** Returned offsets are relative to projectWorld(0, 0), never to a flattened artwork rectangle. */
export function makeIsoSprite(w: number, d: number, height: number, paint: (p: IsoPainter) => void): Sprite {
  const ox = -Math.ceil(d) - 3, oy = -Math.ceil(height) - 3;
  const [canvas, c] = makeCanvas(Math.ceil(w + d) + 7, Math.ceil((w + d) / 2 + height) + 7);
  paint(new IsoPainter(c, ox, oy));
  return { canvas, ox, oy };
}

export function projectedItem(sprite: Sprite, x: number, y: number, w: number, h: number, character = false): ProjectedItem {
  return { sprite, worldX: x, worldY: y, depth: x + w + y + h, footprint: { x, y, w, h }, character };
}

const carCache = new Map<string, Sprite>();
export function projectedCarSprite(style: number, body: 0 | 1 = 0, direction: 1 | -1 = 1, braking = false): Sprite {
  const key = `${style}:${body}:${direction}:${braking}`;
  const old = carCache.get(key); if (old) return old;
  const palette = carPalette(style);
  const result = makeIsoSprite(32, 16, 17, p => {
    p.face([[2, 2, 0], [31, 2, 0], [31, 15, 0], [2, 15, 0]], '#26394540');
    p.box(2, 2, 28, 12, 4, 5, palette.L);
    const cabX = direction === 1 ? body ? 5 : 9 : 6, cabW = body ? 20 : 15, cabH = body ? 8 : 6;
    p.box(cabX, 3, cabW, 10, 9, cabH, palette.L);
    for (const u of [cabX + 2, cabX + Math.floor(cabW / 2) + 1]) p.front(u, 13, 10, Math.floor(cabW / 2) - 3, cabH - 2, '#6b99aa', '#405763');
    p.front(cabX + 2, 13, 10 + cabH - 3, cabW - 5, 1, '#c9e4df');
    p.side(cabX + cabW, 4, 10, 8, cabH - 2, direction === 1 ? '#83acb8' : '#507582', '#405763');
    p.line([2, 14, 5], [30, 14, 5], palette.C);
    for (const u of [7, 25]) {
      p.front(u - 3, 14, 0, 6, 6, '#303b42', EDGE); p.front(u - 1, 14, 1, 2, 3, '#a2b1b0');
      p.side(30, 3, 5, 3, 2, direction === 1 ? '#fff0bd' : braking ? '#ff7658' : '#bf5f4d');
      p.side(30, 10, 5, 3, 2, direction === 1 ? '#fff0bd' : braking ? '#ff7658' : '#bf5f4d');
    }
    const rear = direction === 1 ? 3 : 28;
    p.front(rear, 14, 6, 2, 2, braking ? '#ff7658' : '#ba5d51');
    p.front(direction === 1 ? cabX + cabW - 5 : cabX + 2, 13, 11, 2, 2, '#e9c19d');
    p.front(cabX + Math.floor(cabW / 2), 14, 8, 3, 1, '#d8dfd1');
  });
  carCache.set(key, result); return result;
}

const props = new Map<string, Sprite>();
const spatialKinds = new Set(['bench', 'bike-rack', 'planter', 'car', 'gazebo', 'slide', 'swing', 'goal', 'board', 'school-gatepost', 'vending', 'postbox', 'busstop', 'sign']);

function bush(p: IsoPainter, x: number, y: number, z: number, flower = false): void {
  p.box(x, y, 5, 4, z, 4, '#6e965b');
  p.dot([x + 1, y + 1, z + 5], '#9bb775', 3, 2);
  if (flower) p.dot([x + 3, y + 3, z + 5], '#e5b69a', 2, 2);
}

/** The mouth stays open; the net wraps a sloping roof, two sides and the rear. */
function goal(p: IsoPainter, object: ObjectDef, w: number, d: number): void {
  const facing = object.facing ?? (d > w ? 'right' : 'down');
  const alongY = facing === 'left' || facing === 'right';
  const length = (alongY ? d : w) - 4, depth = (alongY ? w : d) - 5;
  const front = depth + 2, rear = 2, height = 21, rearHeight = 16;
  const at = (u: number, v: number, z: number): IsoPoint => {
    if (facing === 'right') return [v, u + 2, z];
    if (facing === 'left') return [w - v, u + 2, z];
    if (facing === 'up') return [u + 2, d - v, z];
    return [u + 2, v, z];
  };
  const net = '#adbfaa', farNet = '#8fa592', frame = '#edeadd', rim = '#bec9b8';
  // Lines are sorted on the ground plane so an away-facing mouth cannot cover
  // the nearer back frame. No filled panel closes the opening or hides the grass.
  const lines: { a: IsoPoint; b: IsoPoint; color: string; thickness: number }[] = [];
  const line = (a: IsoPoint, b: IsoPoint, color: string, thickness = 1) => lines.push({ a, b, color, thickness });
  for (let u = 4; u < length; u += 4) {
    line(at(u, rear, 1), at(u, rear, rearHeight), farNet);
    line(at(u, rear, rearHeight), at(u, front, height), net);
  }
  for (let z = 4; z < rearHeight; z += 4) line(at(0, rear, z), at(length, rear, z), farNet);
  for (let v = rear + 4; v < front; v += 4) {
    const roof = rearHeight + (height - rearHeight) * (v - rear) / depth;
    line(at(0, v, roof), at(length, v, roof), net);
    for (const u of [0, length]) line(at(u, v, 1), at(u, v, roof), net);
  }
  for (const u of [0, length]) {
    for (let z = 4; z < rearHeight; z += 4) line(at(u, rear, z), at(u, front, z), net);
    line(at(u, rear, 0), at(u, front, 0), rim, 2);
    line(at(u, rear, 0), at(u, rear, rearHeight), rim, 2);
    line(at(u, rear, rearHeight), at(u, front, height), rim, 2);
    line(at(u, front, 0), at(u, front, height), frame, 2);
  }
  line(at(0, rear, 0), at(length, rear, 0), rim, 2);
  line(at(0, rear, rearHeight), at(length, rear, rearHeight), rim, 2);
  line(at(0, front, height), at(length, front, height), frame, 2);
  lines.sort((a, b) => a.a[0] + a.a[1] + a.b[0] + a.b[1] - b.a[0] - b.a[1] - b.b[0] - b.b[1]);
  for (const item of lines) {
    if (item.color === frame) p.line(item.a, item.b, '#758c7e', 3);
    p.line(item.a, item.b, item.color, item.thickness);
  }
}

/** Ground decals are handled by the ground pass; upright trees retain their native canopy pixels. */
export function projectedPropSprite(object: ObjectDef, legacy?: Sprite): Sprite | undefined {
  const w = object.w * TILE, d = object.h * TILE;
  if (object.kind === 'tree' || object.kind === 'lamp') {
    if (!legacy) return;
    const foot = projectWorld(w / 2, d / 2);
    return { canvas: legacy.canvas, ox: Math.round(foot.x - legacy.canvas.width / 2), oy: Math.round(foot.y - legacy.canvas.height + 1) };
  }
  if (!spatialKinds.has(object.kind)) return;
  if (object.kind === 'car') return projectedCarSprite(Number(object.style) || 0);
  const key = `${object.kind}:${object.style}:${object.facing ?? ''}:${w}:${d}`;
  const old = props.get(key); if (old) return old;
  const height = object.kind === 'gazebo' ? 45 : object.kind === 'school-gatepost' ? 29 : 32;
  const result = makeIsoSprite(w, d, height, p => {
    if (object.kind === 'bench') {
      for (const x of [4, w - 7]) for (const y of [3, d - 4]) p.box(x, y, 2, 2, 0, 9, '#67766a');
      for (const x of [4, w - 7]) p.box(x, 2, 2, 2, 8, 12, '#67766a');
      for (let y = 3; y < d - 2; y += 3) p.box(2, y, w - 4, 2, 8, 2, '#c49362');
      for (const z of [12, 17]) p.box(2, 2, w - 4, 2, z, 3, '#c49362');
    } else if (object.kind === 'bike-rack') {
      p.box(2, d - 3, w - 4, 2, 0, 2, '#7a8c88');
      for (let u = 7, n = 0; u < w - 5; u += 14, n++) {
        const color = ['#af7567', '#6e969b', '#baa06a'][n % 3];
        for (const v of [4, d - 4]) for (let a = 0; a < 24; a++) {
          const angle = a * Math.PI / 12; p.dot([u, v + Math.cos(angle) * 4, 4 + Math.sin(angle) * 4], '#435258');
        }
        p.line([u, 4, 4], [u, 7, 11], color, 2); p.line([u, 4, 4], [u, d - 4, 4], color);
        p.line([u, 7, 11], [u, d - 7, 10], color, 2); p.line([u, d - 7, 10], [u, d - 4, 4], color);
        p.line([u, 7, 11], [u, 9, 4], color); p.line([u, d - 6, 14], [u, d - 4, 4], '#435258');
        p.line([u - 2, 6, 12], [u + 2, 6, 12], '#435258', 2); p.line([u - 2, d - 6, 14], [u + 2, d - 6, 14], '#435258');
      }
    } else if (object.kind === 'planter') {
      p.box(1, 1, w - 2, d - 2, 0, 7, '#b48c65');
      p.face([[3, 3, 8], [w - 3, 3, 8], [w - 3, d - 3, 8], [3, d - 3, 8]], '#5f6343');
      for (let x = 3; x < w - 5; x += 7) for (let y = 3; y < d - 5; y += 7) bush(p, x, y, 8, (x + y) % 3 === 0);
    } else if (object.kind === 'gazebo') {
      p.box(1, 1, w - 2, d - 2, 0, 3, '#b09874');
      for (const x of [5, w - 7]) for (const y of [5, d - 7]) p.box(x, y, 3, 3, 3, 25, '#94724f');
      p.box(2, 2, w - 4, d - 4, 27, 3, '#af895e');
      const peak: IsoPoint = [w / 2, d / 2, 43];
      p.face([[0, 0, 30], [w, 0, 30], peak], '#c19c6c', EDGE);
      p.face([[0, 0, 30], [0, d, 30], peak], '#b88d60', EDGE);
      p.face([[w, 0, 30], [w, d, 30], peak], '#805f48', EDGE);
      p.face([[0, d, 30], [w, d, 30], peak], '#a57c52', EDGE);
    } else if (object.kind === 'slide') {
      const near = d / 2 + 4, far = d / 2 - 8;
      p.box(3, far - 2, 10, 18, 18, 3, '#d4b268');
      for (const x of [4, 10]) for (const y of [far - 1, near + 1]) p.box(x, y, 2, 2, 0, 19, '#93794f');
      for (const y of [far, near]) p.line([1, y, 0], [4, y, 21], '#a48b60', 2);
      for (let z = 3; z <= 19; z += 4) p.line([1 + z / 7, far, z], [1 + z / 7, near, z], '#d4c793', 2);
      p.face([[13, near, 18], [13, near, 20], [w - 3, near, 2], [w - 3, near, 0]], '#467f91', EDGE);
      p.face([[13, far, 20], [13, near, 20], [w - 3, near, 2], [w - 3, far, 2]], '#66a7b6', EDGE);
      for (const y of [far, near]) p.line([13, y, 22], [w - 3, y, 4], '#b4dad3', 2);
      for (const y of [far - 2, near + 2]) {
        for (const x of [3, 11]) p.line([x, y, 20], [x, y, 28], '#bb7655', 2);
        p.line([3, y, 28], [11, y, 28], '#bb7655', 2);
      }
    } else if (object.kind === 'swing') {
      for (const x of [4, w - 5]) {
        p.line([x, 1, 0], [x, d / 2, 29], '#607f77', 2); p.line([x, d - 2, 0], [x, d / 2, 29], '#607f77', 2);
      }
      p.line([3, d / 2, 29], [w - 4, d / 2, 29], '#ad8258', 3);
      for (const x of [w * 0.28, w * 0.64]) {
        for (const dx of [0, 7]) p.line([x + dx, d / 2, 27], [x + dx, d / 2 + 2, 8], '#b5c2b9');
        p.box(x - 1, d / 2 - 1, 10, 6, 7, 2, '#bf9364');
      }
    } else if (object.kind === 'goal') {
      goal(p, object, w, d);
    } else if (object.kind === 'school-gatepost') {
      p.box(1, 2, w - 2, d - 4, 0, 25, '#bdc4ba'); p.box(0, 1, w, d - 2, 25, 3, '#d5d8c9');
      // 学校の名前は校舎ではなく門の表札に書く（中学は「中学」、高校は「高校」。2026-12-08 のテストプレイの指摘）。
      if (object.style === 'nameplate' || object.style === 'nameplate-high') {
        p.front(2, d - 2, 4, w - 4, 21, '#eee2be', '#867450');
        p.sign(object.style === 'nameplate-high' ? '高校' : '中学', 2, d - 2, 21, w - 4, '#57492f');
      }
    } else if (object.kind === 'vending') {
      p.box(2, 3, w - 4, d - 5, 0, 25, '#c26456');
      p.front(4, d - 2, 10, w - 8, 12, '#ceded8', EDGE);
      for (const x of [5, 8, 11]) for (const z of [13, 18]) p.front(x, d - 2, z, 2, 3, x % 2 ? '#6f9b9c' : '#d9b96d');
      p.front(4, d - 2, 4, w - 8, 3, '#344b4c'); p.dot([w - 4, d - 2, 9], '#edd68e', 1, 2);
    } else if (object.kind === 'postbox') {
      p.box(w / 2 - 2, d / 2 - 2, 4, 4, 0, 12, '#857357');
      p.box(2, 3, w - 4, d - 6, 11, 13, '#ba5b50');
      p.box(1, 2, w - 2, d - 4, 24, 2, '#d27864');
      p.front(4, d - 3, 19, w - 8, 2, '#543b36');
      p.front(5, d - 3, 14, w - 10, 3, '#eadac0');
      p.side(w - 2, 6, 14, d - 12, 5, '#9a4b42');
    } else {
      const board = object.kind === 'board', top = board ? 27 : 29;
      for (const x of board ? [4, w - 6] : [w / 2 - 1]) p.box(x, d / 2 - 1, 2, 2, 0, top - 8, '#857357');
      const left = board ? 1 : Math.max(2, w / 2 - 6), width = board ? w - 2 : Math.min(12, w - 3);
      p.box(left, d / 2 - 2, width, 3, top - 13, 13, board ? '#748f77' : '#e3dfba');
      if (board) for (let x = left + 3; x < left + width - 5; x += 8) { p.front(x, d / 2 + 1, top - 10, 5, 8, '#e9d8b2'); p.front(x + 1, d / 2 + 1, top - 7, 3, 1, '#8a8068'); }
      else { p.front(left + 2, d / 2 + 1, top - 5, width - 4, 2, object.kind === 'busstop' ? '#b67959' : '#688981'); p.front(left + 3, d / 2 + 1, top - 9, width - 6, 1, '#69888a'); }
    }
  });
  props.set(key, result); return result;
}
