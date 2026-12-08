import { describe, expect, it } from 'vitest';
import type { InteractionDef } from '../src/core/types';
import { LifeState } from '../src/events/life-state';
import { NpcDialogue, schoolConversationName } from '../src/life/npc-dialogue';
import { LIFE_TUNING } from '../src/life/tuning';
import { STORY_STAGES } from '../src/story/config';
import { JH_ADMISSIONS } from '../src/story/experience/jh-admissions';
import { JH_EXAM, JH_RECEPTION, JH_RETRY_EXAM } from '../src/story/experience/jh-admissions-scenes';
import { LIFE_CHANGES_REGISTRATION } from '../src/story/experience/life-changes';
import { activeExperiencePlacements, installExperiencePlacements } from '../src/story/experience/registry';
import { dialogReply } from '../src/events/dialog';
import { parseStorySave } from '../src/story/state';
import { buildWorld } from '../src/world';

const world = buildWorld();
const classroom = world.areas.get('high-school-interior')!;
const actor = (key: string) => classroom.interactions.find(item => item.eventKey === key)!;
const friend = actor('school.high.friend');
const club = world.areas.get('high-school-gym-interior')!.interactions.find(item => item.eventKey === 'school.high.club')!;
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
      stepsDone: ['story.hs.festival-materials', 'story.hs.festival-day'] })?.join()).toMatch(/文化祭/);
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
    expect(line(friend, 'high-school', 'story.hs.entrance')).toMatch(/同じクラス.*席/);
    expect(line(friend, 'high-school', 'story.hs.sns-profile')).toMatch(/図書室/);
    expect(line(club, 'high-school', 'story.hs.club-sports')).toMatch(/放課後/);
    expect(line(club, 'high-school', undefined, 'milestone')).toMatch(/部活の予定/);
  });
});

describe('teachers and background school NPCs follow the actual visit', () => {
  const middle = world.areas.get('school-classroom-interior')!;
  const juniorTeacher = middle.interactions.find(item => item.eventKey === 'school.teacher')!;
  const gym = world.areas.get('school-gym-interior')!;
  const principal = gym.interactions.find(item => item.eventKey.endsWith('.principal'))!;
  const staff = world.areas.get('high-school-staff-room-interior')!;
  const staffTeacher = staff.interactions.find(item => item.eventKey.endsWith('.teacher'))!;
  const pupil = classroom.interactions.find(item => item.eventKey.startsWith('high-school-interior.pupil.'))!;
  const line = (npc: InteractionDef, areaId: string, stage: string, stepId?: string, stepsDone: string[] = []) =>
    new NpcDialogue().next(npc, areaId, { stage, stepId, stepsDone, life: life() })?.join() ?? '';

  it('separates a teacher greeting before admission, on the first day, during classes and after graduation', () => {
    expect(line(juniorTeacher, middle.def.id, 'prologue')).toMatch(/もうすぐ入学/);
    expect(line(juniorTeacher, middle.def.id, 'junior-high', 'story.jh.entrance')).toMatch(/入学おめでとう/);
    expect(line(juniorTeacher, middle.def.id, 'junior-high', 'story.jh.club', ['story.jh.entrance'])).toMatch(/部活/);
    expect(line(juniorTeacher, middle.def.id, 'junior-high', 'story.jh.first-account')).not.toMatch(/おはよう|進路|入学おめでとう/);
    expect(line(juniorTeacher, middle.def.id, 'work')).toMatch(/ご用件/);
  });

  it('does not replay ceremony instructions from the principal after entrance', () => {
    expect(line(principal, gym.def.id, 'junior-high', 'story.jh.entrance')).toMatch(/入学おめでとう/);
    expect(line(principal, gym.def.id, 'junior-high', 'story.jh.club', ['story.jh.entrance'])).not.toMatch(/入学おめでとう|式に来た|クラスごとの席/);
    expect(line(principal, gym.def.id, 'later')).toMatch(/ようこそ/);
  });

  it.each([JH_ADMISSIONS.exam, JH_ADMISSIONS.retryExam, JH_ADMISSIONS.legacyExam])('keeps ordinary students and staff in exam context (%s)', stepId => {
    const context = { stage: 'junior-high', stepId, stepsDone: [], life: life() };
    const dialogue = new NpcDialogue();
    const examLines = Array.from({ length: 3 }, () => dialogue.next(pupil, classroom.def.id, context)?.[0] ?? '');
    expect(examLines.join(' ')).toMatch(/受験番号/);
    expect(examLines.join(' ')).not.toMatch(/部活|次の授業|文化祭|放課後/);
    expect(new Set(examLines).size).toBe(3);
    expect(line(staffTeacher, staff.def.id, 'junior-high', stepId)).toMatch(/入試/);
    expect(schoolConversationName(pupil, context)).toBe('受験生');
    expect(schoolConversationName(teacher, context)).toBe('試験監督');
    expect(line(pupil, classroom.def.id, 'high-school', 'story.hs.sns-profile')).not.toMatch(/受験番号|試験が始まる/);
  });

  it('uses preparation language until the festival is finished', () => {
    expect(line(teacher, classroom.def.id, 'high-school', 'story.hs.festival-materials')).toMatch(/文化祭の準備/);
    expect(line(friend, classroom.def.id, 'high-school', 'story.hs.festival-materials')).not.toMatch(/終わった|外す/);
    expect(line(friend, classroom.def.id, 'high-school', 'story.hs.study', ['story.hs.festival-materials', 'story.hs.festival-day'])).toMatch(/文化祭/);
  });

  it('keeps a variety of replies among ordinary classroom pupils', () => {
    const pupils = classroom.interactions.filter(item => item.eventKey.startsWith('high-school-interior.pupil.'));
    const lines = pupils.map(item => line(item, classroom.def.id, 'high-school', 'story.hs.sns-profile'));
    expect(lines.length).toBeGreaterThan(3);
    expect(new Set(lines).size).toBeGreaterThan(3);
    expect(lines.every(Boolean)).toBe(true);
  });

  it('does not make the exam teacher speak system controls or narration', () => {
    const reception = dialogReply(JH_RECEPTION.speaker, JH_RECEPTION.intro);
    expect(reception.sources?.at(-1)?.voice).toBe('system');
    const exam = dialogReply(JH_EXAM.speaker, JH_EXAM.intro);
    expect(exam.sources?.[0]?.voice).toBe('narration');
    expect(exam.sources?.[2]?.voice).toBe('narration');
    const retry = dialogReply(JH_RETRY_EXAM.speaker, JH_RETRY_EXAM.intro);
    expect(retry.sources?.[0]?.voice).toBe('narration');
  });
});

describe('office dialogue after the retirement choice', () => {
  it.each([
    ['office.colleague', /長いあいだお疲れさまでした/, /少し休憩/],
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

describe('ordinary conversation at the transferred workplace', () => {
  it.each(['work', 'later'])('uses the actual %s actors and their elapsed-time dialogue', stage => {
    const state = life();
    state.record('story.work.job-offer', 'move');
    const placements = activeExperiencePlacements(LIFE_CHANGES_REGISTRATION.placements, { stageId: stage }, state);
    const staff = placements.filter(placement => placement.areaId === 'office-floor-3').map(placement => placement.interaction!);
    expect(staff.map(actor => actor.id)).toEqual(['office-transfer-supervisor', 'office-transfer-colleague']);
    const context = { stage, stepsDone: [], life: state };
    const dialogue = new NpcDialogue();
    for (const actor of staff) {
      const replies = Array.from({ length: actor.lines.length }, () => dialogue.next(actor, 'office-floor-3', context)?.[0]);
      expect(replies).toEqual(actor.lines);
      expect(replies.join('')).not.toMatch(/入館証|転職してきたんだよね|役に立つといいね/);
    }
    expect(staff[0].lines[0]).toContain(stage === 'work' ? 'この3か月' : '一緒に仕事を重ねてきた');

    if (stage === 'later') {
      state.record('story.later.retire', 'retire');
      const retired = new NpcDialogue();
      expect(retired.next(staff[0], 'office-floor-3', context)?.[0]).toContain('一緒に働けてよかった');
      expect(retired.next(staff[1], 'office-floor-3', context)?.[0]).toContain('長いあいだお疲れさま');
    }
  });
});

describe('conversation after major life decisions', () => {
  const home = world.areas.get('home-family-interior')!;
  const mother = home.interactions.find(item => item.eventKey === 'home.mother')!;
  const office = world.areas.get('office-interior')!;
  const colleague = office.interactions.find(item => item.eventKey === 'office.colleague')!;
  const mentor = office.interactions.find(item => item.eventKey === 'office.mentor')!;

  it.each([
    ['history', 'service'], ['save', 'service'],
    ['history', 'community-support'], ['save', 'community-support'],
  ])('mentions care services only after choosing them (%s / %s)', (source, choice) => {
    const state = life();
    const context = { stage: 'later', stepsDone: [], life: state, choices: {} as Record<string, string> };
    expect(new NpcDialogue().next(mother, home.def.id, context)?.join()).not.toContain('ヘルパー');
    if (source === 'history') state.record('story.later.parents', choice);
    else context.choices['story.later.parents'] = choice;
    expect(new NpcDialogue().next(mother, home.def.id, context)?.join()).toContain('ヘルパー');
  });

  it('keeps the chosen support arrangement in both parents’ ordinary replies', () => {
    const state = life();
    state.record('story.later.parents', 'share-support');
    const father = home.interactions.find(item => item.eventKey === 'home.father')!;
    const context = { stage: 'later', stepsDone: [], life: state };
    expect(new NpcDialogue().next(mother, home.def.id, context)?.join()).toContain('手伝ってもらえる日');
    expect(new NpcDialogue().next(father, home.def.id, context)?.join()).toContain('買い物の日を分けた');
  });

  it.each([undefined, 'stay', 'retire'] as const)('keeps later workplace dialogue after the runtime fallback (%s)', retirement => {
    const current = buildWorld();
    const state = life();
    state.record('story.work.job-offer', 'move');
    if (retirement) state.record('story.later.retire', retirement);
    const stepId = retirement ? 'story.later.week' : 'story.later.parents';
    installExperiencePlacements(current, activeExperiencePlacements(LIFE_CHANGES_REGISTRATION.placements,
      { stageId: 'later', stepId }, state));
    const context = { stage: 'later', stepId, stepsDone: [], life: state };
    const office = current.areas.get('office-floor-3')!;
    for (const id of ['office-transfer-supervisor', 'office-transfer-colleague']) {
      const staff = office.interactions.find(item => item.id === id)!;
      const dialogue = new NpcDialogue();
      const replies = Array.from({ length: 3 }, () => dialogue.next(staff, office.def.id, context) ?? staff.lines).flat().join(' ');
      expect(replies).not.toMatch(/転職してきたんだよね|まずは担当|入館証を間違え|前の会社での経験も、ここで役に立つといい/);
      if (retirement === 'stay' && id === 'office-transfer-supervisor') expect(replies).toContain('週3日');
      if (retirement === 'retire' && id === 'office-transfer-supervisor') expect(replies).toContain('仕事を離れてから');
    }
  });

  it('keeps transfer and retirement in chronological order', () => {
    const state = life();
    const context = { stage: 'later', stepsDone: [], life: state };
    state.record('story.work.job-offer', 'move');
    expect(new NpcDialogue().next(colleague, office.def.id, context)?.join()).toContain('今の職場');
    expect(new NpcDialogue().next(mentor, office.def.id, context)?.join()).toContain('今のチーム');
    state.record('story.later.retire', 'retire');
    expect(new NpcDialogue().next(colleague, office.def.id, context)?.join()).toContain('お疲れさま');
    expect(new NpcDialogue().next(mentor, office.def.id, context)?.join()).toContain('一緒に働けて');
  });
});

describe('roles match the current school and living situation', () => {
  it('treats the player as an alumnus when returning to junior high', () => {
    const school = world.areas.get('school-classroom-interior')!;
    const actor = school.interactions.find(item => item.eventKey === 'school.classmate')!;
    const context = { stage: 'work', stepsDone: [], life: life() };
    const dialogue = new NpcDialogue();
    expect(schoolConversationName(actor, context)).toBe('中学校の生徒');
    const replies = Array.from({ length: 9 }, () => dialogue.next(actor, school.def.id, context)?.join() ?? '').join(' ');
    expect(replies).toContain('学校に何かご用');
    expect(replies).not.toMatch(/好きなの|休み時間にでも|同じクラス/);
  });

  it('does not rename non-exam-room staff as invigilators', () => {
    const room = world.areas.get('high-school-staff-room-interior')!;
    const actor = room.interactions.find(item => item.eventKey.endsWith('.teacher'))!;
    expect(schoolConversationName(actor, { stage: 'junior-high', stepId: JH_ADMISSIONS.exam, stepsDone: [], life: life() })).toBe('入試係');
  });

  it('uses vocational-school names and dialogue rather than treating enrolled students as visitors', () => {
    const campus = world.areas.get('university-interior')!;
    const actor = campus.interactions.find(item => item.eventKey === 'school.university.teacher')!;
    const context = { stage: 'vocational', stepsDone: [], life: life() };
    expect(schoolConversationName(actor, context)).toBe('実習の先生');
    expect(new NpcDialogue().next(actor, campus.def.id, context)?.join()).toContain('実習');
  });

  it('does not greet a student who has not yet graduated as a visitor', () => {
    expect(schoolConversationName(friend, { stage: 'high-school', phase: 'milestone', stepsDone: [], life: life() })).toBeUndefined();
  });

  it('distinguishes living together from returning to the family home', () => {
    const home = world.areas.get('home-family-interior')!;
    const mother = home.interactions.find(item => item.eventKey === 'home.mother')!;
    const context = { stage: 'work', stepsDone: [], life: life() };
    expect(new NpcDialogue().next(mother, home.def.id, { ...context, choices: { 'story.univ.living': 'home' } })?.join()).not.toContain('顔を見せて');
    expect(new NpcDialogue().next(mother, home.def.id, { ...context, choices: { 'story.univ.living': 'alone' } })?.join()).toContain('顔を見せて');
  });
});


describe('Haru in later life', () => {
  it.each(['university', 'vocational', 'employment', 'work', 'later'])('does not assume a particular family or home history (%s)', stage => {
    const park = world.areas.get('town-main')!;
    const actor = park.interactions.find(item => item.eventKey === 'park.friend')!;
    const dialogue = new NpcDialogue();
    const context = { stage, stepsDone: [], life: life() };
    const lines = Array.from({ length: 9 }, () => dialogue.next(actor, park.def.id, context)?.join() ?? '');
    expect(lines.join(' ')).not.toMatch(/孫|一人暮らし|部活の帰り/);
    expect(new Set(lines).size).toBeGreaterThan(2);
  });
});
