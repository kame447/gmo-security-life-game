import { describe, expect, it, vi } from 'vitest';
import { renderHighSchoolSports } from '../src/story/experience/hs-sports-controls';
import { HS_DAILY_EVENTS, HS_CLUB_SPORTS_ID } from '../src/story/experience/hs-daily';
import { shopDom } from './fixtures/shop-review-dom';

const textOf = (el: HTMLElement): string => [el.textContent ?? '', ...Array.from(el.children).map(c => textOf(c as HTMLElement))].join('\n');
const btn = (view: HTMLElement, label: string) => {
  const found = Array.from(view.querySelectorAll<HTMLButtonElement>('button')).find(b => b.textContent === label);
  if (!found) throw new Error(`Missing ${label}`);
  return found;
};
function setup() {
  const { document } = shopDom();
  (globalThis as { document?: unknown }).document = document;
  const view = document.createElement('div') as unknown as HTMLElement;
  const choose = vi.fn();
  const event = HS_DAILY_EVENTS.find(item => item.id === HS_CLUB_SPORTS_ID)!;
  expect(renderHighSchoolSports(view, { event, areaId: 'a', interactionId: 'b' }, choose)).toBe(true);
  return { view, choose };
}

describe('high school sports tournament screen', () => {
  it('reaches practice after walking every place and agreeing a signal', () => {
    const { view, choose } = setup();
    expect(btn(view, '会場の動き方を決めて終える').disabled).toBe(true);
    btn(view, '会場を歩く').click();
    for (const place of ['入口', '更衣室', 'コート', '観客席の裏']) btn(view, place).click();
    expect(textOf(view)).toContain('二つに分かれていて、迷いやすい');
    expect(btn(view, '会場の動き方を決めて終える').disabled).toBe(true);
    btn(view, '合図：名前を呼ぶ').click();
    btn(view, '会場の動き方を決めて終える').click();
    expect(choose).toHaveBeenCalledWith('practice');
  });
  it('reaches balance only with both practice and study in the afternoon', () => {
    const { view, choose } = setup();
    btn(view, '放課後の時間を割り振る').click();
    for (const time of ['16:00', '17:00', '18:00']) btn(view, `${time}：未定`).click();
    expect(textOf(view)).toContain('練習 3 時間・勉強 0 時間');
    expect(btn(view, 'この時間割で終える').disabled).toBe(true);
    btn(view, '18:00：練習').click();
    expect(textOf(view)).toContain('練習 2 時間・勉強 1 時間');
    btn(view, 'この時間割で終える').click();
    expect(choose).toHaveBeenCalledWith('balance');
  });
});
