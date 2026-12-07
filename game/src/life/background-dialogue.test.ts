import { describe, expect, it } from 'vitest';
import { buildWorld } from '../world';
import { LifeState } from '../events/life-state';
import { NpcDialogue, schoolConversationName } from './npc-dialogue';
import { JH_ADMISSIONS } from '../story/experience/jh-admissions';
import type { InteractionDef } from '../core/types';

const world = buildWorld();
const context = (stage: string, stepId?: string) => ({ stage, stepId, stepsDone: [], life: LifeState.fresh() });
const list = [...world.areas.values()].flatMap(area => area.interactions.filter(actor => actor.kind === 'npc').map(actor => ({ actor, areaId: area.def.id })));
const sample = (actor: InteractionDef, areaId: string, stage: string, stepId?: string, count = 3) => {
  const dialogue = new NpcDialogue();
  const ctx = context(stage, stepId);
  return Array.from({ length: count }, () => (dialogue.next(actor, areaId, ctx) ?? actor.lines)[0]);
};

describe('background conversations', () => {
  it('varies ordinary dialogue for every placed NPC outside named two-line conversations', () => {
    const background = list.filter(({ actor }) => /^(school-(classroom|gym|staff-room)|high-school-|school\.teacher|customer\.|optional\.(cafe|bookstore)\.friend|shopping\.|neighborhood\.cat|school\.guard|neighbor\.friend|station\.staff|neighbor\.station\.staff)/.test(actor.eventKey));
    expect(background.length).toBeGreaterThan(100);
    const failures = background.filter(({ actor, areaId }) => {
      const stage = areaId.startsWith('high-school') ? 'high-school' : 'junior-high';
      return new Set(sample(actor, areaId, stage)).size < 3;
    });
    expect(failures.map(({ actor, areaId }) => [areaId, actor.id])).toEqual([]);
  });
  it('does not use regular school remarks or repeat jokes from any high school student or staff during exams', () => {
    const high = list.filter(({ areaId }) => areaId.startsWith('high-school'));
    for (const { actor, areaId } of high) {
      const lines = sample(actor, areaId, 'junior-high', JH_ADMISSIONS.exam, 10);
      expect(lines.join()).not.toMatch(/休み時間|放課後|次の授業|部活|文化祭|また来た|何度も/);
      expect(lines.join()).toMatch(/受験番号|試験|筆記用具/);
      const name = schoolConversationName(actor, context('junior-high', JH_ADMISSIONS.exam));
      if (['school.high.friend', 'school.high.club'].includes(actor.eventKey)) expect(name).toBe('受験生');
      else if (areaId === 'high-school-interior') expect(name).toMatch(/試験監督|受験生/);
      else expect(name).toMatch(/入試係|高校の生徒/);
    }
  });
  it('distinguishes entrance day, normal school life, and visitors', () => {
    const pupil = list.find(({ actor, areaId }) => areaId === 'school-classroom-interior' && actor.eventKey.includes('.pupil.'))!;
    expect(sample(pupil.actor, pupil.areaId, 'junior-high', 'story.jh.entrance').join()).toMatch(/新しい|クラス|校舎/);
    expect(sample(pupil.actor, pupil.areaId, 'work').join()).toMatch(/玄関|用事|先生|階段/);
    const high = list.find(({ actor, areaId }) => areaId === 'high-school-classroom-2-2' && actor.eventKey.includes('.pupil.'))!;
    expect(sample(high.actor, high.areaId, 'high-school', 'story.hs.entrance').join()).toMatch(/新入生|教室|先生/);
    expect(sample(high.actor, high.areaId, 'high-school').join()).not.toMatch(/入学おめでとう|受験番号/);
  });
  it('gives classmates different starting topics and shops location-specific dialogue', () => {
    const pupils = list.filter(({ actor, areaId }) => areaId === 'school-classroom-interior' && actor.eventKey.includes('.pupil.'));
    expect(new Set(pupils.map(({ actor, areaId }) => sample(actor, areaId, 'junior-high')[0])).size).toBeGreaterThan(3);
    for (const [key, word] of [['customer.bakery.bread', 'パン'], ['customer.pharmacy.care', '日用品'], ['customer.cafe.reader', '本']]) {
      const entry = list.find(({ actor }) => actor.eventKey === key)!;
      expect(sample(entry.actor, entry.areaId, 'work').join()).toContain(word);
    }
  });
});
