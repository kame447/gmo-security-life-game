import type { PixelPoint } from './types';

export interface NativePixel extends PixelPoint { color: string }

/** Integer-only drawing surface. No rotated image, interpolation or antialiased paths. */
export class PixelArt {
  private readonly cells = new Map<string, NativePixel>();
  dot(x: number, y: number, color: string): void {
    const xx = Math.round(x), yy = Math.round(y);
    this.cells.set(`${xx},${yy}`, { x: xx, y: yy, color });
  }
  rect(x: number, y: number, w: number, h: number, color: string): void {
    const xx = Math.round(x), yy = Math.round(y);
    for (let j = 0; j < Math.round(h); j++) for (let i = 0; i < Math.round(w); i++) this.dot(xx + i, yy + j, color);
  }
  line(a: PixelPoint, b: PixelPoint, color: string, width = 1): void {
    let x = Math.round(a.x), y = Math.round(a.y);
    const x1 = Math.round(b.x), y1 = Math.round(b.y), dx = Math.abs(x1 - x), dy = -Math.abs(y1 - y);
    const sx = x < x1 ? 1 : -1, sy = y < y1 ? 1 : -1;
    let error = dx + dy;
    for (;;) {
      this.rect(x - Math.floor(width / 2), y - Math.floor(width / 2), width, width, color);
      if (x === x1 && y === y1) break;
      const e = 2 * error;
      if (e >= dy) { error += dy; x += sx; }
      if (e <= dx) { error += dx; y += sy; }
    }
  }
  polygon(points: readonly PixelPoint[], color: string, edge?: string): void {
    const p = points.map(v => ({ x: Math.round(v.x), y: Math.round(v.y) }));
    const top = Math.min(...p.map(v => v.y)), bottom = Math.max(...p.map(v => v.y));
    for (let y = top; y <= bottom; y++) {
      const crossings: number[] = [];
      for (let i = 0; i < p.length; i++) {
        const a = p[i], b = p[(i + 1) % p.length];
        if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) crossings.push(a.x + (y - a.y) * (b.x - a.x) / (b.y - a.y));
      }
      crossings.sort((a, b) => a - b);
      for (let i = 0; i + 1 < crossings.length; i += 2) this.rect(Math.ceil(crossings[i]), y, Math.floor(crossings[i + 1]) - Math.ceil(crossings[i]) + 1, 1, color);
    }
    for (let i = 0; i < p.length; i++) this.line(p[i], p[(i + 1) % p.length], edge ?? color);
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, color: string): void {
    for (let y = Math.ceil(cy - ry); y <= Math.floor(cy + ry); y++) {
      const d = (y - cy) / ry, width = rx * Math.sqrt(Math.max(0, 1 - d * d));
      this.rect(Math.ceil(cx - width), y, Math.floor(cx + width) - Math.ceil(cx - width) + 1, 1, color);
    }
  }
  all(): NativePixel[] { return [...this.cells.values()].sort((a, b) => a.y - b.y || a.x - b.x); }
}

export function tint(hex: string, factor: number): string {
  const n = Number.parseInt(hex.slice(1, 7), 16);
  const ch = (s: number) => {
    const v = (n >> s) & 255;
    return Math.max(0, Math.min(255, Math.round(factor > 0 ? v + (255 - v) * factor : v * (1 + factor))));
  };
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}
