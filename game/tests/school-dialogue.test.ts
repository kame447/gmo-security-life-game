import { describe, expect, it } from 'vitest';
import { LifeState } from '../src/events/life-state';
import { NpcDialogue } from '../src/life/npc-dialogue';
import { buildWorld } from '../src/world';
import { createSchoolEntrance } from '../src/world/school-campus';
import type { InteractionDef } from '../src/core/types';

const world = buildWorld();
const context = (high: boolean) => ({ stage: high ? 'high-school' : 'junior-high', stepsDone: [], life: LifeState.fresh() });

describe.each([false, true])('school dialogue (high school %s)', high => {
  it('gives the first-day entrance pupils distinct topics appropriate to their school', () => {
    const hall = createSchoolEntrance(high ? 'high-school' : 'school', true);
    const pupils = hall.interactions.filter(actor => actor.id.includes('-pupil-'));
    const ctx = { ...context(high), stepId: high ? 'story.hs.entrance' : 'story.jh.entrance' };
    const first = pupils.map(actor => new NpcDialogue().next(actor, hall.id, ctx)![0]);
    expect(new Set(first).size).toBe(pupils.length);
    expect(pupils.every(actor => actor.lines.length >= 3)).toBe(true);
    if (high) expect(pupils.flatMap(actor => actor.lines).join()).not.toContain('小学校');
  });

  it('switches to after-ceremony conversation immediately, including after restoring the dialogue controller', () => {
    const hall = createSchoolEntrance(high ? 'high-school' : 'school', true);
    const guide = hall.interactions.find(actor => actor.id.endsWith('-welcome-guide'))!;
    const dialogue = new NpcDialogue(), ctx = { ...context(high), stepId: high ? 'story.hs.entrance' : 'story.jh.entrance' };
    expect(dialogue.next(guide, hall.id, { ...ctx, schoolDay: 'before-ceremony' })?.join()).toContain('入学おめでとう');
    const after = { ...ctx, schoolDay: 'after-ceremony' as const };
    expect(dialogue.next(guide, hall.id, after)?.join()).toContain('式は無事に終わり');
    expect(new NpcDialogue().next(guide, hall.id, after)?.join()).toContain('式は無事に終わり');
    const all = Array.from({ length: 3 }, () => dialogue.next(guide, hall.id, after)?.join()).join();
    expect(all).not.toMatch(/クラス案内を確認|体育館へ向か|まもなく/);
  });

  it('keeps classmates on distinct topics and preserves hall conversation on ordinary days', () => {
    const area = world.areas.get(high ? 'high-school-interior' : 'school-classroom-interior')!;
    const pupils = area.interactions.filter(actor => actor.eventKey.includes('.pupil.'));
    const first = pupils.map(actor => new NpcDialogue().next(actor, area.def.id, context(high))![0]);
    expect(new Set(first).size).toBe(pupils.length);
    const hall = createSchoolEntrance(high ? 'high-school' : 'school', false);
    for (const actor of hall.interactions.filter(actor => actor.kind === 'npc')) {
      const dialogue = new NpcDialogue();
      expect(dialogue.next(actor, hall.id, context(high))).toEqual([actor.lines[0]]);
      expect(new Set(Array.from({ length: 3 }, () => dialogue.next(actor, hall.id, context(high))![0])).size).toBe(3);
    }
  });
});

it.each([undefined, 'before-ceremony', 'after-ceremony'] as const)('preserves high-school specialists in their rooms (school day %s)', schoolDay => {
  for (const [areaId, keyword] of [['high-school-health-interior', '保健室'], ['high-school-library-interior', '本'],
    ['high-school-science-interior', '実験'], ['high-school-computer-interior', 'パソコン']]) {
    const area = world.areas.get(areaId)!;
    const actor = area.interactions.find(actor => actor.kind === 'npc')!;
    const dialogue = new NpcDialogue();
    const ctx = { ...context(true), schoolDay, stepId: schoolDay ? 'story.hs.entrance' : undefined };
    const lines = Array.from({ length: 3 }, () => dialogue.next(actor, areaId, ctx)![0]);
    expect(lines[0]).toBe(actor.lines[0]);
    expect(lines.join()).toContain(keyword);
    expect(new Set(lines).size).toBe(3);
  }
});

describe.each([false, true])('outdoor welcome dialogue (high school %s)', high => {
  // These fixtures deliberately do not import the parallel outdoor-welcome feature.
  const prefix = high ? 'high-school' : 'school', areaId = high ? 'town-neighbor' : 'town-main';
  const actors: InteractionDef[] = [
    { index: 0, name: '新入生', sprite: 'school-student-short', lines: ['入学式の看板が出てる！ 新しい学校に来たんだって、実感がわいてきたよ。'] },
    { index: 1, name: '保護者', sprite: 'father', lines: ['花の前で記念写真を撮ったら、校舎の玄関へ行こうか。通る人の邪魔にならないようにね。'] },
    { index: 2, name: '新入生', sprite: 'school-student-bob', lines: ['式の前に、まず自分の教室へ行くんだって。玄関のクラス案内を見てこよう。'] },
    { index: 3, name: '案内の先生', sprite: 'teacher', lines: ['入学おめでとうございます。校舎の正面が玄関です。', '上履きに替え、クラス案内を確認してください。体育館へは教室からみんなで向かいます。'] },
    { index: 4, name: '新入生', sprite: 'school-student-tied', lines: ['上履きも、入学の案内も持ってきたよ。少し緊張するけど、楽しみだな。'] },
    { index: 5, name: '保護者', sprite: 'mother', lines: ['校舎の前にもお花があるのね。今日はいい入学式になりそう。'] },
  ].map(({ index, ...actor }) => ({ ...actor, id: `${prefix}-outdoor-welcome-person-${index}`,
    eventKey: `${prefix}-outdoor-welcome-person-${index}`, kind: 'npc', x: index + 1, y: 1, solid: true }));

  it('keeps each parent, guide and pupil on their authored morning conversation', () => {
    const ctx = { ...context(high), stepId: high ? 'story.hs.arrival.academic.classroom' : 'story.jh.entrance',
      schoolDay: 'before-ceremony' as const };
    for (const actor of actors) {
      const dialogue = new NpcDialogue();
      expect(Array.from({ length: actor.lines.length }, () => dialogue.next(actor, areaId, ctx)![0]), actor.id).toEqual(actor.lines);
    }
  });

  it('switches every outdoor role after the ceremony, including a restored controller', () => {
    const ctx = { ...context(high), stepId: high ? 'story.hs.entrance' : 'story.jh.entrance' };
    const after = { ...ctx, schoolDay: 'after-ceremony' as const }, firstLines: string[] = [];
    for (const actor of actors) {
      const dialogue = new NpcDialogue();
      dialogue.next(actor, areaId, { ...ctx, schoolDay: 'before-ceremony' });
      const lines = Array.from({ length: 3 }, () => dialogue.next(actor, areaId, after)![0]);
      firstLines.push(lines[0]);
      expect(new NpcDialogue().next(actor, areaId, after)).toEqual([lines[0]]);
      expect(new Set(lines).size).toBe(3);
      expect(lines.join()).not.toMatch(/式の前|体育館.*(向か|行こう)|自分の席|新入生は/);
      if (actor.name === '保護者') expect(lines.join()).toMatch(/一緒に|帰り道|記念写真/);
      if (actor.name === '案内の先生') expect(lines.join()).toContain('帰りの案内');
    }
    expect(new Set(firstLines).size).toBe(actors.length);
  });
});
