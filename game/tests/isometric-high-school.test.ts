import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { projectedInteriorFurniture } from '../src/render/furniture/isometric';
import { objectRotationRule } from '../src/render/furniture/rotation';
import { buildWorld } from '../src/world';
import type { Sprite } from '../src/render/sprites';

class Context {
  fillStyle = ''; font = '10px sans-serif'; textBaseline = 'top';
  readonly paint: { color: string; x: number; y: number; w: number; h: number }[] = [];
  fillRect(x: number, y: number, w: number, h: number) { this.paint.push({ color: this.fillStyle, x, y, w, h }); }
  fillText(text: string, x: number, y: number) {
    // A full glyph cell keeps fallback lettering in the bounds check without depending on an installed font.
    const size = Math.ceil(Number.parseFloat(this.font.match(/([\d.]+)px/)?.[1] ?? '10'));
    this.fillRect(x, y, [...text].length * size, size);
  }
  getImageData(x: number, y: number, w: number, h: number) {
    const data = new Uint8ClampedArray(w * h * 4);
    for (const rect of this.paint) {
      const left = Math.max(0, Math.ceil(rect.x - x)), right = Math.min(w, Math.ceil(rect.x + rect.w - x));
      const top = Math.max(0, Math.ceil(rect.y - y)), bottom = Math.min(h, Math.ceil(rect.y + rect.h - y));
      for (let yy = top; yy < bottom; yy++) for (let xx = left; xx < right; xx++) data[(yy * w + xx) * 4 + 3] = 255;
    }
    return { data };
  }
}
class Canvas {
  width = 0; height = 0;
  readonly context = new Context();
  getContext() { return this.context; }
}
const paint = (sprite: Sprite) => (sprite.canvas as unknown as Canvas).context.paint;

describe('high-school equipment artwork', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => new Canvas() }));
  afterAll(() => vi.unstubAllGlobals());

  it('draws every authored piece upright, in bounds, with an explicit rotation policy', () => {
    const objects = [...buildWorld().areas.values()].flatMap(area => area.objects)
      .filter(object => object.kind.startsWith('high-school-'));
    expect(new Set(objects.map(object => object.kind)).size).toBeGreaterThanOrEqual(10);
    for (const object of objects) {
      const parts = projectedInteriorFurniture(object)!;
      expect(parts?.length, object.kind).toBeGreaterThan(0);
      expect(objectRotationRule(object), object.kind).toBeDefined();
      for (const part of parts) {
        expect(paint(part.sprite).length).toBeGreaterThan(0);
        expect(paint(part.sprite).every(({ x, y, w, h }) => [x, y, w, h].every(Number.isInteger)
          && x >= 0 && y >= 0 && w > 0 && h > 0
          && x + w <= part.sprite.canvas.width && y + h <= part.sprite.canvas.height), object.kind).toBe(true);
      }
    }
  });

  it('draws the saved desk kind differently by school without changing its physical footprint', () => {
    const world = buildWorld();
    const junior = world.areas.get('school-classroom-interior')!.objects.find(object => object.kind === 'sdesk')!;
    const high = world.areas.get('high-school-interior')!.objects.find(object => object.kind === 'sdesk')!;
    const jhParts = projectedInteriorFurniture(junior)!, hsParts = projectedInteriorFurniture(high)!;
    expect([high.x, high.y, high.w, high.h, high.facing]).toEqual([junior.x, junior.y, junior.w, junior.h, junior.facing]);
    expect(hsParts[0].sprite).not.toBe(jhParts[0].sprite);
    expect(paint(hsParts[0].sprite)).not.toEqual(paint(jhParts[0].sprite));
  });
});
