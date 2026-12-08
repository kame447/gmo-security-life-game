import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PendingLifeChoice } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { storyExperienceEvents } from '../src/story/events';
import { WORK_TIMELINE } from '../src/story/experience/work-timeline';
import { renderWorkPaydayChoiceContent } from '../src/story/experience/work-payday-controls';
import { shopDom } from './fixtures/shop-review-dom';

afterEach(() => vi.unstubAllGlobals());

function open() {
  const { document } = shopDom();
  const container = document.createElement('div') as unknown as HTMLElement;
  const event = storyExperienceEvents(new LifeState()).find(item => item.id === WORK_TIMELINE.payday)!;
  const chosen: string[] = [];
  const pending = { event, areaId: 'office-floor-9', interactionId: 'x' } as PendingLifeChoice;
  expect(renderWorkPaydayChoiceContent(container, pending, id => chosen.push(id))).toBe(true);
  const all = (root: any): any[] => [root, ...root.children.flatMap(all)];
  const nodes = all(container);
  const step = (category: string, dir: 'more' | 'less') =>
    nodes.find(n => n.dataset?.category === category && n.dataset?.step === dir).fire('click');
  const save = () => nodes.find(n => n.className === 'work-payday-save');
  return { chosen, step, save, text: () => nodes.map(n => n.textContent).join('\n') };
}

describe('work payday budget screen', () => {
  it('starts fully allocated and keeps the saving-first allocation as save', () => {
    const view = open();
    expect(view.text()).toContain('貯金：口座に 50,000円 が残る');
    view.save().fire('click');
    expect(view.chosen).toEqual(['save']);
  });

  it('maps a leisure-first allocation to balance, and needs every 10,000 yen to be placed', () => {
    const view = open();
    view.step('saving', 'less'); view.step('saving', 'less');
    expect(view.save().disabled).toBe(true);
    view.save().fire('click');
    expect(view.chosen).toEqual([]);
    expect(view.text()).toContain('まだ配分していない分：20,000円');
    view.step('hobby', 'more'); view.step('people', 'more');
    expect(view.save().disabled).toBe(false);
    view.save().fire('click');
    expect(view.chosen).toEqual(['balance']);
  });

  it('cannot hand out more than the remaining amount', () => {
    const view = open();
    view.step('hobby', 'more');
    expect(view.text()).toContain('貯金：口座に 50,000円');
    expect(view.text()).toContain('趣味・楽しみ：3回分');
  });
});
