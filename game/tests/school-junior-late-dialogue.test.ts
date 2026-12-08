import { describe, expect, it } from 'vitest';
import { buildWorld } from '../src/world';
import { schoolBackgroundDialogue } from '../src/life/school-dialogue';

const FIRST_WEEK = /どの教室から見て回る|最初は何をするんだろう|どの階段が近い|新しい上履き|体育館まで行ってみた/;

describe('junior high talk after the club step', () => {
  const world = buildWorld();
  const actors = [...world.areas].filter(([id]) => /^school-(classroom|corridor|staff-room)/.test(id)).flatMap(([areaId, area]) =>
    area.def.interactions.filter(a => a.kind === 'npc').map(actor => ({ areaId, actor })));
  const talk = (stepsDone: string[], stepId: string) => actors.flatMap(({ areaId, actor }) =>
    schoolBackgroundDialogue(actor, areaId, { stage: 'junior-high', stepId, stepsDone }, 'prospective') ?? []);

  it('drops first-week remarks once the club step is done', () => {
    const lines = talk(['story.jh.entrance', 'story.jh.club'], 'story.jh.admissions.application');
    expect(lines.length).toBeGreaterThan(50);
    expect(lines.join('\n')).not.toMatch(FIRST_WEEK);
  });

  it('keeps them while the club step is current', () => {
    expect(talk(['story.jh.entrance'], 'story.jh.club').join('\n')).toMatch(FIRST_WEEK);
  });

  it('never returns an empty conversation', () => {
    for (const { areaId, actor } of actors) {
      const lines = schoolBackgroundDialogue(actor, areaId, { stage: 'junior-high', stepId: 'story.jh.os-update', stepsDone: ['story.jh.entrance', 'story.jh.club'] }, 'prospective');
      if (lines) expect(lines.length, actor.id).toBeGreaterThan(0);
    }
  });
});
