import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PendingLifeChoice } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { storyExperienceEvents } from '../src/story/events';
import { LATER_PARENTS_ID } from '../src/story/experience/later-parents';
import { renderLaterParentsChoiceContent } from '../src/story/experience/later-parents-controls';
import { shopDom } from './fixtures/shop-review-dom';

afterEach(() => vi.unstubAllGlobals());

function open() {
  const { document } = shopDom();
  const container = document.createElement('div') as unknown as HTMLElement;
  const event = storyExperienceEvents(new LifeState()).find(item => item.id === LATER_PARENTS_ID)!;
  const chosen: string[] = [];
  const pending = { event, areaId: 'home-family-interior', interactionId: 'x' } as PendingLifeChoice;
  expect(renderLaterParentsChoiceContent(container, pending, id => chosen.push(id))).toBe(true);
  const all = (root: any): any[] => [root, ...root.children.flatMap(all)];
  const nodes = all(container);
  const assign = (task: string, owner: string) => nodes.find(n => n.dataset?.task === task && n.dataset?.owner === owner).fire('click');
  const save = () => nodes.find(n => n.className === 'later-parents-save');
  return { chosen, assign, save, text: () => nodes.map(n => n.textContent).join('\n') };
}

describe('later parents plan screen', () => {
  it('saves family-only sharing as share-support', () => {
    const view = open();
    view.save().fire('click');
    expect(view.chosen).toEqual(['share-support']);
  });

  it('saves community-support as soon as any task goes to the community, and shows the conditions', () => {
    const view = open();
    view.assign('night', 'community');
    expect(view.text()).toContain('窓口での相談と手続きが要る');
    view.save().fire('click');
    expect(view.chosen).toEqual(['community-support']);
  });

  it('lets the mother keep a task herself without forcing community support', () => {
    const view = open();
    view.assign('shopping', 'mother');
    expect(view.text()).toContain('本人は続けたいが');
    view.save().fire('click');
    expect(view.chosen).toEqual(['share-support']);
  });
});
