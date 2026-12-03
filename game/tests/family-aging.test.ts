import { describe, expect, it } from 'vitest';
import { agedNpcId } from '../src/render/family-aging';
import { npcParts } from '../src/render/npc-sprite';
describe('family stage aging', () => {
  it.each(['mother', 'father'])('ages %s without changing its underlying face or clothing', name => {
    const young = npcParts(name);
    expect(agedNpcId(name, 'junior-high')).toBe(name);
    for (const stage of ['university', 'work', 'later']) {
      const old = npcParts(agedNpcId(name, stage));
      expect(old.grids).toEqual(young.grids);
      expect(old.colors.h).not.toBe(young.colors.h);
      expect(old.colors.c).toBe(young.colors.c);
    }
    expect(npcParts(agedNpcId(name, 'university')).colors.h).not.toBe(npcParts(agedNpcId(name, 'later')).colors.h);
  });
  it('does not age students and store clerks', () => expect(agedNpcId('classmate', 'later')).toBe('classmate'));
});
