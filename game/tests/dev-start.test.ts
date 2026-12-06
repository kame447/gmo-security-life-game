import { describe, expect, it } from 'vitest';
import { createDevStartSave, DEV_START_SCENES } from '../src/app/dev-start';
import { activeSaveKey } from '../src/app/save-slot';
import { SAVE_KEY } from '../src/app/local-save';
import { LifeState } from '../src/events/life-state';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { jhEnrollmentFlag } from '../src/story/experience/jh-admissions';
import { parseStorySave } from '../src/story/state';
import { buildWorld } from '../src/world';

describe('developer start at high school', () => {
  it('builds a valid save at the start of the high-school stage for each course', () => {
    const world = buildWorld();
    for (const [id, { course }] of Object.entries(DEV_START_SCENES)) {
      const data = createDevStartSave(world, id as keyof typeof DEV_START_SCENES);
      const story = parseStorySave(data.story, STORY_EXPERIENCES.layout)!;
      expect(STORY_EXPERIENCES.layout.stages[story.stageIndex].id, id).toBe('high-school');
      expect(story).toMatchObject({ phase: 'stage', stepsDone: [] });
      expect(LifeState.from(data.life).flag(jhEnrollmentFlag(course)), id).toBe(true);
      expect(data.phone?.owned).toBe(true);
      expect(data.assets?.items.some(item => item.itemId === 'transit-ic-card')).toBe(true);
    }
  });

  it('uses its own save slot so the ordinary save is never touched', () => {
    expect(activeSaveKey('?localReview=hs-start')).toBe(`${SAVE_KEY}.review.hs-start`);
    expect(activeSaveKey('')).toBe(SAVE_KEY);
  });
});
