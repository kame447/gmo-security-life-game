import { describe, expect, it } from 'vitest';
import { createTown } from '../src/world/town';
import { LANDMARKS, MAIN_STATION_LAYOUT } from '../src/world/landmarks';
import { MAIN_RESIDENTIAL_PLOTS } from '../src/world/towns/main-plan';
import { createNeighborTown } from '../src/world/towns/neighbor';
import { isSolidTile, toRuntime } from '../src/world/runtime';
import { findPath } from '../src/world/path';
import { isRoad, T } from '../src/world/tiles';
import { isExteriorBuilding, objectGroundFootprint } from '../src/core/object-geometry';
import { PedestrianNetwork } from '../src/world/pedestrian-journeys';

const buildingKinds = new Set(['house', 'apartment', 'shop', 'station', 'school', 'gym']);
const walkingSurface = new Set<number>([T.SIDEWALK, T.PARKPATH, T.PLAZA, T.BRIDGE, T.CROSSING, T.ZEBRA_H, T.ZEBRA_V]);

it.each([
  { name: 'main', create: createTown, loop: { x: 68, y: 70 }, avenue: { x: 56, y: 76 } },
  { name: 'neighbor', create: createNeighborTown, loop: { x: 52, y: 57 }, avenue: { x: 44, y: 65 } },
])('connects the $name station vehicle loop to the avenue using road tiles only', ({ create, loop, avenue }) => {
  const town = toRuntime(create());
  for (let i = 0; i < town.solid.length; i++) if (!isRoad(town.ground[i])) town.solid[i] = 1;
  // A pedestrian plaza or sidewalk must not make an otherwise isolated loop pass.
  expect(findPath(town, loop, avenue)).not.toBeNull();
});

describe('building foundations', () => {
  it.each([createTown, createNeighborTown])('does not expose dirt below the buildings (%s)', (create) => {
    const town = create();
    const kinds = new Set([...buildingKinds, 'university', 'office']);
    for (const building of town.objects.filter(o => kinds.has(o.kind))) {
      for (let y = building.y; y < building.y + building.h; y++) {
        for (let x = building.x; x < building.x + building.w; x++) {
          expect(town.ground[y * town.width + x], building.id).not.toBe(T.DIRT);
        }
      }
    }
  });

  it.each([createTown, createNeighborTown])('connects every rear lane to the public frontage for both player and NPC (%s)', (create) => {
    const town = toRuntime(create()), walkers = new PedestrianNetwork(town);
    const pedestrianGround = { ...town, solid: town.solid.slice() };
    for (let i = 0; i < pedestrianGround.solid.length; i++) {
      if (!walkingSurface.has(town.ground[i])) pedestrianGround.solid[i] = 1;
    }
    for (const building of town.objects.filter(isExteriorBuilding)) {
      const foot = objectGroundFootprint(building);
      const rear = { x: building.x + Math.floor(building.w / 2), y: foot.y - 1 };
      const front = { x: rear.x, y: foot.y + foot.h };
      expect(walkingSurface.has(town.ground[rear.y * town.width + rear.x]), `${building.id} rear surface`).toBe(true);
      const route = findPath(pedestrianGround, front, rear);
      expect(route, `${building.id} rear lane must join the existing front walk`).not.toBeNull();
      expect(walkers.path(front, rear), `${building.id} NPC rear lane`).not.toBeNull();
      expect(route!.some(p => p.x < foot.x || p.x >= foot.x + foot.w), `${building.id} route must go around a side wall`).toBe(true);
      const acrossRear = walkers.path({ x: foot.x, y: rear.y }, { x: foot.x + foot.w - 1, y: rear.y });
      expect(acrossRear, `${building.id} rear lane must cross the whole building width`).toHaveLength(foot.w);
    }
  });

  it('keeps the real school playing fields and railway protection independent of rear lanes', () => {
    const main = createTown(), neighbor = createNeighborTown();
    expect(main.ground[25 * main.width + 105]).toBe(T.DIRT);
    expect(neighbor.ground[20 * neighbor.width + 18]).toBe(T.DIRT);
    for (const [town, trackY] of [[main, 60], [neighbor, 46]] as const) {
      for (const y of [trackY - 2, trackY - 1, trackY + 2, trackY + 3]) {
        expect(town.ground[y * town.width + 10], `${town.id} railway buffer`).toBe(T.RAIL_GUARD);
      }
    }
  });
});

describe('main town authored street plan', () => {
  it('connects every front door and public destination without entering unmarked road or lawn', () => {
    const town = toRuntime(createTown()), seen = new Set<number>(), queue = [LANDMARKS.homeFront];
    seen.add(LANDMARKS.homeFront.y * town.width + LANDMARKS.homeFront.x);
    for (let i = 0; i < queue.length; i++) {
      const { x, y } = queue[i];
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        const index = ny * town.width + nx;
        if (isSolidTile(town, nx, ny) || seen.has(index) || !walkingSurface.has(town.ground[index])) continue;
        seen.add(index); queue.push({ x: nx, y: ny });
      }
    }
    for (const building of town.objects.filter(o => buildingKinds.has(o.kind))) {
      const x = building.x + Math.floor(building.w / 2), y = building.y + building.h;
      expect(seen.has(y * town.width + x), `${building.id} front ${x},${y}`).toBe(true);
    }
    for (const [name, point] of Object.entries(LANDMARKS)) {
      expect(seen.has(point.y * town.width + point.x), name).toBe(true);
    }
    for (const door of town.def.portals) {
      for (let dx = 0; dx < (door.from.w ?? 1); dx++) {
        expect(seen.has((door.from.y + 1) * town.width + door.from.x + dx), door.id).toBe(true);
      }
    }
  });

  it('gives each residential address an individual elevation and a varied footprint', () => {
    const town = createTown();
    const homes = town.objects.filter(o => (o.kind === 'house' || o.kind === 'apartment') && !o.facilityId);
    expect(homes).toHaveLength(MAIN_RESIDENTIAL_PLOTS.length);
    expect(new Set(homes.map(o => o.style)).size).toBe(homes.length);
    expect(new Set(homes.map(o => `${o.w},${o.h}`)).size).toBeGreaterThanOrEqual(12);
    expect(new Set(MAIN_RESIDENTIAL_PLOTS.map(o => o.yard))).toEqual(new Set(['flowers', 'tree', 'drive', 'court', 'bikes']));
    expect(town.objects.filter(o => o.kind === 'shop').every(o => o.facilityId && town.portals.some(p => p.facilityId === o.facilityId))).toBe(true);
  });

  it('keeps solid objects in separate plots and preserves the avenue traffic lanes', () => {
    const town = createTown(), occupied = new Map<number, string>();
    for (const object of town.objects.filter(o => o.solid)) {
      for (let y = object.y; y < object.y + object.h; y++) for (let x = object.x; x < object.x + object.w; x++) {
        const index = y * town.width + x;
        expect(occupied.get(index), `${object.id} overlaps at ${x},${y}`).toBeUndefined();
        occupied.set(index, object.id!);
      }
    }
    for (const y of [9, 10, 38, 40, 76, 78]) for (let x = 0; x < town.width; x++) {
      expect(occupied.has(y * town.width + x), `vehicle lane ${x},${y}`).toBe(false);
    }
    for (let x = 0; x <= 74; x++) expect(occupied.has(37 * town.width + x), `dog sidewalk ${x},37`).toBe(false);
    expect(MAIN_STATION_LAYOUT.trackY).toBeGreaterThan(40);
    expect(MAIN_STATION_LAYOUT.trackY).toBeLessThan(town.height * 0.7);
    const station = town.objects.find(o => o.facilityId === 'station')!;
    expect(town.objects.some(o => o.kind === 'house' && o.y > station.y + station.h)).toBe(true);
  });
});
