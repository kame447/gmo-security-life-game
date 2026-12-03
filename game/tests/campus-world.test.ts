import { describe, expect, it } from 'vitest';
import { buildAreaMap } from '../src/minimap/model';
import { resolveGoalLocations } from '../src/minimap/targets';
import { TRAIN_NETWORK } from '../src/travel/network';
import { buildWorld, findPath, validateWorld } from '../src/world';
import { CAMPUS_PLACES } from '../src/world/campus';
import { T } from '../src/world/tiles';

describe('high school, university and office in the neighboring town (Issue #86)', () => {
  it('connects all rooms and people through the live world and railway network', () => {
    expect(validateWorld(buildWorld(), { railLinks: TRAIN_NETWORK.railLinks() })).toEqual([]);
  });

  it.each(CAMPUS_PLACES)('walks from the neighboring station to $name and back out of its room', place => {
    const world = buildWorld(), town = world.areas.get('town-neighbor')!, room = world.areas.get(place.areaId)!;
    const entrance = town.def.portals.find(portal => portal.facilityId === place.id)!;
    expect(findPath(town, { x: 24, y: 45 }, entrance.from)).not.toBeNull();
    const exit = room.def.portals[0];
    expect(findPath(room, entrance.to, exit.from)).not.toBeNull();
    expect(exit.to).toMatchObject({ areaId: town.def.id, x: entrance.from.x, y: entrance.from.y + 1 });
    expect(room.interactions.filter(person => person.kind === 'npc').length).toBeGreaterThanOrEqual(2);
  });

  it('gives the university its own building and the university and office white rooms, keeping the high school as is', () => {
    const world = buildWorld(), town = world.areas.get('town-neighbor')!;
    const building = (id: string) => town.def.objects.find(object => object.facilityId === id && object.solid)!;
    expect(building('high-school')).toMatchObject({ kind: 'school' });
    expect(building('high-school').style).toBeUndefined();
    expect(building('university')).toMatchObject({ kind: 'school', style: 'university' });
    expect(world.areas.get('high-school-interior')!.def.surfaces).toBeUndefined();
    for (const areaId of ['university-interior', 'office-interior']) {
      const area = world.areas.get(areaId)!.def, surfaces = area.surfaces!;
      expect(surfaces.palette, areaId).toEqual(['floor-office-white', 'wall-shop-white']);
      expect(surfaces.cells, areaId).toHaveLength(area.width * area.height);
      area.ground.forEach((tile, i) => expect(surfaces.cells[i], `${areaId} ${i}`).toBe(tile === T.FLOOR_CLASS ? 1 : tile === T.WALL ? 2 : 0));
    }
  });

  it.each(CAMPUS_PLACES)('keeps the route to $name visible before and after the train ride', place => {
    const world = buildWorld();
    const goals = { pending: [place.id], done: [], targets: [{ id: place.id, areaIds: [place.areaId] }] };
    const locations = (areaId: string) => {
      const area = world.areas.get(areaId)!;
      return resolveGoalLocations(world, area, buildAreaMap(area, world.facilities.values()).markers, goals);
    };
    const stationDoor = world.areas.get('town-main')!.def.portals.find(portal => portal.id === 'station-enter')!.from;
    expect(locations('town-main')).toEqual([{ id: place.id, x: stationDoor.x + (stationDoor.w ?? 1) / 2, y: stationDoor.y + .5 }]);
    const boarding = TRAIN_NETWORK.railLinks().find(link => link.from.areaId === 'station-main-interior' && link.to.areaId === 'station-neighbor-interior')!.from;
    expect(locations('station-main-interior')).toEqual([{ id: place.id, x: boarding.x + .5, y: boarding.y + .5 }]);
    const door = world.areas.get('town-neighbor')!.def.portals.find(portal => portal.facilityId === place.id)!.from;
    expect(locations('town-neighbor')).toEqual([{ id: place.id, x: door.x + (door.w ?? 1) / 2, y: door.y + .5 }]);
    expect(locations(place.areaId)).toEqual([]);
  });
});
