import type { SpawnPoint } from '../core/types.ts';
import { interactionFacing, isAccessible, isSolidTile, neighbors, type World } from './runtime.ts';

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
    const stands = Array.from({ length: panel.w ?? 1 }, (_, offset) => ({ areaId: area.def.id, x: panel.x + offset, y: panel.y + (panel.h ?? 1) }))
      .filter(p => !isSolidTile(area, p.x, p.y) && !area.portalAt.has(p.y * area.width + p.x) &&
        interactionFacing(area, p.x, p.y, 'up')?.id === panel.id);
    return [{ floor, arrival, panel, stands }];
  });
  return landings.flatMap(source => source.stands.flatMap(from => landings.filter(dest => dest.floor !== source.floor)
    .map(dest => ({ from, to: dest.arrival, panel: source.panel }))));
}

/** Every lobby arrival must reach the lift, street exit, and interactions on foot. */
export function officeLobbyArrivalIssues(world: World): string[] {
  const lobby = world.areas.get('office-lobby');
  if (!lobby) return [];
  const arrivals = [...world.areas.values()].flatMap(area => area.def.portals.map(p => p.to)).filter(p => p.areaId === lobby.def.id);
  const errors: string[] = [];
  for (const arrival of arrivals) {
    if (isSolidTile(lobby, arrival.x, arrival.y)) continue;
    const seen = new Set<number>();
    const queue = [arrival];
    for (let i = 0; i < queue.length; i++) {
      const p = queue[i];
      if (isSolidTile(lobby, p.x, p.y)) continue;
      const index = p.y * lobby.width + p.x;
      if (seen.has(index)) continue;
      seen.add(index);
      if (!lobby.portalAt.has(index)) queue.push(...neighbors(p).map(n => ({...arrival, ...n})));
    }
    if (lobby.def.portals.some(portal => !Array.from({length: portal.from.w ?? 1}, (_, x) =>
      portal.from.y * lobby.width + portal.from.x + x).some(index => seen.has(index))) ||
      lobby.interactions.some(interaction => !isAccessible(lobby, interaction, seen))) {
      errors.push(`Unreachable lobby route from ${arrival.x},${arrival.y}`);
    }
  }
  return errors;
}
