import { describe, expect, it } from 'vitest';
import { buildWorld, findPath, validateWorld } from '../src/world';
import { OFFICE_FLOORS, OFFICE_LIFT_KEY, officeFloorId, officeLiftArrival, officeLiftFloor, officeLiftId } from '../src/world/office-tower';
import { TRAIN_NETWORK } from '../src/travel/network';
import { Game } from '../src/session/game';
import { isSolidTile } from '../src/world/runtime';
import { officeLiftConnections } from '../src/world/office-lift-network';
import { officeLabelText } from '../src/world/office-tower';

describe('twelve floor office tower', () => {
  it('connects all floors, reception and lift exits without unreachable objects', () => {
    const world = buildWorld();
    expect(validateWorld(world, { railLinks: TRAIN_NETWORK.railLinks() })).toEqual([]);
    const entrance = world.areas.get('town-neighbor')!.def.portals.find(p => p.id === 'office-enter')!;
    expect(entrance.to.areaId).toBe('office-lobby');
    const exit = world.areas.get('office-lobby')!.def.portals.find(p => p.id === 'office-exit')!;
    expect(exit.to.areaId).toBe('town-neighbor');
    expect(world.areas.get('office-interior')!.interactions.some(i => i.eventKey === 'office.mentor')).toBe(true);
    const signatures = new Set<string>();
    for (const { floor } of OFFICE_FLOORS) {
      const area = world.areas.get(officeFloorId(floor))!;
      const lift = world.areas.get(officeLiftId(floor))!;
      const entry = area.def.portals.find(p => p.id === `office-${floor}f-lift-enter`)!;
      const landing = lift.def.portals.find(p => p.id === `office-${floor}f-lift-exit`)!;
      expect(entry.to.areaId).toBe(lift.def.id);
      expect(landing.to.areaId).toBe(area.def.id);
      expect(lift.interactions.some(i => i.eventKey === OFFICE_LIFT_KEY)).toBe(true);
      expect(findPath(area, landing.to, entry.from)).not.toBeNull();
      expect(findPath(lift, entry.to, landing.from)).not.toBeNull();
      for (const [target, point] of [[lift, entry.to], [area, landing.to]] as const) {
        expect(isSolidTile(target, point.x, point.y)).toBe(false);
        expect(target.portalAt.has(point.y * target.width + point.x)).toBe(false);
      }
      signatures.add(JSON.stringify(area.objects.filter(o => !o.kind.startsWith('office-lift') && o.y > 0).map(({kind,x,y,w,h}) => [kind,x,y,w,h])));
      expect(area.interactions.filter(i => i.kind === 'npc').length).toBeGreaterThanOrEqual(5);
      expect(area.def.portals.some(p => p.id.includes('stairs'))).toBe(false);
      expect(area.objects.find(o => o.kind === 'office-lift-door')).toMatchObject({ w: 3, h: 3 });
      expect(officeLabelText(area.objects.find(o => o.kind === 'office-label' && o.style === `floor-${floor}`)?.style)).toBe(OFFICE_FLOORS[floor - 1].name);
      expect(officeLabelText(area.objects.find(o => o.kind === 'office-lift-display')?.style)).toBe(`${floor}F`);
    }
    expect(signatures.size).toBe(12);
    expect(new Set(officeLiftConnections(world).filter(link => link.from.areaId === officeLiftId(1)).map(link => link.to.areaId)).size).toBe(11);
  });

  it('preserves the selected landing in a save and can return to the same floor', () => {
    const world = buildWorld(), game = new Game(world, { start: officeLiftArrival(1) });
    for (const { floor } of OFFICE_FLOORS) {
      expect(game.warp(officeLiftArrival(floor))).toBe(true);
      const restored = new Game(world, { save: game.serialize() });
      expect(officeLiftFloor(restored.area.def.id)).toBe(floor);
      expect(restored.area.def.portals[0].to.areaId).toBe(officeFloorId(floor));
    }
  });
});
