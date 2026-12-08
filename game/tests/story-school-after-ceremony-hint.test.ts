import { describe, expect, it } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { StoryDirector } from '../src/story/director';
import { STORY_EVENTS, storyExperienceEvents } from '../src/story/events';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { SCHOOL_ENTRANCES, type SchoolEntranceId } from '../src/story/experience/school-entrance';
import { EXPERIENCE_STEP_LAYOUT, newStoryState, type StorySave } from '../src/story/state';
import { PlayerAssets } from '../src/state/assets';

/** After the ceremony the next step is talking to a classmate: the hint must follow where the player is. */
function afterCeremony(id: SchoolEntranceId, areaId: string) {
  const high = id === 'story.hs.entrance';
  const saved: StorySave = high
    ? { ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout), phase: 'stage', stageIndex: 1,
      entranceHomeroom: id, entranceCeremony: id, stepsDone: ['story.hs.arrival.academic.meet'] }
    : { ...newStoryState(), phase: 'stage', classConfirmed: true, entranceHomeroom: id, entranceCeremony: id };
  const state = new LifeState();
  const life = new LifeEventDirector(saved.stepLayout ? storyExperienceEvents(state) : STORY_EVENTS, state);
  const story = StoryDirector.resume(saved, life);
  let area = areaId;
  story.attach({
    say: () => true, areaId: () => area, experienceAssets: new PlayerAssets(),
    hasMapInteraction: (a, eventKey) => Object.values(SCHOOL_ENTRANCES).some(school =>
      (school.gym === a && school.seat === eventKey) || (school.classroom === a && school.classroomSeat === eventKey)),
    warp: spawn => { area = spawn.areaId; return true; }, setPhoneOwned: () => {}, changeMoney: () => true,
    addItem: () => true, money: () => 0, itemCount: () => 0, notice: () => {}, deliverMail: () => {},
  });
  return { story, move: (next: string) => { area = next; } };
}

describe('hint after the entrance ceremony', () => {
  it.each(['story.jh.entrance', 'story.hs.entrance'] as const)('%s: stays in the classroom without asking to return', id => {
    const school = SCHOOL_ENTRANCES[id];
    const who = id === 'story.hs.entrance' ? 'アオイ' : 'クラスメイト';
    const t = afterCeremony(id, school.classroom);
    expect(t.story.schoolEntranceTarget).toMatchObject({ eventKey: school.classmate, hint: `${who}に話しかけよう` });
    expect(t.story.status().detail).toBe(`${who}に話しかけよう`);
    expect(t.story.status().detail).not.toContain('戻って');
  });

  it.each(['story.jh.entrance', 'story.hs.entrance'] as const)('%s: still asks to return from another place', id => {
    const school = SCHOOL_ENTRANCES[id];
    const who = id === 'story.hs.entrance' ? 'アオイ' : 'クラスメイト';
    const t = afterCeremony(id, school.gym);
    expect(t.story.schoolEntranceTarget).toMatchObject({ eventKey: school.classmate, hint: `教室に戻って、${who}と話そう` });
    t.move(id === 'story.hs.entrance' ? 'high-school-corridor-1f' : 'school-corridor-1f');
    expect(t.story.status().detail).toBe(`教室に戻って、${who}と話そう`);
    t.move(school.classroom);
    expect(t.story.status().detail).toBe(`${who}に話しかけよう`);
  });

  it('story.hs.entrance: talking to Aoi in the classroom is a reunion and completes the task', () => {
    const school = SCHOOL_ENTRANCES['story.hs.entrance'];
    const t = afterCeremony('story.hs.entrance', school.classroom);
    const dialog = t.story.onMapEvent({ type: 'interact', areaId: school.classroom, eventKey: school.classmate, interactionId: school.classmate });
    expect(dialog?.speaker).toBe('アオイ');
    expect(dialog?.lines[0]).toContain('高校でも同じクラスだね');
    expect(t.story.status().detail).not.toContain('アオイ');
  });
});
