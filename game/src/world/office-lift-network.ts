import type { SpawnPoint } from '../core/types.ts';
import { interactionFacing, isSolidTile, type World } from './runtime.ts';

export const OFFICE_LIFT_KEY = 'office.elevator.panel';
export const officeLiftId = (floor: number): string => `office-elevator-${floor}`;
export function officeLiftFloor(areaId: string): number | undefined {
  const match = /^office-elevator-([1-9]|1[012])$/.exec(areaId);
  return match ? Number(match[1]) : undefined;
}
export const officeLiftArrival = (floor: number): SpawnPoint => ({ areaId: officeLiftId(floor), x: 3, y: 3, facing: 'up' });

/** An elevator is optional travel via the actual operation panel, not an automatic portal.
 * The same directed links are used by map validation and navigation. */
export function officeLiftConnections(world: World) {
  const landings = [...world.areas.values()].flatMap(area => {
    const floor = officeLiftFloor(area.def.id);
    if (floor === undefined) return [];
    const arrival = officeLiftArrival(floor);
    const panel = area.interactions.find(i => i.eventKey === OFFICE_LIFT_KEY);
    if (!panel || isSolidTile(area, arrival.x, arrival.y) || area.portalAt.has(arrival.y * area.width + arrival.x)) return [];
    const stands = Array.from({ length: panel.w ?? 1 }, (_, offset) => ({ areaId: area.def.id, x: panel.x + offset, y: panel.y + 1 }))
      .filter(p => !isSolidTile(area, p.x, p.y) && !area.portalAt.has(p.y * area.width + p.x) &&
        interactionFacing(area, p.x, p.y, 'up')?.id === panel.id);
    return [{ floor, arrival, panel, stands }];
  });
  return landings.flatMap(source => source.stands.flatMap(from => landings.filter(dest => dest.floor !== source.floor)
    .map(dest => ({ from, to: dest.arrival, panel: source.panel }))));
}
