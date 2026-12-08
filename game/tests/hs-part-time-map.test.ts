import { describe, expect, it, vi } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { PlayerAssets } from '../src/state/assets';
import { StoryDirector } from '../src/story/director';
import { storyExperienceEvents } from '../src/story/events';
import { HS_PART_TIME_CUSTOMER_KEY, HS_PART_TIME_ID, HS_PART_TIME_WAGE_YEN } from '../src/story/experience/hs-daily';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { buildWorld } from '../src/world';
import { EXPERIENCE_STEP_LAYOUT, newStoryState, type StorySave } from '../src/story/state';

const KONBINI = 'neighbor-shop-konbini-interior';
const ids = STORY_EXPERIENCES.layout.stages[1].steps.map(step => step.eventId);

function atShift(life = new LifeState(), choices: Record<string, string> = { 'story.jh.club': 'none' }) {
  const save: StorySave = { ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout), phase: 'stage', stageIndex: 1,
    choices, stepsDone: ids.slice(0, ids.indexOf(HS_PART_TIME_ID)) };
  const story = StoryDirector.resume(save, new LifeEventDirector(storyExperienceEvents(life), life));
  const paid: number[] = [];
  story.attach({ present: vi.fn(() => true), experienceAssets: new PlayerAssets({ moneyYen: 0, items: [] }), say: () => true, warp: () => true,
    areaId: () => KONBINI, setPhoneOwned: () => {}, changeMoney: delta => { paid.push(delta); return true; }, addItem: () => true,
    money: () => 0, itemCount: () => 0, notice: () => {}, deliverMail: () => {} });
  return { story, life, paid };
}
const talk = (story: StoryDirector, eventKey: string) =>
  story.onMapEvent({ type: 'interact', eventKey, interactionId: eventKey, areaId: KONBINI });

describe('first shift on the map (#434 §2)', () => {
  it('goes from the manager to a customer at the register and pays once, without any choice', () => {
    const t = atShift();
    expect(talk(t.story, 'shopping.konbini.clerk')?.lines.join('')).toContain('レジ');
    expect(t.story.currentStep?.eventId).toBe(HS_PART_TIME_ID);
    expect(t.paid).toEqual([]);
    const reply = talk(t.story, HS_PART_TIME_CUSTOMER_KEY);
    expect(reply?.lines.join('')).toContain('30,000円');
    expect(t.life.experienced(HS_PART_TIME_ID)).toBe(true);
    expect(t.paid).toEqual([HS_PART_TIME_WAGE_YEN]);
    expect(t.story.currentStep?.eventId).not.toBe(HS_PART_TIME_ID);
  });

  it('does not pay again for a shift already recorded by an old save', () => {
    const life = new LifeState();
    life.record(HS_PART_TIME_ID, 'confirm-price');
    const t = atShift(life, { 'story.jh.club': 'none', [HS_PART_TIME_ID]: 'confirm-price' });
    talk(t.story, HS_PART_TIME_CUSTOMER_KEY);
    expect(t.paid).toEqual([]);
  });

  it('places the customer next to the register only during the shift, on a walkable tile', () => {
    const area = buildWorld().areas.get(KONBINI)!;
    const placement = STORY_EXPERIENCES.placements.find(p => p.interaction?.eventKey === HS_PART_TIME_CUSTOMER_KEY)!;
    expect(placement.at.stepIds).toEqual([HS_PART_TIME_ID]);
    const { x, y } = placement.interaction!;
    expect(area.solid[y * area.width + x]).toBe(0);
    expect(area.interactionAt.has(y * area.width + x)).toBe(false);
  });
});
