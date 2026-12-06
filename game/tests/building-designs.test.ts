import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ObjectDef } from '../src/core/types';
import { TILE } from '../src/core/coords';
import { buildingDesign, RESIDENTIAL_DESIGNS } from '../src/render/buildings/designs';
import { drawDesignedBuilding, type DesignedFacadeHelpers } from '../src/render/buildings/exteriors';
import { buildingPerspective } from '../src/render/buildings/oblique';
import { buildingRepresentativeColor } from '../src/render/building-colors';
import { outdoorById, outdoorForObject } from '../src/render/outdoor/catalog';
import { facadeDoor, objectSprite } from '../src/render/sprites';
import { glyphDots, hasGlyphs } from '../src/render/sign-font';
import { buildWorld } from '../src/world';

type Paint = { color: string; x: number; y: number; w: number; h: number };
class Canvas {
  width = 0; height = 0;
  readonly context = new Context();
  getContext() { return this.context; }
}
class Context {
  fillStyle = ''; font = ''; textBaseline = ''; imageSmoothingEnabled = false;
  readonly painted: Paint[] = [];
  fillRect(x: number, y: number, w: number, h: number) { this.painted.push({ color: this.fillStyle, x, y, w, h }); }
  clearRect() {}
  fillText() {}
  getImageData(_x: number, _y: number, w: number, h: number) { return { data: new Uint8ClampedArray(w * h * 4) }; }
}
const paintOf = (canvas: HTMLCanvasElement) => (canvas as unknown as Canvas).context.painted;
const object = (kind: string, style?: string, facilityId?: string): ObjectDef => ({ kind, style, facilityId, x: 0, y: 0, w: 8, h: 7, solid: true });

describe('authored building elevations', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => new Canvas() }));
  afterAll(() => vi.unstubAllGlobals());

  it('gives every named residence a different structure at the same footprint, independent of color', () => {
    const geometry = new Map<string, string>();
    expect(RESIDENTIAL_DESIGNS.length).toBeGreaterThanOrEqual(40);
    for (const design of RESIDENTIAL_DESIGNS) {
      const sample = object(design.kind, design.id), sprite = objectSprite(sample);
      const signature = JSON.stringify(paintOf(sprite.canvas).map(({ x, y, w, h }) => [x, y, w, h]));
      expect(geometry.get(signature), `${design.id} repeats ${geometry.get(signature)}`).toBeUndefined();
      geometry.set(signature, design.id);
      expect(buildingRepresentativeColor(sample)).toBe(design.roofColor);
      expect(outdoorForObject(sample)?.id).toBe(design.id);
      expect(outdoorById(design.id)?.kind).toBe(design.kind);
    }
  });

  it('keeps the facility design in the cache key even when kind, dimensions and store type match', () => {
    for (const style of ['cafe', 'bookstore', 'konbini']) {
      const main = object('shop', style, `shop-${style}`), neighbor = object('shop', style, `neighbor-shop-${style}`);
      const first = objectSprite(main), second = objectSprite(neighbor);
      expect(second).not.toBe(first);
      expect(paintOf(second.canvas)).not.toEqual(paintOf(first.canvas));
      expect(objectSprite({ ...main, x: 10, y: 20, id: 'moved-object' })).toBe(first);
    }
    const local = objectSprite(object('station', undefined, 'station'));
    const urban = objectSprite(object('station', undefined, 'station-neighbor'));
    expect(urban).not.toBe(local);
    expect(paintOf(urban.canvas)).not.toEqual(paintOf(local.canvas));
  });

  it('leaves numeric and unknown styles in the legacy renderer and ignores incompatible profile kinds', () => {
    for (const sample of [object('house', '2'), object('apartment', '0'), object('shop', 'cafe'), object('house', 'apartment-walkup')]) {
      expect(buildingDesign(sample)).toBeUndefined();
    }
    expect(buildingRepresentativeColor(object('house', '2'))).toBe('#656d71');
    expect(buildingRepresentativeColor(object('apartment', '0'))).toBe('#b5bec0');
    expect(buildingRepresentativeColor(object('shop', 'cafe'))).toBe('#64776a');
    expect(objectSprite(object('shop', 'cafe'))).not.toBe(objectSprite(object('shop', 'cafe', 'shop-cafe')));
  });

  it('uses the actual portal position for every designed public entrance, including the office', () => {
    const world = buildWorld();
    const drawn: [number, number, number | undefined][] = [];
    const helpers: DesignedFacadeHelpers = {
      topColor: '#789087', glass() {}, label() {},
      door(_context, center, bottom, width) { drawn.push([center, bottom, width]); },
    };
    let count = 0;
    for (const area of world.areas.values()) {
      if (area.def.kind !== 'outdoor') continue;
      for (const sample of area.objects) {
        const entry = facadeDoor(area, sample);
        if (!entry || !buildingDesign(sample)) continue;
        drawn.length = 0;
        const canvas = new Canvas();
        expect(drawDesignedBuilding(canvas.context as unknown as CanvasRenderingContext2D, sample, sample.w * TILE, sample.h * TILE, helpers, entry)).toBe(true);
        expect(drawn, sample.facilityId).toEqual([[entry.x + entry.width / 2, sample.h * TILE, entry.width]]);
        count++;
      }
    }
    expect(count).toBeGreaterThanOrEqual(18);
  });

  it('keeps designed map facades inside their visual bounds and paints their minimap roof color', () => {
    const world = buildWorld();
    const failures: { id?: string; outside: Paint[] }[] = [];
    for (const area of world.areas.values()) {
      if (area.def.kind !== 'outdoor') continue;
      for (const sample of area.objects.filter(buildingDesign)) {
        const sprite = objectSprite(sample, facadeDoor(area, sample));
        const width = sample.w * TILE, height = sample.h * TILE;
        expect([sprite.canvas.width, sprite.canvas.height, sprite.ox, sprite.oy], sample.id).toEqual([width, height, 0, 0]);
        const paint = paintOf(sprite.canvas);
        expect(paint.some(row => row.color === buildingRepresentativeColor(sample)), sample.id).toBe(true);
        const outside = paint.filter(row => row.w < 0 || row.h < 0 || row.x < 0 || row.y < 0 || row.x + row.w > width || row.y + row.h > height);
        if (outside.length) failures.push({ id: sample.id, outside });
      }
    }
    expect(failures).toEqual([]);
  });

  it('gives every town building a receding right wall with an exposed ground corner below it', () => {
    const covered = (paint: Paint[], x: number, y: number) => paint.some(p => x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h);
    let count = 0;
    for (const area of buildWorld().areas.values()) {
      if (area.def.kind !== 'outdoor') continue;
      for (const sample of area.objects.filter(buildingDesign)) {
        const entry = facadeDoor(area, sample), sprite = objectSprite(sample, entry), paint = paintOf(sprite.canvas);
        const center = entry ? entry.x + entry.width / 2 : (Math.floor(sample.w / 2) + 0.5) * TILE;
        const doorWidth = entry?.width ?? (['school', 'station', 'university', 'gym'].includes(sample.kind) ? 32 : 16);
        const p = buildingPerspective(sprite.canvas.width, sprite.canvas.height, center, doorWidth);
        expect(p.depth, sample.id).toBeGreaterThanOrEqual(12);
        expect(p.rise, sample.id).toBeGreaterThanOrEqual(6);
        // A raised rear footing is visible at the right side, rather than a rectangular front wall.
        expect(covered(paint, sprite.canvas.width - 7, sprite.canvas.height - p.rise - 8), sample.id).toBe(true);
        expect(covered(paint, sprite.canvas.width - 7, sprite.canvas.height - 1), sample.id).toBe(false);
        expect(covered(paint, center, sprite.canvas.height - 1), sample.id).toBe(true);
        expect(paint.every(row => [row.x, row.y, row.w, row.h].every(Number.isInteger)), sample.id).toBe(true);
        count++;
      }
    }
    expect(count).toBeGreaterThanOrEqual(67);
  });

  it('gives the izakaya its own timber facade and readable pixel sign instead of a cafe repaint', () => {
    const town = buildWorld().areas.get('town-neighbor')!;
    const building = town.objects.find(o => o.facilityId === 'neighbor-izakaya')!;
    expect(building).toMatchObject({ kind: 'shop', style: 'izakaya', w: 10, h: 7 });
    expect(buildingDesign(building)?.id).toBe('neighbor-izakaya');
    expect(buildingRepresentativeColor(building)).toBe('#596468');
    const izakaya = objectSprite(building, facadeDoor(town, building));
    const cafe = objectSprite({ ...building, style: 'cafe', facilityId: 'neighbor-shop-cafe' }, facadeDoor(town, building));
    expect(paintOf(izakaya.canvas)).not.toEqual(paintOf(cafe.canvas));
    expect(paintOf(izakaya.canvas).some(p => p.color === '#bd5b45')).toBe(true);
    expect(paintOf(izakaya.canvas).some(p => p.color === '#493327')).toBe(true);
    expect(hasGlyphs('居酒屋')).toBe(true);
    const glyphs = [...'居酒屋'].map(ch => glyphDots(ch)!);
    expect(new Set(glyphs.map(glyph => JSON.stringify(glyph.body))).size).toBe(3);
    expect(glyphs.every(glyph => glyph.body.every(([x, y]) => x >= 0 && x < 10 && y >= 0 && y < 10))).toBe(true);
  });

  it('fills the rear of the main convenience-store footprint with an actual roof plane', () => {
    const sample = { ...object('shop', 'konbini', 'shop-konbini'), w: 9, h: 6 };
    const sprite = objectSprite(sample);
    const paint = paintOf(sprite.canvas);
    const roofColor = buildingRepresentativeColor(sample);
    // The previous painter left the upper 22px transparent except for a small equipment box.
    expect(paint.some(p => p.color === roofColor && p.y < 8 && p.w > sample.w * TILE / 2)).toBe(true);
    expect(paint.some(p => p.color === roofColor && p.y > 12 && p.y < 30 && p.w > sample.w * TILE / 2)).toBe(true);
  });

  it('draws a bike rack above its one-tile footprint without making it wider', () => {
    const sample = { ...object('bike-rack'), w: 3, h: 1 }, sprite = objectSprite(sample);
    expect(outdoorForObject(sample)?.w).toBe(3);
    expect([sprite.canvas.width, sprite.canvas.height, sprite.ox, sprite.oy]).toEqual([48, 30, 0, -14]);
    expect(paintOf(sprite.canvas).every(row => row.x >= 0 && row.x + row.w <= 48 && row.y >= 0 && row.y + row.h <= 30)).toBe(true);
  });

  it('draws actual greenery for horizontal and vertical planter footprints', () => {
    for (const [w, h] of [[2, 1], [1, 2]]) {
      const sprite = objectSprite({ ...object('planter'), w, h });
      expect([sprite.canvas.width, sprite.canvas.height, sprite.oy]).toEqual([w * TILE, h * TILE + 8, -8]);
      expect(paintOf(sprite.canvas).some(row => row.color === '#6b915c')).toBe(true);
      expect(paintOf(sprite.canvas).every(row => row.x >= 0 && row.x + row.w <= w * TILE && row.y >= 0 && row.y + row.h <= h * TILE + 8)).toBe(true);
    }
  });
});
