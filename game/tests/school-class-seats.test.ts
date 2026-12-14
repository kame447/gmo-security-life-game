import { describe, expect, it } from 'vitest';
import { TILE, feetAtTile } from '../src/core/coords';
import { ClassroomPupils } from '../src/app/classroom-pupils';
import { buildWorld } from '../src/world';
import { juniorHighClassroomActors } from '../src/story/jh-classrooms';
import { JH_ADMISSIONS } from '../src/story/experience/jh-admissions';
import { activeExperiencePlacements, installExperiencePlacements } from '../src/story/experience/registry';
import { LifeState } from '../src/events/life-state';
import { findPath } from '../src/world/path';
import { CLASS_SEAT_ROOMS, classroomScene, pupilPlace, type ClassroomScene } from '../src/world/school-class-seating';

const rooms = ['school-classroom-interior', 'high-school-interior', 'school-classroom-3-2', 'high-school-classroom-2-1'];
const far = feetAtTile(1, 1);

describe('classroom seats', () => {
  it.each(rooms)('seats a distinct pupil on every desk chair except the protagonist\'s in %s', id => {
    const area = buildWorld().areas.get(id);
    if (!area) return;
    const chairs = area.objects.filter(o => o.kind === 'chair-wood');
    const sitters = area.interactions.filter(a => a.kind === 'npc' && a.sprite?.endsWith('-seated'));
    expect(new Set(sitters.map(a => `${a.x},${a.y}`)).size).toBe(sitters.length);
    const own = area.interactions.filter(a => a.eventKey.endsWith('classroom.seat'));
    const empty = chairs.filter(c => !sitters.some(s => s.x === c.x && s.y === c.y) && !own.some(s => s.x === c.x && s.y === c.y));
    // Only the high-school examination seat is reserved besides the protagonist's own seat.
    expect(empty.length).toBeLessThanOrEqual(id === 'high-school-interior' ? 1 : 0);
    for (const s of own) expect(sitters.some(a => a.x === s.x && a.y === s.y)).toBe(false);
  });

  it('decides the scene from the story step and the protagonist\'s seat', () => {
    expect(classroomScene('story.jh.admissions.exam')).toBe('exam');
    expect(classroomScene('story.hs.career-exam')).toBe('exam');
    expect(classroomScene('story.hs.lesson')).toBe('lesson');
    expect(classroomScene('story.jh.club')).toBe('dismissal');
    expect(classroomScene('story.hs.arrival.x')).toBe('arrival');
    expect(classroomScene(undefined)).toBe('break');
    expect(classroomScene(undefined, true)).toBe('lesson');
    expect(classroomScene('story.jh.club', true)).toBe('dismissal');
    // Club experience day: waiting to sit is arrival, seated is a lesson, after the lesson is dismissal.
    expect(classroomScene('story.jh.club', false, true)).toBe('arrival');
    expect(classroomScene('story.jh.club', true, true)).toBe('lesson');
    expect(classroomScene('story.jh.club', false, false)).toBe('dismissal');
    for (const scene of ['lesson', 'exam'] as ClassroomScene[]) for (let i = 0; i < 20; i++) expect(pupilPlace(scene, i)).toBe('seat');
    expect(new Set([0, 1, 2, 3].map(i => pupilPlace('break', i)))).toEqual(new Set(['seat', 'aisle']));
  });

  it.each(['school-classroom-interior', 'high-school-interior', 'school-classroom-2-1', 'school-classroom-3-1'])('switches scenes without blocking the seat, the doors or the paths in %s', id => {
    const world = buildWorld();
    if (id === 'school-classroom-2-1' || id === 'school-classroom-3-1') {
      const stepId = id === 'school-classroom-2-1' ? JH_ADMISSIONS.schoolLife : JH_ADMISSIONS.application;
      installExperiencePlacements(world, activeExperiencePlacements(juniorHighClassroomActors([stepId]), { stageId: 'junior-high', stepId }, new LifeState()));
    }
    const area = world.areas.get(id)!;
    expect(CLASS_SEAT_ROOMS).toContain(id);
    const pupils = new ClassroomPupils();
    const fixedSeats = new Map(area.interactions.filter(a => a.eventKey.includes('.pupil.')).map(a => [a.id, `${a.x},${a.y}`]));
    pupils.update(0.1, area, far, false, 'lesson');
    // Inspect all live pupils, including the additional seat fillers, not the immutable definitions.
    const actors = area.interactions.filter(a => a.eventKey.includes('.pupil.'));
    expect(actors.length).toBeGreaterThanOrEqual(fixedSeats.size);
    for (const [id, seat] of fixedSeats) {
      const actor = actors.find(a => a.id === id);
      expect(actor && `${actor.x},${actor.y}`).toBe(seat);
    }
    const home = actors.map(a => `${a.x},${a.y}`);
    const ownSeat = area.interactions.find(a => a.eventKey.endsWith('classroom.seat'))!;
    const door = area.def.portals.map(p => p.from);
    const check = () => {
      const tiles = actors.filter(a => area.interactionAt.get(a.y * area.width + a.x) === a);
      expect(new Set(tiles.map(a => `${a.x},${a.y}`)).size).toBe(tiles.length);
      for (const a of tiles) expect(area.solid[a.y * area.width + a.x]).toBe(1);
      // A pupil leaving may be on one door's doorstep for a moment, but the other door and the seat stay reachable.
      expect(door.some(d => findPath(area, { x: d.x, y: d.y - 1 }, { x: ownSeat.x + 1, y: ownSeat.y }) !== null), `${id} door to own seat`).toBe(true);
    };
    const run = (scene: ClassroomScene, seconds: number) => {
      for (let t = 0; t < seconds; t += 0.1) { pupils.update(0.1, area, far, false, scene); check(); }
    };
    check();
    expect(actors.every(a => a.sprite?.endsWith('-seated'))).toBe(true);
    run('break', 20);
    expect(actors.some(a => !a.sprite?.endsWith('-seated'))).toBe(true);
    expect(actors.some(a => a.sprite?.endsWith('-seated'))).toBe(true);
    run('lesson', 20);
    expect(actors.map(a => `${a.x},${a.y}`)).toEqual(home);
    expect(actors.every(a => a.sprite?.endsWith('-seated') && area.interactionAt.get(a.y * area.width + a.x) === a)).toBe(true);
    run('dismissal', 60);
    const left = actors.filter(a => area.interactionAt.get(a.y * area.width + a.x) !== a);
    expect(left.length).toBeGreaterThan(actors.length / 2);
    run('lesson', 60);
    expect(actors.every(a => a.sprite?.endsWith('-seated') && area.interactionAt.get(a.y * area.width + a.x) === a)).toBe(true);
  });

  it('never steps next to the protagonist and leaves other rooms alone', () => {
    const world = buildWorld(), area = world.areas.get('school-classroom-interior')!;
    const pupils = new ClassroomPupils();
    const player = { x: 8 * TILE + 8, y: 5 * TILE + 8 };
    pupils.update(0.1, area, player, false, 'lesson');
    for (let t = 0; t < 30; t += 0.1) {
      pupils.update(0.1, area, player, false, 'break');
      for (const a of area.interactions.filter(i => i.eventKey.includes('.pupil.') && !i.sprite?.endsWith('-seated'))) {
        expect(Math.max(Math.abs(a.x - 8), Math.abs(a.y - 5))).toBeGreaterThan(1);
      }
    }
    const other = world.areas.get('school-classroom-3-1')!;
    const before = other.interactions.map(a => `${a.x},${a.y},${a.sprite}`);
    pupils.update(0.1, other, far, false, 'dismissal');
    pupils.update(5, other, far, false, 'dismissal');
    expect(other.interactions.map(a => `${a.x},${a.y},${a.sprite}`)).toEqual(before);
  });

  it('keeps the pupils quiet during an exam', () => {
    const area = buildWorld().areas.get('school-classroom-interior')!;
    const pupils = new ClassroomPupils();
    pupils.update(0.1, area, far, false, 'lesson');
    const actors = area.interactions.filter(a => a.eventKey.includes('.pupil.'));
    const original = actors.map(a => a.lines);
    pupils.update(0.1, area, far, false, 'exam');
    expect(actors.every(a => a.lines.length === 1 && a.lines[0].includes('試験中'))).toBe(true);
    pupils.update(0.1, area, far, false, 'lesson');
    expect(actors.map(a => a.lines)).toEqual(original);
  });
});
