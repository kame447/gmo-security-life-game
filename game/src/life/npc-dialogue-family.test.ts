import { describe, expect, it } from 'vitest';
import type { InteractionDef } from '../core/types';
import { LifeState } from '../events/life-state';
import { NpcDialogue } from './npc-dialogue';

const actor = (id: string, eventKey: string, extra: Partial<InteractionDef> = {}): InteractionDef =>
  ({ id, eventKey, kind: 'npc', name: id, x: 1, y: 1, solid: true, lines: ['いつもの台詞'], ...extra });
const context = () => ({ stage: 'junior-high', stepsDone: [] as string[], life: LifeState.fresh() });

describe('family dialogue follows the stage', () => {
  const first = (person: InteractionDef, stage: string) => new NpcDialogue().next(person, 'home', { ...context(), stage })?.[0] ?? '';
  it('does not keep childhood lines for a university student or a junior high student', () => {
    const mother = actor('home-mother', 'home.mother', { lines: ['おかえり！ 手を洗ったら、おやつにしよう。'] });
    const father = actor('home-father', 'home.father', { lines: ['いすの脚がぐらついててね。'] });
    expect(first(mother, 'prologue')).toContain('おやつ');
    for (const stage of ['university', 'vocational']) expect(first(mother, stage)).not.toContain('おやつ');
    expect(first(father, 'prologue')).toContain('いす');
    expect(first(father, 'junior-high')).not.toContain('いす');
  });

  it('adapts to living away and to the first day of junior high', () => {
    const mother = actor('home-mother', 'home.mother');
    const father = actor('home-father', 'home.father');
    const away = { ...context(), stage: 'university' };
    away.life.record('story.univ.living', 'alone');
    const text = new NpcDialogue().next(mother, 'home', away)?.[0] ?? '';
    expect(text).toContain('帰ってきて');
    expect(first(father, 'junior-high')).toContain('今日から中学生');
    const started = { ...context(), stepsDone: ['story.jh.entrance'] };
    expect(new NpcDialogue().next(father, 'home', started)?.[0]).toContain('慣れたか');
  });
});
