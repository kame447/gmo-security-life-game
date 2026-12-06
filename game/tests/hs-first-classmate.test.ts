import { expect, it } from 'vitest';
import { JH_COURSES } from '../src/story/experience/jh-admissions';
import { jhAdmissionsRegistration } from '../src/story/experience/jh-registration';
import { STORY_PLACES } from '../src/story/config';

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

it('keeps the classmate in view after the greeting until the classroom', () => {
  for (const course of JH_COURSES) {
    const meetId = `story.hs.arrival.${course.id}.meet`, arriveId = `story.hs.arrival.${course.id}.classroom`;
    const at = (stepId: string) => registration.placements
      .filter(p => p.at.stepIds?.includes(stepId) && p.interaction.name === course.firstDay.classmate);
    expect(at(meetId).map(p => p.interaction.id)).toEqual([meetId]);
    const after = at(arriveId);
    // 待ち合わせの場所（話しかけた場所と同じマス）と、高校の教室の両方にいる。
    const plaza = after.find(p => p.areaId === at(meetId)[0].areaId)!;
    expect(plaza.interaction).toMatchObject({ x: course.firstDay.meeting.x, y: course.firstDay.meeting.y, sprite: course.firstDay.classmateSprite });
    expect(plaza.interaction.eventKey).not.toBe(meetId);
    expect(after.find(p => p.areaId === STORY_PLACES.highSchool.areaIds[0])?.interaction.sprite).toBe(course.firstDay.classmateSprite);
  }
});
