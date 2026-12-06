import { R, type C2D } from '../draw';
import type { WallMaterial } from './designs';

type Point = readonly [number, number];
const EDGE = '#39464a';

export interface BuildingPerspective {
  readonly frontage: number;
  readonly height: number;
  readonly depth: number;
  readonly rise: number;
}

/** A ground-level doorway stays fixed while the rear edge recedes up and right. */
export function buildingPerspective(w: number, h: number, doorCenter: number, doorWidth: number): BuildingPerspective {
  const room = Math.min(w - 64, w - doorCenter - doorWidth / 2 - 10);
  const depth = Math.max(0, Math.min(Math.round(w * 0.22), 42, Math.floor(room)));
  const rise = Math.min(Math.ceil(depth / 2), Math.floor(h / 5));
  return { frontage: w - depth, height: h - rise, depth, rise };
}

/** Offset drawing commands on the native pixel grid; never resample a completed facade. */
export function raisedFacadeContext(context: C2D, rise: number): C2D {
  return new Proxy(context, {
    get(target, key) {
      if (key === 'fillRect') return (x: number, y: number, w: number, h: number) => {
        target.fillRect(Math.round(x), Math.round(y) + rise, Math.round(w), Math.round(h));
      };
      const value = Reflect.get(target, key, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
    set(target, key, value) { return Reflect.set(target, key, value, target); },
  });
}

function shade(color: string, amount: number): string {
  const channels = [1, 3, 5].map(start => Math.round(parseInt(color.slice(start, start + 2), 16) * amount));
  return `#${channels.map(value => Math.max(0, Math.min(255, value)).toString(16).padStart(2, '0')).join('')}`;
}

/** Scanline-filled planes keep diagonal edges as single, opaque pixel steps. */
function plane(c: C2D, points: readonly Point[], color: string): void {
  const top = Math.floor(Math.min(...points.map(point => point[1])));
  const bottom = Math.ceil(Math.max(...points.map(point => point[1])));
  for (let y = top; y < bottom; y++) {
    const cuts: number[] = [];
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length], sample = y + 0.5;
      if ((a[1] <= sample && b[1] > sample) || (b[1] <= sample && a[1] > sample)) {
        cuts.push(a[0] + (sample - a[1]) * (b[0] - a[0]) / (b[1] - a[1]));
      }
    }
    cuts.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i += 2) {
      const x = Math.ceil(cuts[i]), right = Math.ceil(cuts[i + 1]);
      if (right > x) R(c, color, x, y, right - x, 1);
    }
  }
}

function line(c: C2D, a: Point, b: Point, color: string): void {
  let x = Math.round(a[0]), y = Math.round(a[1]);
  const endX = Math.round(b[0]), endY = Math.round(b[1]);
  const dx = Math.abs(endX - x), dy = -Math.abs(endY - y);
  const stepX = x < endX ? 1 : -1, stepY = y < endY ? 1 : -1;
  let error = dx + dy;
  while (true) {
    R(c, color, x, y, 1, 1);
    if (x === endX && y === endY) break;
    const twice = error * 2;
    if (twice >= dy) { error += dy; x += stepX; }
    if (twice <= dx) { error += dx; y += stepY; }
  }
}

export interface ObliqueShell {
  /** Front roof skyline, before the whole facade is lowered by perspective.rise. */
  readonly roofline: readonly Point[];
  readonly eave: number;
  readonly wall: string;
  readonly roof: string;
  readonly material: WallMaterial;
  readonly floors: number;
}

/** The wall, roof and footing are separate connected planes, not a shadow on a flat facade. */
export function drawObliqueShell(c: C2D, p: BuildingPerspective, shell: ObliqueShell): void {
  if (!p.depth || !p.rise) return;
  const x = p.frontage - 5, backX = x + p.depth;
  const top = shell.eave + p.rise, bottom = p.height + p.rise - 1;
  const side = shade(shell.wall, 0.74), band = shade(shell.wall, 0.61);
  plane(c, [[7, bottom - 4], [x + 3, bottom], [backX + 3, bottom - p.rise + 4], [backX, bottom - p.rise - 3]], '#263b3a32');
  plane(c, [[x, top], [backX, top - p.rise], [backX, bottom - p.rise], [x, bottom]], side);
  line(c, [backX, top - p.rise], [backX, bottom - p.rise], EDGE);
  line(c, [x, bottom - 2], [backX, bottom - p.rise - 2], band);
  line(c, [x, bottom], [backX, bottom - p.rise], EDGE);

  const step = shell.material === 'timber' ? 6 : shell.material === 'brick' ? 7 : 10;
  if (shell.material !== 'plaster') for (let y = top + step; y < bottom - 4; y += step) {
    line(c, [x, y], [backX - 1, y - p.rise], '#f2ddbd2b');
    if (shell.material !== 'timber') {
      const offset = Math.floor((y - top) / step) % 2 ? 4 : 9;
      for (let at = offset; at < p.depth - 2; at += 11) {
        const yy = y - Math.round(p.rise * at / p.depth);
        R(c, '#f2ddbd2b', x + at, yy - step + 1, 1, step - 1);
      }
    }
  }
  const floorHeight = (bottom - top) / shell.floors;
  for (let floor = 0; floor < shell.floors; floor++) {
    const y = Math.round(top + floor * floorHeight);
    if (floor) line(c, [x, y], [backX - 1, y - p.rise], band);
    const windowH = Math.min(15, Math.floor(floorHeight - 13));
    if (p.depth < 11 || windowH < 6) continue;
    const start = Math.max(4, Math.floor(p.depth * 0.24)), end = Math.max(start + 4, p.depth - 6);
    const a = x + start, b = x + end, aRise = Math.round(p.rise * start / p.depth), bRise = Math.round(p.rise * end / p.depth);
    const windowY = y + Math.max(6, Math.floor((floorHeight - windowH) / 2));
    plane(c, [[a, windowY - aRise], [b, windowY - bRise], [b, windowY + windowH - bRise], [a, windowY + windowH - aRise]], '#425f68');
    plane(c, [[a + 1, windowY + 2 - aRise], [b - 1, windowY + 2 - bRise], [b - 1, windowY + windowH - 2 - bRise], [a + 1, windowY + windowH - 2 - aRise]], '#83a9b3');
    line(c, [a, windowY + windowH - aRise], [b, windowY + windowH - bRise], '#d3d1b8');
    if (end - start > 10) R(c, '#b8cfc8', x + Math.round((start + end) / 2), windowY - Math.round((aRise + bRise) / 2), 1, windowH);
  }

  // Flat, shed and barrel roofs also have a solid end face. Without it the top
  // plane would float above the side wall with a triangular patch of sky below.
  const end = shell.roofline[shell.roofline.length - 1];
  if (end[1] < shell.eave) {
    const nearTop: Point = [end[0], end[1] + p.rise], farTop: Point = [end[0] + p.depth, end[1]];
    const nearBottom: Point = [end[0], shell.eave + p.rise], farBottom: Point = [end[0] + p.depth, shell.eave];
    plane(c, [nearTop, farTop, farBottom, nearBottom], shade(shell.roof, 0.8));
    line(c, farTop, farBottom, EDGE);
    line(c, nearBottom, farBottom, EDGE);
    for (let y = end[1] + 6; y < shell.eave - 1; y += 7) line(c, [end[0], y + p.rise], [end[0] + p.depth, y], '#dce0cd30');
  }

  for (let i = 0; i < shell.roofline.length - 1; i++) {
    const a = shell.roofline[i], b = shell.roofline[i + 1];
    const nearA: Point = [a[0], a[1] + p.rise], nearB: Point = [b[0], b[1] + p.rise];
    const farA: Point = [a[0] + p.depth, a[1]], farB: Point = [b[0] + p.depth, b[1]];
    const color = b[1] > a[1] ? shade(shell.roof, 0.86) : shell.roof;
    plane(c, [nearA, nearB, farB, farA], color);
    line(c, farA, farB, EDGE);
    line(c, nearB, farB, EDGE);
    const span = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
    for (let d = 8; d < span - 4; d += 8) {
      const amount = d / span;
      const at: Point = [Math.round(a[0] + (b[0] - a[0]) * amount), Math.round(a[1] + (b[1] - a[1]) * amount) + p.rise];
      line(c, at, [at[0] + p.depth, at[1] - p.rise], '#e2e4ce38');
    }
    line(c, [nearA[0] + 1, nearA[1]], [farA[0] + 1, farA[1]], '#d6dac378');
  }
  line(c, [x, top + 2], [x, bottom - 1], '#f0e6c8');
}
