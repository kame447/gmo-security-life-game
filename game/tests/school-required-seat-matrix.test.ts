import { describe, expect, it } from 'vitest';
import { ClassroomPupils } from '../src/app/classroom-pupils';
import { feetAtTile } from '../src/core/coords';
import { LifeState } from '../src/events/life-state';
import { juniorHighClassroomActors } from '../src/story/jh-classrooms';
import { JH_ADMISSIONS } from '../src/story/experience/jh-admissions';
import { activeExperiencePlacements, installExperiencePlacements } from '../src/story/experience/registry';
import { buildWorld } from '../src/world';
import { CLASS_SEAT_ROOMS, classroomScene } from '../src/world/school-class-seating';

describe('all active classrooms fill required seats after re-entry', () => {
  it.each(CLASS_SEAT_ROOMS.flatMap(id =>
    ['lesson', 'exam'].map(phase => [id, phase] as const),
  ))('fills every non-reserved seat without overlaps in %s (%s)', (id, phase) => {
    const world = buildWorld();
    if (id === 'school-classroom-2-1' || id === 'school-classroom-3-1') {
      const stepId = id.endsWith('2-1') ? JH_ADMISSIONS.schoolLife : JH_ADMISSIONS.application;
      installExperiencePlacements(world, activeExperiencePlacements(juniorHighClassroomActors([stepId]), { stageId: 'junior-high', stepId }, new LifeState()));
    }
    const area = world.areas.get(id);
    expect(area).toBeDefined();
    if (!area) throw new Error(`Classroom missing: ${id}`);
    const pupils = new ClassroomPupils(), feet = feetAtTile(1, 1);
    pupils.update(0.1, area, feet, false, 'dismissal');
    pupils.leave();
    const scene = phase === 'exam' ? classroomScene('story.hs.career-exam') : classroomScene('story.hs.arrival.hr', true);
    expect(scene).toBe(phase);
    pupils.update(0.1, area, feet, false, scene);
    const chairs = area.objects.filter(o => o.kind === 'chair-wood' && o.w === 1 && o.h === 1);
    const seated = area.interactions.filter(a => a.kind === 'npc' && a.sprite?.endsWith('-seated'));
    expect(chairs.length).toBeGreaterThan(5);
    expect(new Set(seated.map(a => `${a.x},${a.y}`)).size).toBe(seated.length);
    for (const chair of chairs) {
      const occupant = area.interactionAt.get(chair.y * area.width + chair.x);
      expect(occupant, `${id} required seat ${chair.x},${chair.y}`).toBeDefined();
      if (occupant?.kind === 'npc') expect(occupant.sprite).toMatch(/-seated$/);
      else expect(occupant?.eventKey).toMatch(/classroom\.seat|exam-seat/);
    }
  });
});
