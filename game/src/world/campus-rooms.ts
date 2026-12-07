import type { Facing } from '../core/coords';
import type { AreaDef, ObjectDef, PortalDef } from '../core/types';
import { room } from './indoor-room';
import { T } from './tiles';

/** Shared construction details; each department still has its own authored floor plan. */
export function campusRoom(id: string, name: string, width: number, height: number, wood = false): AreaDef {
  const area = room(id, name, width, wood ? T.FLOOR_WOOD : T.FLOOR_CLASS, height);
  area.ground.fill(T.WALL_TOP, (height - 1) * width);
  if (!wood) area.surfaces = { palette: ['floor-office-white', 'wall-shop-white'],
    cells: area.ground.map(tile => tile === T.FLOOR_CLASS ? 1 : tile === T.WALL ? 2 : 0) };
  return area;
}

export function campusFixture(a: AreaDef, kind: string, x: number, y: number, w = 1, h = 1,
  facing: Facing = 'down', solid = true, style?: string): ObjectDef {
  const storedStyle = style && (kind === 'campus-room-sign' || kind === 'campus-directory')
    ? `campus-sign-${style.toLowerCase()}` : style;
  const o: ObjectDef = { id: `${a.id}-${kind}-${x}-${y}`, kind, x, y, w, h, facing, solid,
    layer: solid ? 'sorted' : 'decal', ...(storedStyle ? { style: storedStyle } : {}) };
  a.objects.push(o);
  return o;
}

export function campusPortal(a: AreaDef, id: string, from: PortalDef['from'], to: PortalDef['to'], facilityId?: string): void {
  for (let dx = 0; dx < (from.w ?? 1); dx++) {
    const cell = from.y * a.width + from.x + dx;
    a.ground[cell] = T.MAT;
    if (a.surfaces) a.surfaces.cells[cell] = 0;
  }
  campusFixture(a, 'school-door', from.x, from.y, from.w ?? 1, 1, from.y < 2 ? 'down' : 'up', false);
  a.portals.push({ id, from, to, ...(facilityId ? { facilityId } : {}) });
}

export function campusNotice(a: AreaDef, x: number, y: number, w: number, name: string, lines: string[], code: string, freestanding = false): void {
  campusFixture(a, freestanding ? 'campus-directory' : 'campus-room-sign', x, y, w, 1, 'down', freestanding, code);
  a.interactions.push({ id: `${a.id}-notice-${x}-${y}`, kind: 'sign', name, x, y, w, solid: freestanding,
    eventKey: `${a.id}.notice.${x}.${y}`, lines });
}

export function campusPerson(a: AreaDef, id: string, name: string, x: number, y: number, sprite: string,
  eventKey: string, lines: string[], facing: Facing = 'down'): void {
  a.interactions.push({ id, kind: 'npc', name, x, y, sprite, eventKey, lines, facing, solid: true });
}

export function campusChair(a: AreaDef, x: number, y: number, facing: Facing, occupied = false, office = false): void {
  campusFixture(a, office ? 'office-chair' : 'chair-wood', x, y, 1, 1, facing, !occupied, 'campus-seat');
}

export function campusWall(a: AreaDef, x: number, y: number, w: number, h = 1): void {
  for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) {
    const cell = (y + dy) * a.width + x + dx;
    a.ground[cell] = T.WALL_TOP;
    if (a.surfaces) a.surfaces.cells[cell] = 0;
  }
}
