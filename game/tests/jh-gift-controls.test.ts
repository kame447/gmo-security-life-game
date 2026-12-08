import { describe, expect, it, vi } from 'vitest';
import { renderClubChoiceContent } from '../src/story/experience/jh-club-controls';
import { juniorHighGiftRegistration, bindJuniorHighGiftInventory, JH_GIFT_ID } from '../src/story/experience/jh-gift';
import { shopDom } from './fixtures/shop-review-dom';

const textOf = (el: HTMLElement): string => [el.textContent ?? '', ...Array.from(el.children).map(c => textOf(c as HTMLElement))].join('\n');
const btn = (view: HTMLElement, label: string) => {
  const found = Array.from(view.querySelectorAll<HTMLButtonElement>('button')).find(b => b.textContent === label);
  if (!found) throw new Error(`Missing ${label}`);
  return found;
};
const has = (view: HTMLElement, label: string) => Array.from(view.querySelectorAll('button')).some(b => b.textContent === label);
function setup(books: number) {
  const { document } = shopDom();
  (globalThis as { document?: unknown }).document = document;
  const view = document.createElement('div') as unknown as HTMLElement;
  const choose = vi.fn();
  const event = bindJuniorHighGiftInventory(juniorHighGiftRegistration().events, () => books).find(item => item.id === JH_GIFT_ID)!;
  expect(renderClubChoiceContent(view, { event, areaId: 'a', interactionId: 'b' }, choose, {} as never)).toBe(true);
  return { view, choose };
}

describe('junior high gift screen', () => {
  it('offers the paperback only when the player has one, and says so when comparing', () => {
    const withBook = setup(1);
    expect(has(withBook.view, 'かばんの文庫本を渡す')).toBe(true);
    btn(withBook.view, 'かばんの中を見る').click();
    expect(textOf(withBook.view)).toContain('文庫本：ある');
    btn(withBook.view, 'かばんの文庫本を渡す').click();
    expect(withBook.choose).toHaveBeenCalledWith('give-paperback');
    const without = setup(0);
    expect(has(without.view, 'かばんの文庫本を渡す')).toBe(false);
    btn(without.view, '贈り方を見比べる').click();
    expect(textOf(without.view)).toContain('今日は渡せない');
  });
  it('hands over the card only after a picture and a message are chosen', () => {
    const { view, choose } = setup(0);
    expect(btn(view, '作ったカードを渡す').disabled).toBe(true);
    btn(view, 'カードを作る').click();
    btn(view, '絵：花').click();
    expect(btn(view, '作ったカードを渡す').disabled).toBe(true);
    btn(view, '言葉：これからもよろしくね').click();
    expect(textOf(view)).toContain('「これからもよろしくね」と、花の絵');
    btn(view, '作ったカードを渡す').click();
    expect(choose).toHaveBeenCalledWith('give-handmade-card');
  });
  it('lets the player only congratulate or go back to look for a gift', () => {
    const a = setup(0); btn(a.view, 'お祝いの言葉だけ伝える').click();
    expect(a.choose).toHaveBeenCalledWith('congratulate');
    const b = setup(0); btn(b.view, 'いったん贈り物を探しに戻る').click();
    expect(b.choose).toHaveBeenCalledWith('keep-looking');
  });
});
