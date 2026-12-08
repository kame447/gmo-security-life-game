import { describe, expect, it } from 'vitest';
import type { InteractionDef } from '../core/types';
import { LifeState } from '../events/life-state';
import { JH_ADMISSIONS } from '../story/experience/jh-admissions';
import { NpcDialogue } from './npc-dialogue';

const actor = (id: string, eventKey: string, extra: Partial<InteractionDef> = {}): InteractionDef =>
  ({ id, eventKey, kind: 'npc', name: id, x: 1, y: 1, solid: true, lines: ['いつもの台詞'], ...extra });
const haru = actor('park-friend', 'park.friend');
const aoi = actor('school-classmate', 'school.classmate');
const context = () => ({ stage: 'junior-high', stepsDone: [] as string[], life: LifeState.fresh() });

describe('repeat NPC dialogue', () => {
  it('interleaves three distinct reactions on the fourth, seventh and tenth ordinary conversations', () => {
    const dialogue = new NpcDialogue(), ctx = context();
    const lines = Array.from({ length: 13 }, () => dialogue.next(haru, 'park', ctx)?.[0]);
    expect(lines[3]).toContain('話しかけすぎ');
    expect(lines[6]).toContain('また来た');
    expect(lines[9]).toContain('ほかの人');
    expect(lines[12]).toBe(lines[3]);
    expect(lines[4]).toBe(lines[1]);
    expect(lines[5]).toBe(lines[0]);
  });

  it('uses a familiar relationship for Aoi without changing life state', () => {
    const ctx = context();
    ctx.life.apply([{ kind: 'relationship', personId: 'school.junior-high.classmate', gain: 'large', reason: '交流' }]);
    const before = ctx.life.toJSON();
    const dialogue = new NpcDialogue();
    const lines = Array.from({ length: 7 }, () => dialogue.next(aoi, 'school', ctx)?.[0]);
    expect(lines[6]).toContain('わたしのこと好きなの？');
    expect(ctx.life.toJSON()).toEqual(before);
    expect(aoi.lines).toEqual(['いつもの台詞']);
  });

  it('counts NPCs and locations separately, including NPCs with only map dialogue', () => {
    const dialogue = new NpcDialogue(), ctx = context();
    const stranger = actor('person', 'town.person');
    for (let i = 0; i < 3; i++) {
      expect(dialogue.next(stranger, 'town', ctx)).toBeUndefined();
      dialogue.next(haru, 'park', ctx);
    }
    expect(dialogue.next(stranger, 'other-town', ctx)).toBeUndefined();
    expect(dialogue.next({ ...stranger, id: 'another' }, 'town', ctx)).toBeUndefined();
    expect(dialogue.next(stranger, 'town', ctx)?.[0]).toContain('またお会い');
    expect(dialogue.next(haru, 'park', ctx)?.[0]).toContain('話しかけすぎ');
    expect(dialogue.next(stranger, 'town', ctx)).toBeUndefined();
  });

  it('resets repeat counts when the story situation changes or a new session starts', () => {
    const dialogue = new NpcDialogue(), ctx = context();
    for (let i = 0; i < 3; i++) dialogue.next(haru, 'park', ctx);
    expect(dialogue.next(haru, 'park', { ...ctx, stepId: 'next' })?.[0]).not.toContain('話しかけすぎ');
    expect(new NpcDialogue().next(haru, 'park', ctx)?.[0]).not.toContain('話しかけすぎ');
  });

  it('preserves school exam guidance and signs even after many interactions', () => {
    const dialogue = new NpcDialogue();
    const ctx = { ...context(), stepId: JH_ADMISSIONS.exam };
    const teacher = actor('teacher', 'school.high.teacher');
    const sign = actor('sign', 'high-school.main.notice', { kind: 'sign' });
    for (let i = 0; i < 12; i++) {
      expect(dialogue.next(teacher, 'school', ctx)?.[0]).toContain('指定の席');
      expect(dialogue.next(sign, 'school', ctx)?.[0]).toContain('受験');
    }
  });

  it('keeps reactions appropriate for teachers, family, and animals', () => {
    const dialogue = new NpcDialogue(), ctx = context();
    for (const [person, expected] of [
      [actor('teacher', 'school.teacher'), '聞き忘れた'],
      [actor('home-mother', 'home.mother'), 'なあに'],
      [actor('cat', 'neighborhood.cat'), 'にゃ？'],
    ] as const) {
      const lines = Array.from({ length: 4 }, () => dialogue.next(person, 'town', ctx)?.[0]);
      expect(lines[3]).toContain(expected);
    }
  });
});

describe('ordinary dialogue matches the scene and the known relationship', () => {
  const first = (person: InteractionDef, ctx: ReturnType<typeof context>) => new NpcDialogue().next(person, 'town', ctx)?.[0] ?? '';

  it('does not ask about school before the first day, and does afterwards', () => {
    const mother = actor('home-mother', 'home.mother');
    expect(first(mother, context())).not.toContain('学校はどう');
    expect(first(mother, { ...context(), stepsDone: ['story.jh.entrance'] })).toContain('学校はどう');
  });

  it('stops talking about a pending result once enrolment is done', () => {
    const teacher = actor('high-teacher', 'school.high.teacher');
    const ctx = { ...context(), stepsDone: [JH_ADMISSIONS.exam] };
    expect(first(teacher, ctx)).toContain('結果は学校からの案内');
    ctx.life.apply([{ kind: 'flag', flag: 'jh.admissions.enrolled.academic' }]);
    expect(first(teacher, ctx)).not.toContain('結果');
  });

  it('keeps Aoi friendly in later stages only once she is known', () => {
    const stranger = first(aoi, { ...context(), stage: 'high-school' });
    expect(stranger).toContain('ご用');
    const ctx = { ...context(), stage: 'high-school' };
    ctx.life.apply([{ kind: 'relationship', personId: 'school.junior-high.classmate', gain: 'large', reason: '交流' }]);
    expect(first(aoi, ctx)).not.toContain('ご用');
  });

  it('does not treat office staff as known colleagues before the first day', () => {
    const colleague = actor('office-colleague', 'office.colleague');
    expect(first(colleague, { ...context(), stage: 'work' })).toContain('初めての出社');
    expect(first(colleague, { ...context(), stage: 'work', stepsDone: ['story.work.first-day'] })).toContain('お疲れさま');
  });
});
