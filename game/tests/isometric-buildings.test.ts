import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TILE } from '../src/core/coords';
import { objectGroundFootprint } from '../src/core/object-geometry';
import { projectWorld } from '../src/core/projection';
import type { ObjectDef } from '../src/core/types';
import { buildingRepresentativeColor } from '../src/render/building-colors';
import { buildingDesign } from '../src/render/buildings/designs';
import { buildingElevationProfile } from '../src/render/buildings/exteriors';
import { isometricBuildingBounds, isometricBuildingSprite } from '../src/render/buildings/isometric';
import { facadeDoor, objectSprite, projectedObjectBuilding } from '../src/render/sprites';
import { OUTDOOR } from '../src/render/outdoor/catalog';
import { isExteriorBuilding } from '../src/core/object-geometry';
import { buildWorld } from '../src/world';

type Paint = { color: string; x: number; y: number; w: number; h: number };
class Context {
  fillStyle = ''; font = ''; textBaseline = ''; imageSmoothingEnabled = false;
  readonly painted: Paint[] = [];
  fillRect(x: number, y: number, w: number, h: number) { this.painted.push({ color: this.fillStyle, x, y, w, h }); }
  clearRect() {}
  fillText() {}
  getImageData(_x: number, _y: number, w: number, h: number) { return { data: new Uint8ClampedArray(w * h * 4) }; }
}
class Canvas {
  width = 0; height = 0;
  readonly context = new Context();
  getContext() { return this.context; }
}
const painted = (canvas: HTMLCanvasElement): Paint[] => (canvas as unknown as Canvas).context.painted;
const sample: ObjectDef = { kind: 'shop', style: 'bookstore', facilityId: 'shop-bookstore', x: 30, y: 43, w: 8, h: 8, solid: true };

describe('upright isometric buildings', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => new Canvas() }));
  afterAll(() => vi.unstubAllGlobals());

  it('raises the restored company to twelve floors without expanding the occupied lot', () => {
    const area = buildWorld().areas.get('town-neighbor')!;
    const office = area.objects.find(object => object.facilityId === 'office' && object.kind === 'office')!;
    const foot = objectGroundFootprint(office), bounds = isometricBuildingBounds(office);
    const profile = buildingElevationProfile(buildingDesign(office)!, office, bounds.frontage, bounds.elevation, '#557e91');
    expect(profile.floors).toBe(12);
    expect(bounds.elevation).toBeGreaterThan(office.h * TILE);
    expect(bounds.depth).toBe(foot.h * TILE);
    expect(bounds.front).toBe((foot.y - office.y + foot.h) * TILE);
    const entry = facadeDoor(area, office)!;
    expect(entry).toBeDefined();
    expect(entry.x).toBeGreaterThanOrEqual(0);
    expect(entry.x + entry.width).toBeLessThanOrEqual(bounds.frontage);
  });

  it('fits all 67 authored exteriors on their actual projected ground footprint without fractional paint', () => {
    let count = 0;
    const failures: { id?: string; paint: Paint[] }[] = [];
    for (const area of buildWorld().areas.values()) {
      if (area.def.kind !== 'outdoor') continue;
      for (const object of area.objects.filter(buildingDesign)) {
        const sprite = projectedObjectBuilding(object, facadeDoor(area, object))!;
        expect(sprite, object.id).toBeDefined();
        const bounds = isometricBuildingBounds(object), foot = objectGroundFootprint(object);
        expect(bounds.depth, object.id).toBe(foot.h * TILE);
        expect(bounds.front - bounds.back, object.id).toBe(foot.h * TILE);
        expect([sprite.canvas.width, sprite.canvas.height, sprite.ox, sprite.oy], object.id).toEqual([bounds.width, bounds.height, bounds.ox, bounds.oy]);
        const rows = painted(sprite.canvas);
        expect(rows.some(row => row.color === buildingRepresentativeColor(object)), object.id).toBe(true);
        const outside = rows.filter(row => ![row.x, row.y, row.w, row.h].every(Number.isInteger) || row.x < 0 || row.y < 0 || row.w <= 0 || row.h <= 0 || row.x + row.w > bounds.width || row.y + row.h > bounds.height);
        if (outside.length) failures.push({ id: object.id, paint: outside });
        count++;
      }
    }
    expect(failures).toEqual([]);
    expect(count).toBeGreaterThanOrEqual(67);
  });

  it('puts every real threshold on the projected south ground edge, with both ends following its diagonal', () => {
    let count = 0;
    for (const area of buildWorld().areas.values()) {
      if (area.def.kind !== 'outdoor') continue;
      for (const object of area.objects.filter(buildingDesign)) {
        const entry = facadeDoor(area, object);
        if (!entry) continue;
        const sprite = isometricBuildingSprite(object, {
          topColor: buildingRepresentativeColor(object)!, glass() {}, label() {},
          door(c, center, bottom, width = TILE) {
            c.fillStyle = '#ff00fe'; c.fillRect(center - width / 2, bottom - 1, width, 1);
          },
        }, entry)!;
        const threshold = painted(sprite.canvas).filter(row => row.color === '#ff00fe');
        const front = (objectGroundFootprint(object).y - object.y + objectGroundFootprint(object).h) * TILE;
        expect(threshold.length, object.facilityId).toBe(entry.width);
        threshold.forEach((pixel, offset) => {
          const at = projectWorld(entry.x + offset, front, 1);
          expect([pixel.x + sprite.ox, pixel.y + sprite.oy], object.facilityId).toEqual([Math.round(at.x), Math.round(at.y)]);
        });
        expect(threshold[threshold.length - 1].y - threshold[0].y, object.facilityId).toBeGreaterThan(0);
        count++;
      }
    }
    expect(count).toBeGreaterThanOrEqual(18);
  });

  it('keeps the visual cache independent of world location and separate from the editor plan sprite', () => {
    const one = projectedObjectBuilding(sample)!;
    expect(projectedObjectBuilding({ ...sample, x: 9, y: 12, id: 'moved' })).toBe(one);
    expect(one).not.toBe(objectSprite(sample));
    expect(projectedObjectBuilding({ ...sample, facilityId: 'neighbor-shop-bookstore' })).not.toBe(one);
    expect(projectedObjectBuilding(sample, { x: 48, width: 16 })).not.toBe(one);
    expect(projectedObjectBuilding({ ...sample, facilityId: undefined })).toBeDefined();
    expect(projectedObjectBuilding({ ...sample, kind: 'bench', facilityId: undefined })).toBeUndefined();
  });

  it('keeps legacy catalog buildings visible when a saved map has no named facility design', () => {
    let count = 0;
    for (const entry of OUTDOOR.filter(isExteriorBuilding)) {
      const object: ObjectDef = { ...entry, x: 0, y: 0 };
      if (buildingDesign(object)) continue;
      const sprite = projectedObjectBuilding(object);
      expect(sprite, entry.id).toBeDefined();
      expect(painted(sprite!.canvas).some(row => row.color === buildingRepresentativeColor(object)), entry.id).toBe(true);
      count++;
    }
    expect(count).toBeGreaterThan(10);
  });

  it('closes the front roof corners of the pharmacy and convenience store below their top plane', () => {
    for (const style of ['pharmacy', 'konbini']) {
      const object = { ...sample, style, facilityId: `shop-${style}` };
      const sprite = projectedObjectBuilding(object)!, bounds = isometricBuildingBounds(object);
      const point = projectWorld(3, bounds.front, bounds.elevation - 7);
      const x = Math.round(point.x - sprite.ox), y = Math.round(point.y - sprite.oy);
      expect(painted(sprite.canvas).some(p => x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h), style).toBe(true);
    }
  });
});
