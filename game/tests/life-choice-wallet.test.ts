import { describe, expect, it } from 'vitest';
import { STORY_EVENTS } from '../src/story/events';

describe('wallet for price-sensitive choices', () => {
  it('marks the three requested monetary decisions without changing non-monetary decisions', () => {
    const ids = STORY_EVENTS.filter(event => event.showWallet).map(event => event.id).sort();
    expect(ids).toEqual(['story.hs.study', 'story.jh.gift', 'story.univ.living']);
    for (const id of ids) {
      const event = STORY_EVENTS.find(item => item.id === id)!;
      expect(event.choices?.some(choice => (choice.score?.moneyYen ?? 0) < 0)).toBe(true);
    }
  });
});
