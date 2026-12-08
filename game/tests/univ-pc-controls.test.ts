import { describe, expect, it, vi } from 'vitest';
import { renderUnivChoiceContent } from '../src/story/experience/univ-controls';
import { UNIV_PC_INFECTED } from '../src/story/experience/univ-security';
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
  expect(renderUnivChoiceContent(view, { event: UNIV_PC_INFECTED, areaId: 'a', interactionId: 'b' }, choose)).toBe(true);
  return { view, choose };
}

describe('univ infected pc controls', () => {
  it('needs the shared storage to be checked before consulting the help desk', () => {
    const { view, choose } = setup();
    btn(view, '情報窓口の案内を開く').click();
    expect(btn(view, '保存先と端末の状況を伝えて相談する').disabled).toBe(true);
    btn(view, '共有の保存先を開く').click();
    expect(textOf(view)).toContain('昨日 18:02 の版：開ける');
    btn(view, '情報窓口の案内を開く').click();
    expect(textOf(view)).toContain('共有の保存先（昨日 18:02 の版あり）');
    btn(view, '保存先と端末の状況を伝えて相談する').click();
    expect(choose).toHaveBeenCalledWith('ask');
  });
  it('lets the player open the payment screen and pay without checking anything else', () => {
    const { view, choose } = setup();
    btn(view, '支払いの案内を開く').click();
    btn(view, '表示された5万円の支払いを進める').click();
    expect(choose).toHaveBeenCalledWith('pay');
  });
});
