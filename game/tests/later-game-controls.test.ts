import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PendingLifeChoice } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { storyExperienceEvents } from '../src/story/events';
import { LATER_CHILD_GAME_ID, LATER_NEPHEW_GAME, LATER_NEPHEW_GAME_ID } from '../src/story/experience/later-game';
import { renderLaterGameChoiceContent } from '../src/story/experience/later-game-controls';
import { laterEvaluationEvents } from '../src/story/experience/later-life';
import { shopDom } from './fixtures/shop-review-dom';

afterEach(() => vi.unstubAllGlobals());

function open(eventId: string, saved: boolean) {
  const { document } = shopDom();
  const container = document.createElement('div') as unknown as HTMLElement;
  const events = storyExperienceEvents(new LifeState());
  const base = events.find(item => item.id === eventId)!;
  const live = laterEvaluationEvents([base])[0];
  const event = saved ? { ...live, choices: LATER_NEPHEW_GAME.event.choices } : live;
  const chosen: string[] = [];
  const pending = { event, areaId: 'home-family-interior', interactionId: 'x' } as PendingLifeChoice;
  expect(renderLaterGameChoiceContent(container, pending, id => chosen.push(id))).toBe(true);
  const all = (root: any): any[] => [root, ...root.children.flatMap(all)];
  const nodes = all(container);
  const click = (match: (n: any) => boolean) => { const n = nodes.find(match); if (!n) throw new Error('missing'); n.fire('click'); };
  return { chosen, click, nodes, setting: (key: string) => (n: any) => n.dataset.setting === key,
    text: () => nodes.map(n => n.textContent).join('\n') };
}

describe('later device settings screen', () => {
  it('leaves the child device unchanged, then changes it only after approval is switched on', () => {
    const view = open(LATER_CHILD_GAME_ID, false);
    expect(view.text()).toContain('設定は変えず、端末を預かる');
    view.click(view.setting('approval'));
    expect(view.text()).toContain('この設定を保存する');
    view.click(n => n.className === 'later-device-save');
    expect(view.chosen).toEqual(['configure-approval']);
  });

  it('keeps the unchanged path and the review path available', () => {
    const view = open(LATER_CHILD_GAME_ID, false);
    view.click(n => n.className === 'later-device-save');
    view.click(n => n.dataset?.choiceId === 'review');
    expect(view.chosen).toEqual(['pause-device', 'review']);
  });

  it('commits the nephew settings only when approval and card removal agree', () => {
    const view = open(LATER_NEPHEW_GAME_ID, false);
    view.click(view.setting('approval'));
    view.click(n => n.className === 'later-device-save');
    expect(view.chosen).toEqual([]);
    expect(view.text()).toContain('両方そろえるか、今回は変えずに甥と話しましょう');
    view.click(view.setting('card'));
    view.click(n => n.className === 'later-device-save');
    expect(view.chosen).toEqual(['remove-card']);
  });

  it('maps to the old choice ids for events that only have saved choices', () => {
    const view = open(LATER_NEPHEW_GAME_ID, true);
    view.click(n => n.className === 'later-device-save');
    expect(view.chosen).toEqual(['pay']);
  });
});
