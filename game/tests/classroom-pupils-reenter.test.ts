import { describe, expect, it } from 'vitest';
import { feetAtTile } from '../src/core/coords';
import { ClassroomPupils } from '../src/app/classroom-pupils';
import { installExperiencePlacements } from '../src/story/experience/registry';
import { buildWorld } from '../src/world';

describe('classroom pupils on re-entering', () => {
  it('match the scene at once when the player comes back after it changed', () => {
    const area = buildWorld().areas.get('school-classroom-interior')!;
    const far = feetAtTile(1, 1);
    const pupils = new ClassroomPupils();
    const ids = new Set(area.interactions.filter(a => a.eventKey.includes('.pupil.')).map(a => a.id));
    pupils.update(0.1, area, far, false, 'exam');
    const actors = area.interactions.filter(a => ids.has(a.id));
    const present = () => actors.filter(a => area.interactionAt.get(a.y * area.width + a.x) === a).length;
    expect(present()).toBe(actors.length);
    // The player leaves, the scene becomes after-school, and the player returns.
    pupils.leave();
    pupils.update(0.1, area, far, false, 'dismissal');
    expect(present()).toBeLessThan(actors.length);
    // Nobody keeps walking out afterwards: the state was settled on entering.
    const settled = present();
    pupils.update(5, area, far, false, 'dismissal');
    expect(present()).toBe(settled);
  });
});

describe('classroom seats', () => {
  it.each(['school-classroom-interior', 'high-school-interior'])('leaves no empty chair except the protagonist\'s in %s', id => {
    const area = buildWorld().areas.get(id)!;
    new ClassroomPupils().update(0.1, area, feetAtTile(1, 1), false, 'lesson');
    const chairs = area.objects.filter(o => o.kind === 'chair-wood' && o.w === 1 && o.h === 1);
    const empty = chairs.filter(c => !area.interactionAt.has(c.y * area.width + c.x));
    expect(empty).toEqual([]);
  });
});

describe('classroom seat fillers', () => {
  it('never change the shared room definition', () => {
    const area = buildWorld().areas.get('high-school-interior')!;
    const before = area.def.interactions.length;
    new ClassroomPupils().update(0.1, area, feetAtTile(1, 1), false, 'lesson');
    expect(area.def.interactions.length).toBe(before);
    expect(area.interactions.length).toBeGreaterThan(before);
  });

  it('do not leak into a room rebuilt by a story placement (the exam seat stays free)', () => {
    const world = buildWorld();
    const area = world.areas.get('high-school-interior')!;
    new ClassroomPupils().update(0.1, area, feetAtTile(1, 1), false, 'lesson');
    const seat = { id: 'jh-admissions-seat', eventKey: 'school.high.exam-seat', kind: 'object' as const, solid: false, x: 6, y: 9, w: 2, h: 1, name: '席', lines: ['x'] };
    installExperiencePlacements(world, [{ at: { stageId: 'junior-high', stepIds: [] }, areaId: 'high-school-interior', interaction: seat }]);
    const rebuilt = world.areas.get('high-school-interior')!;
    expect(rebuilt.solid[9 * rebuilt.width + 7]).toBe(0);
    expect(rebuilt.interactions.some(item => item.eventKey.includes('.pupil.seat.'))).toBe(false);
  });
});

it('rebuilds a classroom from its original seats after pupils stand or move', () => {
  const world = buildWorld();
  const id = 'high-school-interior';
  const area = world.areas.get(id)!;
  const seats = area.def.interactions.filter(a => a.eventKey.includes('.pupil.')).map(a => ({ id: a.id, x: a.x, y: a.y, sprite: a.sprite }));
  const pupils = new ClassroomPupils();
  pupils.update(0.1, area, feetAtTile(1, 1), false, 'arrival');
  expect(area.interactions.some(a => seats.some(s => s.id === a.id && (s.x !== a.x || s.y !== a.y)))).toBe(true);
  const restore = installExperiencePlacements(world, [{ at: { stageId: 'junior-high', stepIds: [] }, areaId: id }]);
  const rebuilt = world.areas.get(id)!;
  expect(rebuilt.interactions.filter(a => seats.some(s => s.id === a.id)).map(a => ({ id: a.id, x: a.x, y: a.y, sprite: a.sprite }))).toEqual(seats);
  restore();
  expect(world.areas.get(id)).toBe(area);
});
