import { describe, expect, it } from 'vitest';
import { ALL_STORE_CONTACTS, NEIGHBOR_STORE_CONTACTS } from '../src/data/stores';
import { validateStoreContacts } from '../src/stores/validate';
import { buildWorld, findPath } from '../src/world';
import { NEIGHBOR_LIVING_FACILITIES, NEIGHBOR_HOME_START } from '../src/world/neighbor-living';
import { canStand } from '../src/map/explorer';
import { feetAtTile } from '../src/core/coords';

describe('neighbor town living facilities', () => {
  it('connects all shops and preserves their catalog and clerk contracts', () => {
    const world = buildWorld();
    expect(validateStoreContacts(world, ALL_STORE_CONTACTS)).toEqual([]);
    expect(NEIGHBOR_STORE_CONTACTS).toHaveLength(3);
    const town = world.areas.get('town-neighbor')!;
    const school = town.def.portals.find(p => p.facilityId === 'university')!;
    for (const facility of NEIGHBOR_LIVING_FACILITIES) {
      const entrance = town.def.portals.find(p => p.facilityId === facility.id)!;
      const room = world.areas.get(entrance.to.areaId)!;
      expect(findPath(town, school.from, entrance.from), facility.id).not.toBeNull();
      expect(findPath(room, entrance.to, room.def.portals[0].from), facility.id).not.toBeNull();
      expect(room.def.portals[0].to.areaId).toBe(town.def.id);
    }
    const home = world.areas.get(NEIGHBOR_HOME_START.areaId)!;
    const {x, y} = feetAtTile(NEIGHBOR_HOME_START.x, NEIGHBOR_HOME_START.y);
    expect(canStand(home, x, y)).toBe(true);
  });
});
