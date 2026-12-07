import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { projectedSchoolOutdoorDecor } from '../src/render/school-outdoor-decor';
import { schoolOutdoorWelcome } from '../src/world/school-outdoor-welcome';

type Paint = { color: string; x: number; y: number; w: number; h: number };
class Context {
  fillStyle = '';
  readonly painted: Paint[] = [];
  readonly pixels = new Map<string, string>();
  readonly textOverflow: string[] = [];
  fillRect(x: number, y: number, w: number, h: number) {
    this.painted.push({ color: this.fillStyle, x, y, w, h });
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
      const key = `${xx},${yy}`;
      if (this.fillStyle === '#344d47' && !['#f4edcf', '#344d47'].includes(this.pixels.get(key) ?? '')) this.textOverflow.push(key);
      this.pixels.set(key, this.fillStyle);
    }
  }
}
class Canvas {
  width = 0; height = 0;
  readonly context = new Context();
  getContext() { return this.context; }
}

describe('outdoor ceremony artwork', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => new Canvas() }));
  afterAll(() => vi.unstubAllGlobals());
  it('draws upright native pixels within each sprite and puts all ceremony lettering on its board', () => {
    for (const school of ['school', 'high-school'] as const) for (const object of schoolOutdoorWelcome(school).objects) {
      const item = projectedSchoolOutdoorDecor(object)!;
      expect(item.decal).not.toBe(true);
      const canvas = item.sprite.canvas as unknown as Canvas;
      expect(canvas.context.painted.length).toBeGreaterThan(0);
      expect(canvas.context.painted.filter(p => ![p.x, p.y, p.w, p.h].every(Number.isInteger) || p.x < 0 || p.y < 0 ||
        p.x + p.w > canvas.width || p.y + p.h > canvas.height), object.id).toEqual([]);
      expect(canvas.context.textOverflow, object.id).toEqual([]);
      if (object.kind === 'school-outdoor-sign') {
        const dots = canvas.context.painted.filter(p => p.color === '#344d47');
        expect(Math.max(...dots.map(p => p.y + p.h)) - Math.min(...dots.map(p => p.y))).toBeGreaterThanOrEqual(56);
        expect(dots.every(p => p.w === 2 && p.h === 2)).toBe(true);
      }
    }
  });
});
