import type { PixelPoint } from './types';

export interface NativePixel extends PixelPoint { color: string }

/**
 * Integer-only drawing surface. No rotated image, interpolation or antialiased paths.
 *
 * `scale` は細かさ。座標・幅は町の 1 ドットを単位に受け取り、`scale` 倍の細かい点で打つ。
 * 人物を町より細かいドットで描くために使う（2026-12-08 のテストプレイの指摘：人物が粗い）。
 * `scale` が 1 のときは、従来とまったく同じ点を打つ。`all()` は細かい点の座標を返す。
 */
export class PixelArt {
  private readonly cells = new Map<string, NativePixel>();
  constructor(readonly scale = 1) {}

  /** 細かい点の座標で 1 点を打つ。 */
  private raw(x: number, y: number, color: string): void {
    this.cells.set(`${x},${y}`, { x, y, color });
  }
  private rawRect(x: number, y: number, w: number, h: number, color: string): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.raw(x + i, y + j, color);
  }
  private rawLine(x: number, y: number, x1: number, y1: number, color: string, width: number): void {
    const dx = Math.abs(x1 - x), dy = -Math.abs(y1 - y);
    const sx = x < x1 ? 1 : -1, sy = y < y1 ? 1 : -1;
    let error = dx + dy;
    for (;;) {
      this.rawRect(x - Math.floor(width / 2), y - Math.floor(width / 2), width, width, color);
      if (x === x1 && y === y1) break;
      const e = 2 * error;
      if (e >= dy) { error += dy; x += sx; }
      if (e <= dx) { error += dx; y += sy; }
    }
  }
  private at(v: number): number { return Math.round(v * this.scale); }

  dot(x: number, y: number, color: string): void {
    this.rawRect(this.at(x), this.at(y), this.scale, this.scale, color);
  }
  rect(x: number, y: number, w: number, h: number, color: string): void {
    this.rawRect(this.at(x), this.at(y), Math.round(w * this.scale), Math.round(h * this.scale), color);
  }
  line(a: PixelPoint, b: PixelPoint, color: string, width = 1): void {
    this.rawLine(this.at(a.x), this.at(a.y), this.at(b.x), this.at(b.y), color, Math.max(1, Math.round(width * this.scale)));
  }
  polygon(points: readonly PixelPoint[], color: string, edge?: string): void {
    const p = points.map(v => ({ x: this.at(v.x), y: this.at(v.y) }));
    const top = Math.min(...p.map(v => v.y)), bottom = Math.max(...p.map(v => v.y));
    for (let y = top; y <= bottom; y++) {
      const crossings: number[] = [];
      for (let i = 0; i < p.length; i++) {
        const a = p[i], b = p[(i + 1) % p.length];
        if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) crossings.push(a.x + (y - a.y) * (b.x - a.x) / (b.y - a.y));
      }
      crossings.sort((a, b) => a - b);
      for (let i = 0; i + 1 < crossings.length; i += 2) this.rawRect(Math.ceil(crossings[i]), y, Math.floor(crossings[i + 1]) - Math.ceil(crossings[i]) + 1, 1, color);
    }
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      this.rawLine(a.x, a.y, b.x, b.y, edge ?? color, this.scale);
    }
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, color: string): void {
    const s = this.scale, x0 = cx * s, y0 = cy * s, rxs = rx * s, rys = ry * s;
    for (let y = Math.ceil(y0 - rys); y <= Math.floor(y0 + rys); y++) {
      const d = (y - y0) / rys, width = rxs * Math.sqrt(Math.max(0, 1 - d * d));
      this.rawRect(Math.ceil(x0 - width), y, Math.floor(x0 + width) - Math.ceil(x0 - width) + 1, 1, color);
    }
  }
  /** Rounded ends share one outline across a joint, instead of boxing each bone. */
  stroke(points: readonly PixelPoint[], color: string, width: number): void {
    const w = Math.max(1, Math.round(width * this.scale)), offset = Math.floor(w / 2), radius = w / 2;
    const brush = Array.from({ length: w * w }, (_, i) => [i % w, Math.floor(i / w)] as const)
      .filter(([x, y]) => Math.hypot(x - (w - 1) / 2, y - (w - 1) / 2) <= radius);
    for (let i = 0; i + 1 < points.length; i++) {
      const a = { x: points[i].x * this.scale, y: points[i].y * this.scale };
      const b = { x: points[i + 1].x * this.scale, y: points[i + 1].y * this.scale };
      const length = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
      for (let n = 0; n <= length; n++) {
        const t = length ? n / length : 0, x = Math.round(a.x + (b.x - a.x) * t), y = Math.round(a.y + (b.y - a.y) * t);
        for (const [xx, yy] of brush) this.raw(x + xx - offset, y + yy - offset, color);
      }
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
