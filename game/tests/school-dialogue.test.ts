import { describe, expect, it } from 'vitest';
import { LifeState } from '../src/events/life-state';
import { NpcDialogue } from '../src/life/npc-dialogue';
import { buildWorld } from '../src/world';
import { createSchoolEntrance } from '../src/world/school-campus';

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
