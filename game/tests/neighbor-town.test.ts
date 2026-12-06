import { describe, expect, it } from 'vitest';
import { DIR, feetAtTile, TILE } from '../src/core/coords';
import { canStand, MapExplorer, positionAt } from '../src/map/explorer';
import { buildAreaMap } from '../src/minimap/model';
import { findPath } from '../src/world/path';
import { isSolidTile, toRuntime } from '../src/world/runtime';
import { T } from '../src/world/tiles';
import { NEIGHBOR_LIVING_AREA_FACTORIES } from '../src/world/neighbor-living';
import { createNeighborStation, createNeighborTown, NEIGHBOR_FACILITIES, NEIGHBOR_STATION_ACCESS as stop, NEIGHBOR_STATION_LAYOUT as layout } from '../src/world/towns/neighbor';
import { buildWorld } from '../src/world';
import { JH_COURSES } from '../src/story/experience/jh-admissions';
import { drawShopExterior } from '../src/render/stores/exteriors';
import type { C2D } from '../src/render/draw';
import { AmbientLife } from '../src/world/ambient-life';
import { pedestrianOverlap } from '../src/world/pedestrian-journeys';

describe('provisional neighboring town', () => {
  it('distinguishes one three-course high school, a university and a company on the same map', () => {
    const world = buildWorld();
    const town = world.areas.get('town-neighbor')!;
    const map = buildAreaMap(town, world.facilities.values());
    const facilities = [
      { id: 'high-school', name: '隣町高校', kind: 'school' },
      { id: 'university', name: '隣町大学', kind: 'university' },
      { id: 'office', name: '会社', kind: 'office' },
    ];
    const colors = new Set<string>();
    for (const facility of facilities) {
      const building = town.objects.find(object => object.facilityId === facility.id)!;
      expect(building.kind).toBe(facility.kind);
      expect(map.markers).toContainEqual(expect.objectContaining(facility));
      colors.add(map.colors[building.y * town.width + building.x]);
    }
    expect(colors.size).toBe(facilities.length);
    expect(map.markers.filter(marker => marker.kind === 'school').map(marker => marker.id)).toEqual(['high-school']);
    expect(JH_COURSES.map(course => course.id)).toEqual(['academic', 'technical', 'applied']);
    expect(town.def.portals.filter(portal => portal.facilityId === 'high-school')).toEqual([
      expect.objectContaining({ id: 'high-school-enter', from: { x: 7, y: 24, w: 2 } }),
    ]);
    for (const id of ['university', 'office']) {
      const sign = town.interactions.find(item => item.id === `${id}-sign`)!;
      const position = positionAt({ areaId: town.def.id, x: sign.x, y: sign.y + 1, facing: 'up' });
      expect(new MapExplorer(world, position, () => {}).facingInteraction()?.eventKey).toBe(`campus.${id}.sign`);
      expect(town.objects.some(object => object.id === `${id}-sign-board`)).toBe(false);
    }
  });

  it('connects every entrance from the station with a continuous paved walking route', () => {
    const town = toRuntime(createNeighborTown());
    const paved = new Set<number>([T.SIDEWALK, T.PLAZA, T.PARKPATH, T.CROSSING, T.ZEBRA_V, T.ZEBRA_H, T.BRIDGE]);
    const walking = { ...town, solid: town.solid.map((solid, index) => solid || Number(!paved.has(town.ground[index]))) };
    for (const entry of town.def.portals) {
      const front = { x: entry.from.x, y: entry.from.y + 1 };
      expect(findPath(walking, stop.townFront, front), entry.id).not.toBeNull();
    }
    const school = town.def.portals.find(portal => portal.facilityId === 'high-school')!;
    const route = findPath(walking, stop.townFront, { x: school.from.x, y: school.from.y + 1 })!;
    expect(route).toContainEqual({ x: 13, y: 39 });
    expect(findPath(walking, stop.townFront, { x: 44, y: 22 })).not.toBeNull();
    expect(isSolidTile(town, 18, 22)).toBe(false);
    expect(town.ground[32 * town.width + 24]).toBe(T.SIDEWALK);
    expect(town.ground[layout.trackY * town.width + 24]).toBe(T.RAIL);
  });

  it('keeps building footprints out of planted gardens and the station square', () => {
    const town = toRuntime(createNeighborTown());
    for (const object of town.objects.filter(object => object.facilityId)) {
      for (let y = object.y; y < object.y + object.h; y++) for (let x = object.x; x < object.x + object.w; x++) {
        expect([T.GARDEN, T.PLAZA], object.id).not.toContain(town.ground[y * town.width + x]);
      }
    }
  });

  it('fits each storefront’s upper windows and sill above its shop sign', () => {
    const shops = createNeighborTown().objects.filter(object => object.kind === 'shop');
    const windowsPerStore = new Map([['bookstore', 2], ['cafe', 2], ['konbini', 4], ['izakaya', 2]]);
    expect(new Set(shops.map(shop => shop.style))).toEqual(new Set(windowsPerStore.keys()));
    for (const shop of shops) {
      const c = { fillRect() {} } as unknown as C2D;
      const windows: { y: number; height: number }[] = [];
      const signs: string[] = [];
      drawShopExterior(c, shop, shop.w * TILE, shop.h * TILE, {
        wall: '#ead9b8', topColor: '#6f7779', label(_context, text) { signs.push(text); }, door() {}, roof() {},
        glass(_context, _x, y, _width, height) { windows.push({ y, height: height! }); },
      });
      const signTop = shop.h * TILE - 54;
      const upper = windows.filter(window => window.y < signTop);
      if (shop.style === 'izakaya') expect(signs).toEqual(['いざかや']);
      expect(upper, shop.id).toHaveLength(windowsPerStore.get(shop.style!)!);
      for (const window of upper) expect(window.y + window.height + 2, shop.id).toBeLessThanOrEqual(signTop);
    }
  });

  it('draws the izakaya as a distinct shop rather than reusing the cafe facade', () => {
    const shops = createNeighborTown().objects.filter(object => object.kind === 'shop');
    const render = (style: string) => {
      const shop = shops.find(object => object.style === style)!;
      const colors = new Set<string>();
      const roofs: string[] = [];
      const signs: string[] = [];
      const context = { fillStyle: '', fillRect() { colors.add(context.fillStyle); } };
      const c = context as unknown as C2D;
      drawShopExterior(c, shop, shop.w * TILE, shop.h * TILE, {
        wall: '#ead9b8', topColor: '#6f7779', label(_context, text) { signs.push(text); },
        door() {}, roof(_context, _width, _y, _height, color) { roofs.push(color); }, glass() {},
      });
      return { colors, roofs, signs };
    };
    const izakaya = render('izakaya'), cafe = render('cafe');
    expect(izakaya.signs).toEqual(['いざかや']);
    expect(cafe.signs).toEqual(['カフェ']);
    expect(izakaya.roofs).toEqual(['#47474f']);
    expect(cafe.roofs).toEqual(['#6f7779']);
    expect(izakaya.colors.has('#d8442f')).toBe(true);
    expect(cafe.colors.has('#d8442f')).toBe(false);
  });

  it('has different geography, a walkable bridge and reachable exploration targets', () => {
    const town = toRuntime(createNeighborTown());
    expect(town.def.id).toBe('town-neighbor');
    expect(town.def.kind).toBe('outdoor');
    expect(town.height).toBe(layout.townHeight);
    expect(town.def.interactions.length).toBeGreaterThanOrEqual(2);
    expect(town.ground[12 * town.width + 38]).toBe(T.BRIDGE);
    expect(isSolidTile(town, 38, 12)).toBe(false);
    expect(isSolidTile(town, 38, 20)).toBe(true);
    expect(findPath(town, stop.townFront, { x: 43, y: 12 })).not.toBeNull();
    for (const target of town.interactions) {
      const adjacent = Object.values(DIR).some(({ dx, dy }) => findPath(town, stop.townFront, { x: target.x + dx, y: target.y + dy }));
      expect(adjacent, target.id).toBe(true);
    }
  });

  it('does not introduce a shop exterior without an interior, return route and clerk', () => {
    const town = createNeighborTown(), areas = new Map([town, createNeighborStation(), ...NEIGHBOR_LIVING_AREA_FACTORIES.map(create => create())].map(area => [area.id, area]));
    expect(town.objects.some(object => object.kind === 'house')).toBe(true);
    for (const shop of town.objects.filter(object => object.kind === 'shop')) {
      expect(shop.facilityId, shop.id).toBeTruthy();
      const entry = town.portals.find(portal => portal.facilityId === shop.facilityId);
      expect(entry, `${shop.id} entrance`).toBeDefined();
      const interior = areas.get(entry!.to.areaId);
      expect(interior?.kind, `${shop.id} interior`).toBe('indoor');
      expect(interior?.portals.some(portal => portal.to.areaId === town.id), `${shop.id} return`).toBe(true);
      expect(interior?.interactions.some(item => item.kind === 'npc' && item.eventKey.endsWith('.clerk')), `${shop.id} clerk`).toBe(true);
    }
  });

  it('registers the destination station as a semantic map landmark', () => {
    const town = toRuntime(createNeighborTown()), station = createNeighborStation();
    const facility = NEIGHBOR_FACILITIES.find(item => item.id === stop.stationId);
    expect(facility).toMatchObject({ areaId: town.def.id, kind: 'station', interior: 'full' });
    expect(town.objects.find(object => object.id === 'neighbor-station-building')?.facilityId).toBe(stop.stationId);
    expect(town.def.portals[0].facilityId).toBe(stop.stationId);
    expect(station.portals[0].facilityId).toBe(stop.stationId);
    const building = layout.building;
    expect(buildAreaMap(town, NEIGHBOR_FACILITIES).markers).toContainEqual(expect.objectContaining({
      id: stop.stationId, kind: 'station', x: building.x + building.w / 2, y: building.y + building.h / 2,
    }));
  });

  it('connects the town and station in both directions without rail-triggered portals', () => {
    const town = toRuntime(createNeighborTown()), station = toRuntime(createNeighborStation());
    const enter = town.def.portals[0], exit = station.def.portals[0];
    expect(enter.to).toEqual(stop.entrance);
    expect(exit.to).toEqual(stop.townFront);
    expect(findPath(town, stop.townFront, enter.from)).not.toBeNull();
    expect(findPath(station, stop.entrance, exit.from)).not.toBeNull();
    // 改札は歩いて通れない。行き先を選ぶ操作を経ないとホームへは入れない（移動は乗車側が行う）。
    expect(findPath(station, stop.entrance, stop.boarding)).toBeNull();
    expect(station.ground[8 * station.width + 6]).toBe(T.TICKET_GATE);
    // 降車後の位置は改札の外（通路）で、改札は通れないのでホームへは歩いて行けない。
    expect(findPath(station, stop.arrival, stop.boarding)).toBeNull();
    expect(findPath(station, stop.arrival, stop.entrance)).not.toBeNull();
    expect(station.portalAt.has(stop.arrival.y * station.width + stop.arrival.x)).toBe(false);
    expect(station.portalAt.has(stop.boarding.y * station.width + stop.boarding.x)).toBe(false);
    // 線路は1本（y=2）で、左右の端まで連続する。
    for (let x = 0; x < station.width; x++) for (const y of [2]) {
      expect(station.ground[y * station.width + x]).toBe(T.RAIL);
      expect(isSolidTile(station, x, y)).toBe(true);
      expect(station.portalAt.has(y * station.width + x)).toBe(false);
    }
  });

  it('places the boarding interaction in front of the safe action point and the arrival away from doors', () => {
    const station = toRuntime(createNeighborStation());
    for (const point of [stop.boarding, stop.arrival, stop.entrance]) {
      const feet = feetAtTile(point.x, point.y);
      expect(canStand(station, feet.x, feet.y)).toBe(true);
      expect(station.portalAt.has(point.y * station.width + point.x)).toBe(false);
    }
    const { dx, dy } = DIR[stop.boarding.facing];
    const interaction = station.interactionAt.get((stop.boarding.y + dy) * station.width + stop.boarding.x + dx);
    expect(interaction?.id).toBe(stop.boarding.interactionId);
    expect(interaction?.eventKey).toBe(stop.boarding.eventKey);
  });
});


it.each([18, 30, 40])('lets the player follow northbound pedestrians across the narrow crossing after %i seconds', warmup => {
  const area = buildWorld().areas.get('town-neighbor')!;
  const life = new AmbientLife(area);
  for (let tick = 0; tick < warmup * 60; tick++) life.advanceBy(1 / 60, { x: -100, y: -100 });
  let player = { x: 215.4, y: 238 };
  for (const walker of life.journeys.walkers.filter(w => w.visible)) {
    expect(pedestrianOverlap(player, walker)).toBeLessThan(1e-7);
  }
  let wait = 0, longestWait = 0, overlap = 0;
  for (let tick = 0; tick < 10 * 60 && player.y > 174; tick++) {
    life.advanceBy(1 / 60, player);
    const next = { x: player.x, y: Math.max(174, player.y - 72 / 60) };
    const blocked = life.blocksPlayer(player, next);
    wait = blocked ? wait + 1 : 0;
    longestWait = Math.max(longestWait, wait);
    if (!blocked) player = next;
    const people = [player, ...life.journeys.walkers.filter(w => w.visible)];
    for (let a = 0; a < people.length; a++) for (let b = a + 1; b < people.length; b++) {
      overlap = Math.max(overlap, pedestrianOverlap(people[a], people[b]));
    }
  }
  expect(player.y).toBe(174);
  expect(longestWait).toBeLessThan(6 * 60);
  expect(overlap).toBeLessThan(1e-7);
});
