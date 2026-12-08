import { describe, expect, it, vi } from 'vitest';
import { renderAccountChoiceContent } from '../src/story/experience/jh-account-controls';
import { JH_FATHER_BIKE } from '../src/story/experience/jh-father';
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
  expect(renderAccountChoiceContent(view, { event: JH_FATHER_BIKE.event as never, areaId: 'a', interactionId: 'b' }, choose)).toBe(true);
  return { view, choose };
}

describe('junior high bike check', () => {
  it('lets the player defer', () => {
    const { view, choose } = setup();
    btn(view, 'また今度にする').click();
    expect(choose).toHaveBeenCalledWith('later');
  });
  it('finishes the tire check only after the soft front tire is pumped into the marked range', () => {
    const { view, choose } = setup();
    btn(view, 'タイヤ').click();
    btn(view, '前輪を押す').click();
    expect(textOf(view)).toContain('やわらかい');
    expect(btn(view, '空気を補えたので、点検を終える').disabled).toBe(true);
    btn(view, '前輪にポンプで空気を入れる').click();
    btn(view, '前輪にポンプで空気を入れる').click();
    btn(view, '前輪を押す').click();
    expect(textOf(view)).toContain('ほどよくかたい');
    btn(view, '空気を補えたので、点検を終える').click();
    expect(choose).toHaveBeenCalledWith('check-tires');
  });
  it('finishes the light check once the beam is centered', () => {
    const { view, choose } = setup();
    btn(view, 'ライト').click();
    btn(view, 'ライトを点ける').click();
    expect(textOf(view)).toContain('左に 2 目盛り寄っている');
    btn(view, '父に「もう少し右」と伝える').click();
    expect(btn(view, 'ライトの向きが合ったので、点検を終える').disabled).toBe(true);
    btn(view, '父に「もう少し右」と伝える').click();
    expect(textOf(view)).toContain('真ん中');
    btn(view, 'ライトの向きが合ったので、点検を終える').click();
    expect(choose).toHaveBeenCalledWith('check-light');
  });
});
