import { TILE } from '../../core/coords';
import type { ObjectDef } from '../../core/types';
import { shadeIso } from '../isometric-props';
import { furniturePart, orientedFootprint, type FurnitureArtPart } from './isometric-common';

const descending = (o: ObjectDef) => o.style?.startsWith('stairs-down') === true;
const sideways = (o: ObjectDef) => o.facing === 'left' || o.facing === 'right';
const runLength = (o: ObjectDef) => (sideways(o) ? o.w : o.h) * TILE;
const stepCount = (o: ObjectDef) => Math.max(3, Math.floor(runLength(o) / 6));
const rise = (o: ObjectDef) => descending(o) ? 1.5 : 2;
const stepZ = (o: ObjectDef, n: number) => (descending(o) ? -1 : 1) * (n + 1) * rise(o);

/** The floor-transition tile stays at the far end; only the rendered feet follow the treads. */
export function stairHeightAt(o: ObjectDef, x: number, y: number): number {
  const u = x - o.x * TILE, v = y - o.y * TILE, w = o.w * TILE, h = o.h * TILE;
  if (u < 0 || v < 0 || u >= w || v >= h) return 0;
  const d = runLength(o), count = stepCount(o);
  const localY = o.facing === 'up' ? h - v : o.facing === 'left' ? w - u : o.facing === 'right' ? u : v;
  return stepZ(o, Math.min(count - 1, Math.max(0, Math.floor((d - localY) * count / d))));
}

/** Stair flights face the corridor, while a descending flight is a recessed opening, never a raised block. */
export function stairParts(o: ObjectDef): FurnitureArtPart[] {
  const d = runLength(o), w = (sideways(o) ? o.h : o.w) * TILE;
  const count = stepCount(o), pitch = d / count, down = descending(o), home = o.style?.endsWith('-home') || (o.w === 1 && o.h === 2);
  const tread = home ? '#bd9672' : '#bac3bf', edge = home ? '#ead0a8' : '#e1e6db';
  const rail = home ? '#80634c' : '#607775', headroom = count * rise(o) + 13;
  const surface = furniturePart(o, p => {
    const indices = Array.from({ length: count }, (_, n) => n);
    // Draw in world-depth order, not in ascent order: southern stair flights face the opposite way.
    if (p.facing === 'down' || p.facing === 'right') indices.reverse();
    if (down) {
      p.top(0, 0, w, d, 0, '#495657', '#374344');
      p.top(2, 1, w - 4, d - 2, .1, '#26383c');
      // A lowered plane projects toward the foreground. Clip it to the opening's
      // footprint so a descending tread never paints over the surrounding floor.
      const shiftX = p.facing === 'down' || p.facing === 'left' ? 1 : -1;
      const shiftY = p.facing === 'down' || p.facing === 'right' ? 1 : -1;
      for (const n of indices) {
        const drop = -stepZ(o, n), a = Math.max(2, 2 + shiftX * drop), b = Math.min(w - 2, w - 2 + shiftX * drop);
        const y = d - (n + 1) * pitch + shiftY * drop;
        const top = Math.max(1, y), bottom = Math.min(d - 1, y + pitch - 1);
        if (b <= a || bottom <= top) continue;
        p.top(a, top, b - a, bottom - top, .2, shadeIso(tread, .83 - .38 * n / count));
        p.line([a, bottom, .3], [b, bottom, .3], shadeIso(edge, .7 - .28 * n / count));
      }
      p.line([1, d - 1, 1], [w - 1, d - 1, 1], edge);
    } else {
      for (const n of indices) {
        const y = d - (n + 1) * pitch, z = stepZ(o, n);
        p.box(1, y, w - 2, pitch, 0, z, tread);
        p.line([2, y + pitch - 1, z], [w - 2, y + pitch - 1, z], edge);
      }
    }
  }, { height: headroom, depth: 0 });
  const rails = [1, w - 2].map(x => furniturePart(o, p => {
    // Leave the approach open; side rails guard the upper part of the flight.
    const ys = [1, Math.round(d / 2), d - 4];
    const z = (y: number) => down ? 0 : stepZ(o, Math.min(count - 1, Math.floor((d - y) / pitch)));
    for (const y of ys) p.box(x, y, 1, 1, z(y), 8, rail);
    for (let i = 1; i < ys.length; i++) p.line([x, ys[i - 1], z(ys[i - 1]) + 8], [x, ys[i], z(ys[i]) + 8], rail, 2);
  }, { height: headroom, footprint: orientedFootprint(o, { x, y: 1, w: 2, h: d - 4 }) }));
  return [surface, ...rails];
}
