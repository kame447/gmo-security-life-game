import { TILE } from '../../core/coords';
import type { ObjectDef } from '../../core/types';
import { shadeIso, type IsoPoint } from '../isometric-props';
import { furniturePart, orientedFootprint, type FurnitureArtPart } from './isometric-common';

const descending = (o: ObjectDef) => o.style?.startsWith('stairs-down') === true;
const sideways = (o: ObjectDef) => o.facing === 'left' || o.facing === 'right';
const runLength = (o: ObjectDef) => (sideways(o) ? o.w : o.h) * TILE;
const stepCount = (o: ObjectDef) => Math.max(3, Math.floor(runLength(o) / 6));
/**
 * 学校の廊下の上り階段（2026-12-08 のテストプレイの指摘）。下り階段と同じく壁のくぼみの中の暗い開口部として描き、
 * その中に奥ほど明るい段を見せる。段が床から壁の上までせり上がるブロックにはしない。
 */
const schoolAscending = (o: ObjectDef) => !descending(o) && !sideways(o) &&
  !(o.style?.endsWith('-home') || (o.w === 1 && o.h === 2)) && o.style?.startsWith('stairs-up') === true;
const rise = (o: ObjectDef) => descending(o) || schoolAscending(o) ? 1.5 : 2;
const stepZ = (o: ObjectDef, n: number) => (descending(o) ? -1 : 1) * (n + 1) * rise(o);
/** 自宅の上り階段の奥に描く、2階へ続く開口部の上端の高さ（室内の壁の高さに近い）。 */
const STAIRWELL_TOP = 32;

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
  const tread = home ? '#c9a27a' : '#c6ceca';
  const riser = home ? '#ad8664' : '#a5b2af';
  const edge = home ? '#d4b38d' : '#d4dad5';
  const rail = home ? '#80634c' : '#607775';
  const headroom = home && !down ? Math.max(count * rise(o) + 13, STAIRWELL_TOP + 2) : count * rise(o) + 13;
  const surface = furniturePart(o, p => {
    const indices = Array.from({ length: count }, (_, n) => n);
    // Draw in world-depth order, not in ascent order: southern stair flights face the opposite way.
    if (p.facing === 'down' || p.facing === 'right') indices.reverse();
    if (schoolAscending(o)) {
      p.top(0, 0, w, d, 0, '#899794');
      p.top(2, 1, w - 4, d - 2, .1, '#4e6062');
      // 段は手前（低い）から奥（高い）へ。奥ほど明るくし、上の階へ続いて見えるようにする。
      for (const n of indices) {
        const z = stepZ(o, n), y = d - (n + 1) * pitch;
        const top = Math.max(1, y), bottom = Math.min(d - 1, y + pitch);
        const light = .58 + .30 * n / count;
        p.top(2, top, w - 4, bottom - top, z, shadeIso(tread, light));
        p.line([2, bottom, z], [w - 2, bottom, z], shadeIso(riser, light));
      }
      p.line([1, d - 1, 1], [w - 1, d - 1, 1], edge);
    } else if (down) {
      p.top(0, 0, w, d, 0, home ? '#8e755d' : '#899794');
      p.top(2, 1, w - 4, d - 2, .1, home ? '#604c3d' : '#4e6062');
      // A lowered plane projects toward the foreground. Clip it to the opening's
      // footprint so a descending tread never paints over the surrounding floor.
      const shiftX = p.facing === 'down' || p.facing === 'left' ? 1 : -1;
      const shiftY = p.facing === 'down' || p.facing === 'right' ? 1 : -1;
      for (const n of indices) {
        const drop = -stepZ(o, n), a = Math.max(2, 2 + shiftX * drop), b = Math.min(w - 2, w - 2 + shiftX * drop);
        const y = d - (n + 1) * pitch + shiftY * drop;
        const top = Math.max(1, y), bottom = Math.min(d - 1, y + pitch);
        if (b <= a || bottom <= top) continue;
        const light = .88 - .30 * n / count;
        p.top(a, top, b - a, bottom - top, .2, shadeIso(tread, light));
        p.line([a, bottom, .3], [b, bottom, .3], shadeIso(riser, light));
      }
      p.line([1, d - 1, 1], [w - 1, d - 1, 1], edge);
    } else {
      // The flight is one solid stepped profile. Drawing separate boxes would
      // outline every tread all the way down to the floor, like stacked bricks.
      const sideX = p.facing === 'down' || p.facing === 'left' ? w - 1 : 1;
      const sideColor = shadeIso(riser, .94);
      const profile: IsoPoint[] = [[sideX, 0, 0], [sideX, 0, stepZ(o, count - 1)]];
      for (let n = count - 1; n >= 0; n--) {
        const y = d - n * pitch;
        profile.push([sideX, y, stepZ(o, n)]);
        if (n > 0) profile.push([sideX, y, stepZ(o, n - 1)]);
      }
      profile.push([sideX, d, 0]);
      p.face(profile, sideColor);
      // A continuous stringer follows the flight; there are no vertical
      // seams on its side. Keep the tread silhouette above the stringer.
      const upper = stepZ(o, count - 1) - rise(o);
      p.face([[sideX, 0, upper], [sideX, d, 1],
        [sideX, d, 0], [sideX, 0, Math.max(0, upper - 2)]], shadeIso(sideColor, .86));
      if (p.facing === 'up' || p.facing === 'left') {
        p.face([[1, 0, 0], [w - 1, 0, 0], [w - 1, 0, stepZ(o, count - 1)],
          [1, 0, stepZ(o, count - 1)]], shadeIso(riser, .91));
      }
      const rearView = p.facing === 'up' || p.facing === 'left';
      if (home) {
        // 自宅の上り階段は最上段（描画上の奥の端 y=0）で壁に突き当たる。最上段の先の壁に2階へ続く暗い開口部を描き、
        // 段が壁の途中で途切れて見えないようにする（2026-12-08 のテストプレイの指摘）。
        const top = stepZ(o, count - 1);
        p.face([[1, 0, top], [w - 1, 0, top], [w - 1, 0, STAIRWELL_TOP], [1, 0, STAIRWELL_TOP]], '#3b2f27');
        // 開口部の奥へ続く段を、上ほど暗く2段だけ見せる。
        for (let k = 1; k <= 2; k++) {
          const z = top + k * 6;
          p.line([2, 0, z], [w - 2, 0, z], shadeIso(tread, .62 - k * .14));
        }
        // 開口部の枠。
        p.line([1, 0, top], [1, 0, STAIRWELL_TOP], edge);
        p.line([w - 1, 0, top], [w - 1, 0, STAIRWELL_TOP], edge);
        p.line([1, 0, STAIRWELL_TOP], [w - 1, 0, STAIRWELL_TOP], edge);
      }
      for (const n of indices) {
        const y = d - (n + 1) * pitch, z = stepZ(o, n), front = y + pitch;
        p.top(1, y, w - 2, pitch, z, shadeIso(tread, rearView && n % 2 === 1 ? .96 : 1));
        if (p.facing === 'down' || p.facing === 'right') {
          const low = n === 0 ? 0 : stepZ(o, n - 1);
          p.face([[1, front, low], [w - 1, front, low], [w - 1, front, z], [1, front, z]], riser);
        }
        // A soft nosing highlight is the only seam across the walking surface.
        p.line([2, front, z], [w - 2, front, z], rearView ? shadeIso(tread, .85) : edge);
      }
    }
  }, { height: headroom, depth: 0 });
  const rails = [1, w - 2].map(x => furniturePart(o, p => {
    // Leave the approach open; side rails guard the upper part of the flight.
    const ys = [1, Math.round(d / 2), d - 4];
    const z = (y: number) => down ? 0 : stepZ(o, Math.min(count - 1, Math.floor((d - y) / pitch)));
    for (const y of ys) p.line([x, y, z(y)], [x, y, z(y) + 8], rail);
    for (let i = 1; i < ys.length; i++) p.line([x, ys[i - 1], z(ys[i - 1]) + 8], [x, ys[i], z(ys[i]) + 8], rail, 2);
  }, { height: headroom, footprint: orientedFootprint(o, { x, y: 1, w: 2, h: d - 4 }) }));
  return [surface, ...rails];
}
