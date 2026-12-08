import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PendingLifeChoice } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { storyExperienceEvents } from '../src/story/events';
import { WORK_TIMELINE } from '../src/story/experience/work-timeline';
import { renderWorkAccountChoiceContent } from '../src/story/experience/work-account-controls';
import { shopDom } from './fixtures/shop-review-dom';

afterEach(() => vi.unstubAllGlobals());

function open() {
  const { document } = shopDom();
  const container = document.createElement('div') as unknown as HTMLElement;
  const event = storyExperienceEvents(new LifeState()).find(item => item.id === WORK_TIMELINE.accountSetup)!;
  const chosen: string[] = [];
  const pending = { event, areaId: 'office-interior', interactionId: 'x' } as PendingLifeChoice;
  expect(renderWorkAccountChoiceContent(container, pending, id => chosen.push(id))).toBe(true);
  const all = (root: any): any[] => [root, ...root.children.flatMap(all)];
  const nodes = all(container);
  const click = (match: (n: any) => boolean) => { const n = nodes.find(match); if (!n) throw new Error('missing'); n.fire('click'); };
  return { chosen, click, nodes, text: () => nodes.map(n => n.textContent).join('\n') };
}
const save = (n: any) => n.className === 'work-account-save';

describe('work account setup screen', () => {
  it('has no free-text field and starts from the reused private password', () => {
    const view = open();
    expect(view.nodes.some(n => n.tagName?.toLowerCase() === 'input')).toBe(false);
    expect(view.text()).toContain('私用の「PicDays」でも使われています');
    view.click(save);
    expect(view.chosen).toEqual(['reuse']);
  });

  it('saves unique only with a new password and the additional authentication', () => {
    const view = open();
    view.click(n => n.dataset?.password === 'new-a');
    view.click(n => n.dataset?.setting === 'mfa');
    view.click(save);
    expect(view.chosen).toEqual(['unique']);
  });

  it('does not save a mixed combination and explains neutrally', () => {
    const view = open();
    view.click(n => n.dataset?.password === 'new-b');
    view.click(save);
    expect(view.chosen).toEqual([]);
    expect(view.text()).toContain('両方を設定するか、今回は私用と同じパスワードのまま保存します');
  });
});
