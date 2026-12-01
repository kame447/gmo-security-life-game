import { describe, expect, it } from 'vitest';
import { STORY_EVENTS } from '../src/story/events';
import { STORY_STAGES } from '../src/story/config';
import { meetsCondition } from '../src/story/director';

describe('OS update choices', () => {
  it('offers immediate, scheduled and unscheduled decisions while retaining old save IDs', () => {
    const id = 'story.jh.os-update';
    const event = STORY_EVENTS.find(e => e.id === id)!;
    expect(Object.fromEntries(event.choices!.map(c => [c.id, c.score?.judgment]))).toEqual({ later: 'risky', now: 'safe', immediate: 'safe' });
    const follow = STORY_STAGES.flatMap(s => s.steps).find(s => s.eventId === 'story.hs.phone-hijack')!;
    expect(meetsCondition(follow.when!, { [id]: 'later' })).toBe(true);
    expect(meetsCondition(follow.when!, { [id]: 'now' })).toBe(false);
    expect(meetsCondition(follow.when!, { [id]: 'immediate' })).toBe(false);
    expect(event.intro.join('')).not.toContain('20時');
  });
});
