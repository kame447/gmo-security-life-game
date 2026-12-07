import { describe, expect, it } from 'vitest';
import { DIR } from '../src/core/coords';
import { buildWorld, findPath } from '../src/world';
import { createSchoolEntrance } from '../src/world/school-campus';
import { SCHOOL_CLASSROOM, SCHOOL_HALL } from '../src/world/school-layout';
import { toRuntime } from '../src/world/runtime';
import { validateDocument } from '../src/editor/schema';
import { worldDocument } from '../src/world-editor/document';
import { trustedContext, worldRailLinks } from '../src/world-editor/trusted-context';

const world = buildWorld(undefined, { includeHighSchoolPreview: true });

describe('high-school interior identity', () => {
  it('exports the playable world with school floor and back-wall finishes accepted by the editor', () => {
    const playableWorld = buildWorld();
    expect(validateDocument(worldDocument(playableWorld), trustedContext(playableWorld, worldRailLinks(playableWorld)))).toEqual([]);
  });

  it('uses different classroom equipment while retaining saved seats, desks and doors', () => {
    const junior = world.areas.get('school-classroom-interior')!, high = world.areas.get('high-school-interior')!;
    expect([high.width, high.height]).toEqual([junior.width, junior.height]);
    expect(high.def.portals.map(portal => portal.from)).toEqual(junior.def.portals.map(portal => portal.from));
    const ownSeat = SCHOOL_CLASSROOM.ownSeat;
    expect(high.interactions.find(actor => actor.eventKey === 'school.high.classroom.seat')).toMatchObject({ x: ownSeat.x, y: ownSeat.y });
    expect(high.objects.find(object => object.kind === 'chair-wood' && object.x === ownSeat.x && object.y === ownSeat.y)?.facing).toBe(ownSeat.facing);
    expect(high.interactions.find(actor => actor.eventKey === 'school.high.teacher')).toMatchObject(SCHOOL_CLASSROOM.teacher);
    expect(high.objects.filter(object => object.kind === 'sdesk').map(({ x, y, w, h }) => ({ x, y, w, h })))
      .toEqual(junior.objects.filter(object => object.kind === 'sdesk').map(({ x, y, w, h }) => ({ x, y, w, h })));
    expect(high.objects.map(object => object.kind)).toEqual(expect.arrayContaining([
      'high-school-teaching-board', 'high-school-lockers', 'high-school-study-counter', 'high-school-print-station', 'high-school-teacher-console',
    ]));
    expect(junior.objects.some(object => object.kind.startsWith('high-school-'))).toBe(false);
    expect(high.def.surfaces?.palette).not.toEqual(junior.def.surfaces?.palette);
  });

  it('lets pupils reach all high-school equipment and both classroom exits', () => {
    const classrooms = [...world.areas.values()].filter(area => area.def.id === 'high-school-interior'
      || /^(high-school|school-preview-high-school)-classroom-/.test(area.def.id));
    expect(classrooms.length).toBeGreaterThanOrEqual(18);
    for (const area of classrooms) {
      const start = { x: SCHOOL_CLASSROOM.frontDoor.x, y: SCHOOL_CLASSROOM.frontDoor.y - 2 };
      for (const portal of area.def.portals) expect(findPath(area, start, portal.from), portal.id).not.toBeNull();
      for (const item of area.interactions.filter(actor => actor.eventKey.includes('.equipment.'))) {
        const sides = Array.from({ length: item.w ?? 1 }, (_, dx) => [
          { x: item.x + dx, y: item.y - 1 }, { x: item.x + dx, y: item.y + (item.h ?? 1) },
        ]).flat();
        for (let dy = 0; dy < (item.h ?? 1); dy++) sides.push({ x: item.x - 1, y: item.y + dy }, { x: item.x + (item.w ?? 1), y: item.y + dy });
        expect(sides.some(tile => findPath(area, start, tile)), `${area.def.id}/${item.name}`).toBe(true);
      }
    }
  });

  it.each([false, true])('keeps the foyer and two procession lanes accessible (welcome %s)', welcome => {
    const area = toRuntime(createSchoolEntrance('high-school', welcome));
    const start = { x: SCHOOL_HALL.entryDoor.x, y: SCHOOL_HALL.entryDoor.y - 2 };
    expect(area.objects.some(object => object.kind === 'high-school-achievement-case')).toBe(true);
    expect(area.objects.some(object => object.kind === 'high-school-directory')).toBe(true);
    for (let x = 5; x <= 66; x++) for (const y of [4, 6]) expect(area.solid[y * area.width + x], `${x},${y}`).toBe(0);
    for (const portal of area.def.portals) expect(findPath(area, start, portal.from), portal.id).not.toBeNull();
    for (const actor of area.interactions.filter(actor => actor.kind === 'npc')) {
      expect(Object.values(DIR).some(({ dx, dy }) => findPath(area, start, { x: actor.x + dx, y: actor.y + dy })), actor.id).toBe(true);
    }
  });
});
