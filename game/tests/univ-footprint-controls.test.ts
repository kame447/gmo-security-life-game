import { describe, expect, it, vi } from 'vitest';
import { renderUnivChoiceContent } from '../src/story/experience/univ-controls';
import { univFootprint } from '../src/story/experience/univ-career';
import { shopDom } from './fixtures/shop-review-dom';

function setup() {
  const { document } = shopDom();
  (globalThis as { document?: unknown }).document = document;
  const view = document.createElement('div') as unknown as HTMLElement;
  const choose = vi.fn();
  const event = univFootprint('university');
  expect(renderUnivChoiceContent(view, { event, areaId: 'a', interactionId: 'b' }, choose)).toBe(true);
  return { view, choose };
}
const textOf = (el: HTMLElement): string => [el.textContent ?? '', ...Array.from(el.children).map(c => textOf(c as HTMLElement))].join('\n');
const btn = (view: HTMLElement, label: string) => {
  const found = Array.from(view.querySelectorAll<HTMLButtonElement>('button')).find(b => textOf(b).includes(label));
  if (!found) throw new Error(`Missing ${label}`);
  return found;
};

describe('univ footprint on the phone', () => {
  it('finds the public trip photo by searching the player’s name and can leave it', () => {
    const { view, choose } = setup();
    expect(textOf(view)).toContain('爆睡中');
    btn(view, '確かめ終えた').click();
    expect(choose).toHaveBeenCalledWith('leave');
  });

  it('needs both the friend’s deletion and the search removal before the delete result', () => {
    const { view, choose } = setup();
    btn(view, 'この結果について').click();
    btn(view, '検索結果からの削除をリクエスト').click();
    btn(view, '確かめ終えた').click();
    expect(choose).not.toHaveBeenCalled();
    expect(textOf(view)).toContain('投稿そのものはハルのアカウントに残っていて');
    Array.from(view.querySelectorAll<HTMLButtonElement>('button')).find(b => b.dataset.handsetHome !== undefined)!.click();
    btn(view, 'トーク').click();
    btn(view, 'ハル').click();
    btn(view, '消してほしいと頼む').click();
    expect(textOf(view)).toContain('今すぐ消すね');
    btn(view, '確かめ終えた').click();
    expect(choose).toHaveBeenCalledWith('delete');
  });
});
