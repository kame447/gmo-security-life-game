import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TILE } from '../src/core/coords';
import { projectWorld } from '../src/core/projection';
import { projectedCarSprite, projectedPropSprite, type ProjectedItem } from '../src/render/isometric-props';
import { projectedTraffic } from '../src/render/isometric-traffic';
import type { Sprite } from '../src/render/sprites';
import { CAR_GAP, CAR_LENGTH } from '../src/town-train/car';
import { getCrossings, type CrossingState } from '../src/town-train/crossings';
import { projectedCrossingGates, projectedTrainParts } from '../src/town-train/isometric-render';
import { TownTrainService } from '../src/town-train/service';
import { buildWorld } from '../src/world';
import { AmbientLife, CAR_HEIGHT, CAR_WIDTH, carTop, stopLine } from '../src/world/ambient-life';
import { lineFootY } from '../src/world/rail-layout';
import { TOWN_RAIL_LAYOUTS } from '../src/world/rail-layouts';

type Paint = { color: string; x: number; y: number; w: number; h: number };
class Context {
  fillStyle = ''; imageSmoothingEnabled = false;
  readonly painted: Paint[] = [];
  fillRect(x: number, y: number, w: number, h: number) { this.painted.push({ color: this.fillStyle, x, y, w, h }); }
  clearRect() {}
}
class Canvas {
  width = 0; height = 0;
  readonly context = new Context();
  getContext() { return this.context; }
}
const painted = (sprite: Sprite): Paint[] => (sprite.canvas as unknown as Canvas).context.painted;
const outside = (sprite: Sprite): Paint[] => painted(sprite).filter(row =>
  ![row.x, row.y, row.w, row.h].every(Number.isInteger) || row.x < 0 || row.y < 0 || row.w <= 0 || row.h <= 0 ||
  row.x + row.w > sprite.canvas.width || row.y + row.h > sprite.canvas.height);
const world = buildWorld();

describe('upright isometric street props and traffic', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => new Canvas() }));
  afterAll(() => vi.unstubAllGlobals());

  it('fits every authored spatial street prop in its native-pixel sprite and covers the real street furniture kinds', () => {
    const kinds = new Set<string>(), failures: { id?: string; kind: string; paint: Paint[] }[] = [];
    for (const area of world.areas.values()) {
      if (area.def.kind !== 'outdoor') continue;
      for (const object of area.objects) {
        const sprite = projectedPropSprite(object);
        if (!sprite) continue;
        kinds.add(object.kind);
        expect(painted(sprite).length, object.id ?? object.kind).toBeGreaterThan(0);
        const invalid = outside(sprite);
        if (invalid.length) failures.push({ id: object.id, kind: object.kind, paint: invalid.slice(0, 3) });
      }
    }
    expect(failures).toEqual([]);
    expect([...kinds].sort()).toEqual(['bench', 'bike-rack', 'board', 'busstop', 'car', 'gazebo', 'goal',
      'planter', 'postbox', 'school-gatepost', 'slide', 'swing', 'vending']);
    for (const body of [0, 1] as const) for (const direction of [-1, 1] as const) for (const braking of [false, true]) {
      expect(outside(projectedCarSprite(0, body, direction, braking))).toEqual([]);
    }
  });

  it('keeps tree and lamp artwork upright on the projected centre of their original plot', () => {
    for (const kind of ['tree', 'lamp'] as const) {
      const canvas = new Canvas(); canvas.width = 25; canvas.height = 39;
      const legacy: Sprite = { canvas: canvas as unknown as HTMLCanvasElement, ox: -4, oy: -23 };
      const object = { kind, x: 7, y: 8, w: 2, h: 1, solid: true };
      const result = projectedPropSprite(object, legacy)!;
      const foot = projectWorld(object.w * TILE / 2, object.h * TILE / 2);
      expect(result.canvas).toBe(legacy.canvas);
      expect(result.ox).toBe(Math.round(foot.x - canvas.width / 2));
      expect(result.oy + canvas.height - 1).toBe(foot.y);
    }
  });

  it('uses the live car lanes, stop lines and walker feet without advancing or mutating the simulation', () => {
    const town = world.areas.get('town-main')!, life = new AmbientLife(town);
    const before = structuredClone({ cars: life.cars, walkers: life.walkers, phase: life.phase });
    const solid = town.solid.slice(), ground = town.ground.slice();
    const items = projectedTraffic(life);
    expect(life.cars.length).toBeGreaterThan(0);
    expect(life.walkers.length).toBeGreaterThan(0);
    for (const car of life.cars) {
      const item = items.find(item => item.worldX === Math.round(car.x - CAR_WIDTH / 2) &&
        item.worldY === carTop(car.lane) && item.footprint.w === CAR_WIDTH)!;
      expect(item.footprint).toEqual({ x: item.worldX, y: carTop(car.lane), w: CAR_WIDTH, h: CAR_HEIGHT });
      expect(outside(item.sprite)).toEqual([]);
    }
    expect(items.filter(item => item.decal).map(item => [item.worldX, item.worldY])).toEqual(
      life.signalLanes.map(lane => [stopLine(lane), carTop(lane)]));
    for (const walker of life.walkers) {
      expect(items.filter(item => item.character).some(item =>
        item.worldX === Math.round(walker.x) && item.worldY === Math.round(walker.y))).toBe(true);
    }
    for (const item of items.filter(item => !item.character)) expect(outside(item.sprite)).toEqual([]);
    expect({ cars: life.cars, walkers: life.walkers, phase: life.phase }).toEqual(before);
    expect(town.solid).toEqual(solid); expect(town.ground).toEqual(ground);
  });

  it('keeps carriage footprints on both towns\' live rail lines through switches and map-edge clipping', () => {
    const service = new TownTrainService();
    let partial = false, switching = false, tested = 0;
    for (const id of ['town-main', 'town-neighbor']) {
      const town = world.areas.get(id)!, layout = TOWN_RAIL_LAYOUTS[id];
      for (const time of [0.5, 2, 3.5, 5.5, 7, 9, 12, 14, 16, 18, 20, 23, 25, 28, 30, 35, 40, 45, 50, 55, 60, 70, 80]) {
        for (const frame of service.frames(town, time)) {
          const before = structuredClone(frame), parts = projectedTrainParts(frame, layout, 0.5);
          for (const part of parts) {
            const foot = part.footprint;
            expect(foot.x).toBeGreaterThanOrEqual(frame.strip.left);
            expect(foot.x + foot.w).toBeLessThanOrEqual(frame.strip.right);
            expect(foot.y + foot.h).toBe(Math.round(lineFootY(layout, frame.direction, part.worldX + CAR_LENGTH / 2)));
            expect(outside(part.sprite)).toEqual([]);
            if (foot.w < CAR_LENGTH) partial = true;
            tested++;
          }
          if (parts.some(part => part.worldY !== parts[0].worldY)) switching = true;
          expect(frame).toEqual(before);
          for (let i = 1; i < parts.length; i++) expect(parts[i].worldX - parts[i - 1].worldX).toBe(CAR_LENGTH + CAR_GAP);
        }
      }
    }
    expect(tested).toBeGreaterThan(20); expect(partial).toBe(true); expect(switching).toBe(true);
  });

  it('turns crossing arms from vertical height onto the shared diagonal ground axis while retaining pole footprints', () => {
    const state: CrossingState = { phase: 'open', blocked: false, armDown: 0, trainPresent: false,
      nextArrivalIn: 10, warningDirections: [] };
    for (const id of ['town-main', 'town-neighbor']) for (const crossing of getCrossings(world.areas.get(id)!)) {
      const opened = projectedCrossingGates(crossing, state, 0, false);
      const closed = projectedCrossingGates(crossing, { ...state, phase: 'closed', blocked: true, armDown: 1 }, 0, false);
      const reduced = projectedCrossingGates(crossing, { ...state, phase: 'closing', blocked: true, armDown: 0.1 }, 0, true);
      expect(opened).toHaveLength(4);
      expect(closed.map(item => item.footprint)).toEqual(opened.map(item => item.footprint));
      expect(reduced.map(item => item.footprint)).toEqual(opened.map(item => item.footprint));
      const armPoints = (item: ProjectedItem) => painted(item.sprite).filter(row => row.w === 2 && row.h === 2 &&
        (row.color === '#405855' || row.color === '#ebcb6c'));
      for (let i = 0; i < opened.length; i++) {
        const up = armPoints(opened[i]), down = armPoints(closed[i]), accessible = armPoints(reduced[i]);
        expect(up.length).toBeGreaterThan(10);
        expect(new Set(up.map(row => row.x)).size).toBe(1);
        const first = down[0], last = down[down.length - 1];
        expect(Math.abs(last.x - first.x)).toBeGreaterThan(15);
        expect(Math.abs(Math.abs(last.y - first.y) * 2 - Math.abs(last.x - first.x))).toBeLessThanOrEqual(1);
        expect(accessible).toEqual(down);
        expect(outside(opened[i].sprite)).toEqual([]); expect(outside(closed[i].sprite)).toEqual([]);
      }
    }
  });
});
