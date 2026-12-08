import { describe, expect, it } from 'vitest';
import type { InteractionDef } from '../core/types';
import { LifeState } from '../events/life-state';
import { NpcDialogue } from './npc-dialogue';

const mother: InteractionDef = { id: 'home-mother', eventKey: 'home.mother', kind: 'npc', name: 'お母さん', x: 1, y: 1, solid: true, lines: ['いつもの台詞'] };
const talk = (parents?: string, moved?: string) => {
  const life = LifeState.fresh();
  const choices: Record<string, string> = {};
  if (parents) choices['story.later.parents'] = parents;
  if (moved) choices['story.univ.living'] = moved;
  const dialogue = new NpcDialogue(), ctx = { stage: 'later', stepsDone: [], choices, life };
  return [0, 1].map(() => dialogue.next(mother, 'home-family-interior', ctx)?.[0]).join('/');
};

describe('mother in the later years', () => {
  it('does not welcome a visitor back once the player chose to live together', () => {
    const line = talk('together', 'move-for-work');
    expect(line).toContain('一緒に暮らせて');
    expect(line).not.toContain('顔を見せて');
  });
  it('keeps the visiting line for those who live apart without the together choice', () => {
    expect(talk(undefined, 'move-for-work')).toContain('顔を見せて');
    expect(talk('service', 'move-for-work')).toContain('ヘルパー');
  });
});
