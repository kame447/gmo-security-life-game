import { describe, expect, it } from 'vitest';
import { LifeState } from '../src/events/life-state';
import { storyExperienceEvents } from '../src/story/events';

describe('goal hint and runtime speaker agree', () => {
  it('shows a senior colleague as the speaker of the first day, as the goal hint (先輩) says', () => {
    const events = storyExperienceEvents(LifeState.fresh()).filter(event => event.id === 'story.work.first-day');
    expect(events.length).toBeGreaterThan(0);
    for (const event of events) expect(event.speaker).toContain('先輩');
  });
});
