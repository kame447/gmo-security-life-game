import { expect, it } from 'vitest';
import { JH_COURSES } from '../src/story/experience/jh-admissions';
import { jhAdmissionsRegistration } from '../src/story/experience/jh-registration';
import { STORY_PLACES } from '../src/story/config';
import { buildWorld } from '../src/world';
import { isSolidTile } from '../src/world/runtime';
import { arrivalCompanion } from '../src/app/companion-follower';

const registration = jhAdmissionsRegistration(STORY_PLACES);

it('names the first-day classmates in katakana and dresses them in the high school uniform', () => {
  expect(JH_COURSES.map(course => course.firstDay.classmate)).toEqual(['シオリ', 'ナギ', 'ミオ']);
  for (const course of JH_COURSES) {
    expect(course.firstDay.classmate).toMatch(/^[ァ-ヶー]+$/);
    expect(course.voices[0].name).toBe(`${course.firstDay.classmate}・1年`);
  }
  const meets = registration.placements.filter(p => /^story\.hs\.arrival\.[a-z]+\.meet$/.test(p.interaction.id));
  expect(meets).toHaveLength(3);
  for (const p of meets) expect(p.interaction.sprite).toMatch(/^hs-student/);
});

it('lets the classmate walk with the player after the greeting until the classroom, instead of staying at the meeting point', () => {
  for (const course of JH_COURSES) {
    const meetId = `story.hs.arrival.${course.id}.meet`, arriveId = `story.hs.arrival.${course.id}.classroom`;
    const at = (stepId: string) => registration.placements
      .filter(p => p.at.stepIds?.includes(stepId) && p.interaction.name === course.firstDay.classmate);
    expect(at(meetId).map(p => p.interaction.id)).toEqual([meetId]);
    // 話しかけた後は待ち合わせの場所に残さず、教室にだけ置く（教室までは app/companion-follower.ts がついて歩かせる）。
    const after = at(arriveId);
    expect(after.map(p => p.areaId)).toEqual([STORY_PLACES.highSchool.areaIds[0]]);
    expect(after[0].interaction.sprite).toBe(course.firstDay.classmateSprite);
    expect(arrivalCompanion(arriveId)).toEqual({ id: `story.hs.arrival.${course.id}.companion`,
      name: course.firstDay.classmate, sprite: course.firstDay.classmateSprite });
    expect(arrivalCompanion(meetId)).toBeUndefined();
  }
});

it('places the first-day classmate on a free classroom tile after the school layout redesign', () => {
  const world = buildWorld();
  const area = world.areas.get(STORY_PLACES.highSchool.areaIds[0])!;
  for (const course of JH_COURSES) {
    const id = `story.hs.arrival.${course.id}.classroom.classmate`;
    const placement = registration.placements.find(p => p.interaction.id === id)!;
    expect(placement.areaId).toBe(area.def.id);
    const { x, y } = placement.interaction;
    expect(isSolidTile(area, x, y)).toBe(false);
    expect(area.portalAt.has(y * area.width + x)).toBe(false);
    expect(area.interactionAt.has(y * area.width + x)).toBe(false);
    expect(isSolidTile(area, x - 1, y)).toBe(false);
  }
});

// 2026-12-08 のテストプレイ：踏切で待つ同級生をすり抜けてしまい、話しかけられなかった（#290）。
it('makes the waiting classmates solid without closing the walkway beside each meeting point', () => {
  const world = buildWorld();
  const area = world.areas.get('town-neighbor')!;
  const waiting = registration.placements.filter(p => /^story\.hs\.arrival\.[a-z]+\.meet$/.test(p.interaction.id));
  expect(waiting).toHaveLength(3);
  for (const p of waiting) expect(p.interaction.solid, p.interaction.id).toBe(true);
  for (const course of JH_COURSES) {
    const { x, y } = course.firstDay.meeting;
    // 左右か上下のどちらかに、歩ける隣のマスが残る。
    const open = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].filter(([tx, ty]) => !isSolidTile(area, tx, ty));
    expect(open.length, course.id).toBeGreaterThanOrEqual(2);
  }
});
