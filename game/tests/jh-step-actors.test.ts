import { expect, it } from 'vitest';
import { LifeState } from '../src/events/life-state';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { activeExperiencePlacements, experienceWindowOpen, installExperiencePlacements } from '../src/story/experience/registry';
import { buildWorld } from '../src/world';

// #394 §3: 中学の必須イベントは、話しかける相手が、そのイベントの間に実際にどこかの場所に立っている。
// 「いない先生と話せと言われる」「相手が突然消える」を、step ごとに全配置から機械的に確かめる。
it('has the actor of every junior-high required conversation standing somewhere while the step is open', () => {
  const stage = STORY_EXPERIENCES.layout.stages.find(item => item.id === 'junior-high')!;
  const missing: string[] = [];
  let checked = 0;
  for (const step of stage.steps) {
    const state = new LifeState();
    for (const earlier of stage.steps) {
      if (earlier === step) break;
      state.record(earlier.eventId, null);
    }
    const position = { stageId: stage.id, stepId: step.eventId };
    const scenes = STORY_EXPERIENCES.scenes.filter(entry => entry.mode === 'required' &&
      entry.scene.event.id === step.eventId && experienceWindowOpen(entry.at, position, state));
    const world = buildWorld();
    installExperiencePlacements(world, activeExperiencePlacements(STORY_EXPERIENCES.placements, position, state));
    for (const { scene } of scenes) {
      if (scene.trigger.type !== 'interact') continue;
      checked++;
      const { eventKey } = scene.trigger;
      const allowedAreas = scene.trigger.areaIds;
      if (![...world.areas.values()].some(area => (!allowedAreas || allowedAreas.includes(area.def.id)) &&
          area.interactions.some(item => item.eventKey === eventKey))) {
        missing.push(`${step.eventId}: ${eventKey}`);
      }
    }
  }
  expect(checked).toBeGreaterThan(10);
  expect(missing).toEqual([]);
});
