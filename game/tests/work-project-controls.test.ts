import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PendingLifeChoice } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { storyExperienceEvents } from '../src/story/events';
import { WORK_TIMELINE } from '../src/story/experience/work-timeline';
import { renderWorkProjectChoiceContent } from '../src/story/experience/work-project-controls';
import { shopDom } from './fixtures/shop-review-dom';

afterEach(() => vi.unstubAllGlobals());

function open() {
  const { document } = shopDom();
  const container = document.createElement('div') as unknown as HTMLElement;
  const event = storyExperienceEvents(new LifeState()).find(item => item.id === WORK_TIMELINE.project)!;
  const chosen: string[] = [];
  const pending = { event, areaId: 'office-interior', interactionId: 'x' } as PendingLifeChoice;
  expect(renderWorkProjectChoiceContent(container, pending, id => chosen.push(id))).toBe(true);
  const all = (root: any): any[] => [root, ...root.children.flatMap(all)];
  const nodes = all(container);
  const pick = (task: string) => nodes.find(n => n.dataset?.task === task).fire('click');
  const save = () => nodes.find(n => n.className === 'work-project-save');
  return { chosen, pick, save, text: () => nodes.map(n => n.textContent).join('\n') };
}

describe('work project plan screen', () => {
  it('cannot be saved until exactly three tasks use the six hours', () => {
    const view = open();
    expect(view.save().disabled).toBe(true);
    view.pick('progress'); view.pick('deadline');
    expect(view.text()).toContain('使う時間：4／6時間');
    view.save().fire('click');
    expect(view.chosen).toEqual([]);
  });

  it('saves schedule when two or more coordination tasks are picked', () => {
    const view = open();
    view.pick('progress'); view.pick('window'); view.pick('sheets');
    view.pick('changes');
    expect(view.text()).toContain('使う時間：6／6時間（調整 2件・資料 1件）');
    view.save().fire('click');
    expect(view.chosen).toEqual(['schedule']);
  });

  it('saves records when records tasks make up the plan', () => {
    const view = open();
    view.pick('sheets'); view.pick('changes'); view.pick('progress');
    view.save().fire('click');
    expect(view.chosen).toEqual(['records']);
  });
});
