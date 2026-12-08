import { describe, expect, it } from 'vitest';
import type { InteractionDef } from '../core/types';
import { LifeState } from '../events/life-state';
import { NpcDialogue } from './npc-dialogue';

const friend: InteractionDef = { id: 'univ-friend', eventKey: 'school.university.friend', kind: 'npc', name: 'ゼミの友達', x: 1, y: 1, solid: true, lines: ['こんにちは'] };
const fourth = (stage: string) => {
  const dialogue = new NpcDialogue(), ctx = { stage, stepsDone: [] as string[], life: LifeState.fresh() };
  return Array.from({ length: 4 }, () => dialogue.next(friend, 'univ', ctx)?.[0] ?? '')[3];
};

describe('university repeat reactions', () => {
  it('keeps a visitor-facing tone for non-students and the friendly tone for students', () => {
    expect(fourth('work')).toContain('見学の方');
    expect(fourth('university')).toContain('また来たの');
  });
});
