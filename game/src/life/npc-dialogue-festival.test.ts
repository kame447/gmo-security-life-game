import { describe, expect, it } from 'vitest';
import type { InteractionDef } from '../core/types';
import { LifeState } from '../events/life-state';
import { NpcDialogue } from './npc-dialogue';

const aoi: InteractionDef = { id: 'school-classmate', eventKey: 'school.high.friend', kind: 'npc', name: 'アオイ', x: 1, y: 1, solid: true, lines: ['いつもの台詞'] };
const talk = (stepsDone: string[]) => {
  const dialogue = new NpcDialogue(), ctx = { stage: 'high-school', stepsDone, life: LifeState.fresh() };
  return [0, 1].map(() => dialogue.next(aoi, 'school', ctx)?.[0]).join('/');
};

describe('after-festival classmate lines', () => {
  it('does not treat the festival as finished before the festival day', () => {
    expect(talk(['story.hs.festival-materials'])).not.toContain('文化祭が終わって');
  });
  it('treats it as finished once the festival day is done', () => {
    expect(talk(['story.hs.festival-materials', 'story.hs.festival-day'])).toContain('文化祭が終わって');
  });
});
