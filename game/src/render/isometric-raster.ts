import { projectWorld, type Point } from '../core/projection';
import { R, type C2D } from './draw';

/** Solid one-pixel scanlines avoid Canvas path anti-aliasing on the pixel-art edges. */
export function pixelPolygon(c: C2D, points: readonly Point[], color: string): void {
  const top = Math.floor(Math.min(...points.map(p => p.y)));
  const bottom = Math.ceil(Math.max(...points.map(p => p.y)));
  for (let y = top; y < bottom; y++) {
    const cuts: number[] = [];
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length], sample = y + 0.5;
      if ((a.y <= sample && b.y > sample) || (b.y <= sample && a.y > sample)) cuts.push(a.x + (sample - a.y) * (b.x - a.x) / (b.y - a.y));
    }
    cuts.sort((a,b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i += 2) {
      const x = Math.ceil(cuts[i]), end = Math.ceil(cuts[i + 1]);
      if (end > x) R(c, color, x, y, end - x, 1);
    }
  }
}

export function pixelLine(c: C2D, a: Point, b: Point, color: string): void {
  let x = Math.round(a.x), y = Math.round(a.y);
  const endX = Math.round(b.x), endY = Math.round(b.y);
  const dx = Math.abs(endX-x), dy = -Math.abs(endY-y), sx = x < endX ? 1 : -1, sy = y < endY ? 1 : -1;
  let error = dx + dy;
  while (true) {
    R(c, color, x, y, 1, 1);
    if (x === endX && y === endY) break;
    const twice = error * 2;
    if (twice >= dy) { error += dy; x += sx; }
    if (twice <= dx) { error += dx; y += sy; }
  }
}

export function groundQuad(c: C2D, x: number, y: number, w: number, h: number, color: string, z = 0): void {
  pixelPolygon(c, [projectWorld(x,y,z),projectWorld(x+w,y,z),projectWorld(x+w,y+h,z),projectWorld(x,y+h,z)], color);
}
