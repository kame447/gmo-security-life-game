import { describe, expect, it } from 'vitest';
import type { InteractionDef } from '../src/core/types';
import { LifeState } from '../src/events/life-state';
import { NpcDialogue, schoolConversationName } from '../src/life/npc-dialogue';
import { LIFE_TUNING } from '../src/life/tuning';
import { STORY_STAGES } from '../src/story/config';
import { JH_ADMISSIONS } from '../src/story/experience/jh-admissions';
import { parseStorySave } from '../src/story/state';
import { buildWorld } from '../src/world';

const world = buildWorld();
const classroom = world.areas.get('high-school-interior')!;
const actor = (key: string) => classroom.interactions.find(item => item.eventKey === key)!;
const friend = actor('school.high.friend');
const club = actor('school.high.club');
const teacher = actor('school.high.teacher');
const life = () => LifeState.fresh();

describe('ordinary NPC dialogue', () => {
  it('cycles a speaker’s lines without awarding progress or mutating map data', () => {
    const state = life();
    const dialogue = new NpcDialogue();
    const context = { stage: 'high-school', stepId: 'story.hs.sns-profile', stepsDone: [], life: state };
    const source = [...friend.lines];
    const saved = state.toJSON();
    const first = dialogue.next(friend, classroom.def.id, context);
    const second = dialogue.next(friend, classroom.def.id, context);
    expect(first).not.toEqual(second);
    expect(second).toHaveLength(1);
    expect(dialogue.next(friend, classroom.def.id, context)).toEqual(first);
    expect(friend.lines).toEqual(source);
    expect(state.toJSON()).toEqual(saved);
  });

  it('changes what the same Aoi says after an activity and a change of school', () => {
    const dialogue = new NpcDialogue();
    const state = life();
    const jh = world.areas.get('school-classroom-interior')!;
    const aoi = jh.interactions.find(item => item.eventKey === 'school.classmate')!;
    const context = { stage: 'junior-high', stepsDone: [], life: state };
    expect(dialogue.next(aoi, jh.def.id, context)?.join()).toMatch(/掲示/);
    state.apply([{ kind: 'relationship', personId: 'school.junior-high.classmate', gain: 'large', reason: '昼休みを一緒に過ごした' }]);
    expect(state.relationship('school.junior-high.classmate').points).toBe(LIFE_TUNING.relationship.familiar);
    expect(dialogue.next(aoi, jh.def.id, context)?.join()).toMatch(/休み時間/);
    expect(dialogue.next(friend, classroom.def.id, { ...context, stage: 'high-school',
      stepsDone: ['story.hs.festival-materials'] })?.join()).toMatch(/文化祭/);
  });
});

describe('conversation references only events the player experienced', () => {
  const park = world.areas.get('town-main')!;
  const haru = park.interactions.find(item => item.eventKey === 'park.friend')!;
  const talk = (state: LifeState, stage = 'junior-high', choices?: Record<string, string>) => {
    const dialogue = new NpcDialogue();
    const context = { stage, stepsDone: [], life: state, choices };
    return Array.from({ length: 2 }, () => dialogue.next(haru, park.def.id, context)?.join() ?? '').join(' ');
  };

  it.each(['walk', 'listen', undefined] as const)('matches the actual preparation choice (%s)', choice => {
    const state = life();
    state.apply([{ kind: 'relationship', personId: 'town.park.friend', gain: 'small', reason: '受験の準備',
      memory: { id: 'jh.exam.friend', label: '受験の準備' } }]);
    if (choice) state.record('story.jh.admissions.ask-friend', choice);
    const line = talk(state);
    if (choice === 'listen') expect(line).toContain('部活の見学で何を聞くか');
    else expect(line).not.toContain('部活の見学で何を聞くか');
    if (choice === 'walk') expect(line).toContain('一緒に歩けて');
    expect(line).not.toContain('近道、覚えてる');
    expect(talk(state, 'later')).not.toMatch(/高校でも|部活の見学|練習の日/);
  });

  it('accepts a legacy saved choice without inventing a different shared memory', () => {
    const state = life();
    state.apply([{ kind: 'relationship', personId: 'town.park.friend', gain: 'small', reason: '受験の準備',
      memory: { id: 'jh.exam.friend', label: '受験の準備' } }]);
    expect(talk(state, 'junior-high', { 'story.jh.admissions.ask-friend': 'walk' })).toContain('一緒に歩けて');
  });

  it('does not treat a high relationship score as proof of discussing a particular book', () => {
    const state = life();
    const jh = world.areas.get('school-classroom-interior')!;
    const aoi = jh.interactions.find(item => item.eventKey === 'school.classmate')!;
    state.apply([{ kind: 'relationship', personId: 'school.junior-high.classmate', gain: 'large', reason: '昼休みの交流' }]);
    const dialogue = new NpcDialogue();
    const context = { stage: 'junior-high', stepsDone: [], life: state };
    expect(dialogue.next(aoi, jh.def.id, context)?.join()).not.toMatch(/この間話した本|もう一冊/);
  });
});

describe('high school conversation follows the visit', () => {
  it.each([
    [JH_ADMISSIONS.application, '見学に来た生徒', /見に来た/],
    [JH_ADMISSIONS.reception, '受験生', /受付/],
    [JH_ADMISSIONS.exam, '受験生', /受験番号/],
    [JH_ADMISSIONS.retryExam, '受験生', /受験番号/],
    [JH_ADMISSIONS.nextOpportunity, '受験生', /お疲れさま/],
  ] as const)('uses the visit role for %s', (stepId, name, line) => {
    const exam = stepId === JH_ADMISSIONS.exam || stepId === JH_ADMISSIONS.retryExam;
    const dialogue = new NpcDialogue();
    const context = { stage: 'junior-high', stepId, stepsDone: stepId === JH_ADMISSIONS.nextOpportunity ? [JH_ADMISSIONS.exam] : [], life: life() };
    for (const student of [friend, club]) {
      expect(schoolConversationName(student, context)).toBe(name);
      expect(dialogue.next(student, classroom.def.id, context)?.join()).toMatch(line);
    }
    if (exam) {
      expect(schoolConversationName(teacher, context)).toBe('試験監督');
      expect(dialogue.next(teacher, classroom.def.id, context)?.join()).toMatch(/指定の席/);
    }
  });

  it('moves from admission to entrance, class and after school without using exam lines', () => {
    const state = life();
    const line = (entry: InteractionDef, stage: string, stepId?: string, phase?: 'milestone') =>
      new NpcDialogue().next(entry, classroom.def.id, { stage, stepId, phase, stepsDone: [], life: state })?.join();
    expect(line(friend, 'junior-high', undefined, 'milestone')).toMatch(/春から/);
    expect(line(friend, 'high-school', 'story.hs.entrance')).toMatch(/今日から/);
    expect(line(friend, 'high-school', 'story.hs.sns-profile')).toMatch(/図書室/);
    expect(line(club, 'high-school', 'story.hs.club-sports')).toMatch(/放課後/);
    expect(line(club, 'high-school', undefined, 'milestone')).toMatch(/授業の時間じゃない/);
  });
});

describe('office dialogue after the retirement choice', () => {
  it.each([
    ['office.colleague', /長いあいだお疲れさまでした/, /お茶をいれてくる/],
    ['office.mentor', /一緒に働けてよかった/, /今日のうちに決めたいこと/],
  ] as const)('uses the saved decision for %s', (key, retiredGreeting, workGreeting) => {
    const office = world.areas.get('office-interior')!;
    const staff = office.interactions.find(entry => entry.eventKey === key)!;
    const afterRetirement = (choice: 'retire' | 'stay') => {
      // The older save has the story choice but no LifeState history.
      const save = parseStorySave({ v: 2, phase: 'stage', stageIndex: 4,
        stepsDone: ['story.later.retire'], choices: { 'story.later.retire': choice } })!;
      return new NpcDialogue().next(staff, office.def.id, { stage: STORY_STAGES[save.stageIndex].id,
        phase: save.phase, stepsDone: save.stepsDone, choices: save.choices, life: life() });
    };
    expect(afterRetirement('retire')?.[0]).toMatch(retiredGreeting);
    expect(afterRetirement('stay')?.[0]).toMatch(workGreeting);
  });
});
