import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { projectedInteriorFurniture } from '../src/render/furniture/isometric';
import { buildWorld } from '../src/world';
import type { ObjectDef } from '../src/core/types';

const ink = new Set(['#273f38', '#244b68', '#733747']);
class Context {
  fillStyle = '';
  readonly pixels = new Map<string, string>();
  readonly text: { x: number; y: number; w: number; h: number }[] = [];
  readonly overflow: string[] = [];
  fillRect(x: number, y: number, w: number, h: number) {
    if (ink.has(this.fillStyle)) this.text.push({ x, y, w, h });
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
      const key = `${xx},${yy}`;
      if (ink.has(this.fillStyle) && this.pixels.get(key) !== '#eee5c4') this.overflow.push(key);
      this.pixels.set(key, this.fillStyle);
    }
  }
}
class Canvas {
  width = 0; height = 0;
  readonly context = new Context();
  getContext() { return this.context; }
}
function paint(o: ObjectDef) {
  const parts = projectedInteriorFurniture(o)!;
  expect(parts).toHaveLength(1);
  return (parts[0].sprite.canvas as unknown as Canvas).context;
}

describe('upright school label glyphs', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => new Canvas() }));
  afterAll(() => vi.unstubAllGlobals());
  it('keeps every authored school label inside the cream panel', () => {
    const world = buildWorld(undefined, { includeHighSchoolPreview: true });
    const labels = [...world.areas.values()].flatMap(a => a.objects).filter(o => o.kind === 'school-label' || o.catalogId === 'school-label');
    const styles = new Set(labels.map(o => o.style));
    for (const style of ['entrance', 'staff-room', 'class-2-1', 'class-3-2', 'toilet-boys', 'toilet-girls']) expect(styles.has(style), style).toBe(true);
    for (const label of labels) {
      const ctx = paint(label);
      expect(ctx.text.length, label.style).toBeGreaterThan(0);
      expect(ctx.overflow, label.style).toEqual([]);
    }
  });
  it('draws class numbers as unsheared integer-scale glyph dots on both visible wall directions', () => {
    for (const facing of ['down', 'right'] as const) {
      const ctx = paint({ kind: 'school-label', style: 'class-3-2', facing, x: 0, y: 0, w: facing === 'down' ? 2 : 1, h: facing === 'down' ? 1 : 2, solid: false });
      expect(ctx.text.length).toBeGreaterThan(12);
      expect(ctx.text.every(p => [p.x,p.y,p.w,p.h].every(Number.isInteger))).toBe(true);
      expect(ctx.overflow).toEqual([]);
      const first = ctx.text.slice(0, 28);
      const x = Math.min(...first.map(p => p.x)), y = Math.min(...first.map(p => p.y));
      const cells=[...new Set(first.map(p=>`${Math.floor((p.x-x)/2)},${Math.floor((p.y-y)/2)}`))];
      expect(cells).toEqual(['0,0','1,0','2,1','1,2','2,3','0,4','1,4']);
    }
  });
});
