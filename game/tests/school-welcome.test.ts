import { describe, expect, it } from 'vitest';
import { DIR } from '../src/core/coords';
import { backgroundDialogue } from '../src/life/background-dialogue';
import { characterProfile, hasAuthoredCharacter } from '../src/render/people/profiles';
import { createSchoolEntrance, createSchoolGym } from '../src/world/school-campus';
import { SCHOOL_GYM, SCHOOL_HALL } from '../src/world/school-layout';
import { findPath } from '../src/world';
import { toRuntime } from '../src/world/runtime';

describe.each(['school', 'high-school'] as const)('%s welcome day', prefix => {
  it('keeps every entrance, classroom and service reachable around the welcome crowd', () => {
    for (const welcome of [false, true]) {
      const hall = toRuntime(createSchoolEntrance(prefix, welcome));
      const entry = { x: SCHOOL_HALL.entryDoor.x, y: SCHOOL_HALL.entryDoor.y - 2 };
      expect(hall.interactions.filter(actor => actor.kind === 'npc').length).toBeGreaterThanOrEqual(10);
      for (const portal of hall.def.portals) expect(findPath(hall, entry, portal.from), portal.id).not.toBeNull();
      for (const actor of hall.interactions) {
        expect(Object.values(DIR).some(({ dx, dy }) => findPath(hall, entry, { x: actor.x + dx, y: actor.y + dy }) !== null), actor.id).toBe(true);
      }
      for (let x = 5; x <= 66; x++) for (const y of [4, 6]) expect(hall.solid[y * hall.width + x], `${x},${y}`).toBe(0);
    }
  });

  it('removes the first-day flowers and instructions after the welcome day', () => {
    const special = createSchoolEntrance(prefix, true), ordinary = createSchoolEntrance(prefix, false);
    expect(special.objects.filter(object => object.kind === 'school-flowers')).toHaveLength(4);
    expect(special.interactions.some(actor => actor.id.endsWith('-welcome-guide'))).toBe(true);
    expect(ordinary.objects.some(object => object.kind.startsWith('school-ceremony') || object.kind === 'school-flowers')).toBe(false);
    expect(ordinary.interactions.some(actor => actor.id.includes('-welcome-'))).toBe(false);
    for (const actor of special.interactions.filter(actor => actor.kind === 'npc')) {
      const lines = backgroundDialogue(actor, special.id, { stage: prefix === 'school' ? 'junior-high' : 'high-school',
        stepId: prefix === 'school' ? 'story.jh.entrance' : 'story.hs.entrance' }, 'entrance') ?? actor.lines;
      expect(lines, actor.id).toEqual(actor.lines);
      expect(hasAuthoredCharacter(actor.sprite!, actor.id), actor.id).toBe(true);
    }
  });

  it('seats a complete grade with the protagonist in the central first class and accessible aisles', () => {
    const gym = toRuntime(createSchoolGym(prefix, true));
    const students = gym.interactions.filter(actor => actor.id.includes('-pupil-'));
    expect([gym.width, gym.height]).toEqual([SCHOOL_GYM.width, SCHOOL_GYM.height]);
    expect(students).toHaveLength(71);
    expect(students.filter(actor => actor.id.includes('-class-1-'))).toHaveLength(23);
    for (const section of [2, 3]) expect(students.filter(actor => actor.id.includes(`-class-${section}-`))).toHaveLength(24);
    expect(new Set(students.map(actor => characterProfile(actor.sprite!, { actorId: actor.id }).identity)).size).toBe(71);
    for (const actor of gym.interactions) {
      expect(Object.values(DIR).some(({ dx, dy }) => findPath(gym, SCHOOL_GYM.entry, { x: actor.x + dx, y: actor.y + dy }) !== null), actor.id).toBe(true);
    }
    const ownSeat = gym.interactions.find(actor => actor.eventKey.endsWith('gym.seat'))!;
    expect(ownSeat).toMatchObject({ x: 21, y: 16 });
    const firstClass = students.filter(actor => actor.id.includes('-class-1-'));
    expect(firstClass.every(actor => actor.x >= 17 && actor.x <= 23)).toBe(true);
    expect(gym.objects.find(object => object.kind === 'school-ceremony-sign' && object.style === 'class-1-1'))
      .toMatchObject({ x: 17, y: 25 });
    expect(students.some(actor => actor.x === ownSeat.x && actor.y === ownSeat.y)).toBe(false);
    expect(gym.objects.some(object => object.kind === 'school-stage')).toBe(true);
    expect(gym.objects.some(object => object.kind === 'campus-lectern')).toBe(true);
    expect(gym.objects.filter(object => object.kind === 'school-flowers')).toHaveLength(2);
  });
});
