import { describe, expect, it } from 'vitest';
import { APP_SCREENS } from '../src/story/experience/app-screens';
import { STORY_EXPERIENCE_EVALUATION } from '../src/story/events';

describe('app screens for post-junior-high security events', () => {
  it('only map existing events and their real choice ids', () => {
    for (const [eventId, screen] of Object.entries(APP_SCREENS)) {
      const event = STORY_EXPERIENCE_EVALUATION.find(item => item.id === eventId);
      expect(event, eventId).toBeDefined();
      expect(event!.category, eventId).toBe('security');
      const ids = new Set(event!.choices?.map(choice => choice.id));
      for (const id of Object.keys(screen.actions ?? {})) expect(ids.has(id), `${eventId}/${id}`).toBe(true);
    }
  });
});
