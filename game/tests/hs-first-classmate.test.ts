import { expect, it } from 'vitest';
import { JH_COURSES } from '../src/story/experience/jh-admissions';
import { jhAdmissionsRegistration } from '../src/story/experience/jh-registration';
import { STORY_PLACES } from '../src/story/config';
import { buildWorld } from '../src/world';
import { isSolidTile } from '../src/world/runtime';
import { arrivalCompanion } from '../src/app/companion-follower';

const registration = jhAdmissionsRegistration(STORY_PLACES);

it('uses the existing friend Aoi for every course, dressed in the high school uniform, with the same meeting place', () => {
  expect(JH_COURSES.map(course => course.firstDay.classmate)).toEqual(['アオイ', 'アオイ', 'アオイ']);
  expect(new Set(JH_COURSES.map(course => JSON.stringify(course.firstDay.meeting))).size).toBe(1);
  // 先輩の声（在校生の紹介）はコース別のまま。同行者の役割だけを外している。
  expect(JH_COURSES.map(course => course.voices[0].name)).toEqual(['シオリ・1年', 'ナギ・1年', 'ミオ・1年']);
  const meets = registration.placements.filter(p => /^story\.hs\.arrival\.[a-z]+\.meet$/.test(p.interaction.id));
  expect(meets).toHaveLength(3);
  for (const p of meets) expect(p.interaction.sprite).toBe('hs-student-girl');
});

it('lets Aoi walk with the player after the greeting, and adds no second Aoi to the classroom', () => {
  for (const course of JH_COURSES) {
    const meetId = `story.hs.arrival.${course.id}.meet`, arriveId = `story.hs.arrival.${course.id}.classroom`;
    const at = (stepId: string) => registration.placements.filter(p => p.at.stepIds?.includes(stepId) && p.interaction.name === 'アオイ');
    expect(at(meetId).map(p => p.interaction.id)).toEqual([meetId]);
    // 話しかけた後は待ち合わせの場所に残さない。教室の席にはもとからアオイがいるので、同行のアオイは教室へ重ねて置かない。
    expect(at(arriveId)).toEqual([]);
    expect(arrivalCompanion(arriveId)).toEqual({ id: `story.hs.arrival.${course.id}.companion`, name: 'アオイ', sprite: 'hs-student-girl' });
    expect(arrivalCompanion(meetId)).toBeUndefined();
  }
});

it('says nothing about being in the same class, since the course may differ', () => {
  for (const course of JH_COURSES) {
    const lines = [course.firstDay.classmateLine, JSON.stringify(registration.events.find(e => e.id === `story.hs.arrival.${course.id}.meet`)?.intro)].join('');
    expect(lines).not.toMatch(/同じクラス|同じ班/);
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
