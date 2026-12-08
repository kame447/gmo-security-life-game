import { describe, expect, it, vi } from 'vitest';
import { renderUnivChoiceContent } from '../src/story/experience/univ-controls';
import { univCafeShift } from '../src/story/experience/univ-daily';
import { shopDom } from './fixtures/shop-review-dom';

const textOf = (el: HTMLElement): string => [el.textContent ?? '', ...Array.from(el.children).map(c => textOf(c as HTMLElement))].join('\n');
function setup(route: 'university' | 'employment' = 'university') {
  const { document } = shopDom();
  (globalThis as { document?: unknown }).document = document;
  const view = document.createElement('div') as unknown as HTMLElement;
  const choose = vi.fn();
  const event = univCafeShift(route).event;
  const handled = renderUnivChoiceContent(view, { event, areaId: 'a', interactionId: 'b' }, choose);
  return { view, choose, handled };
}
const day = (view: HTMLElement, name: string) => {
  const found = Array.from(view.querySelectorAll<HTMLButtonElement>('button')).find(b => b.dataset.shiftDay === name);
  if (!found) throw new Error(`Missing day ${name}`);
  return found;
};
const decide = (view: HTMLElement) =>
  Array.from(view.querySelectorAll<HTMLButtonElement>('button')).find(b => /で決める$|曜日を選んで決める$/.test(b.textContent ?? ''))!;

describe('univ cafe shift screen', () => {
  it('reaches the existing many choice with five shift days', () => {
    const { view, choose } = setup();
    for (const d of ['月', '火', '水', '木', '金']) day(view, d).click();
    expect(textOf(view)).toContain('シフト：週5日');
    decide(view).click();
    expect(choose).toHaveBeenCalledWith('many');
  });
  it('reaches the existing few choice with two shift days, in any weekdays', () => {
    const { view, choose } = setup();
    day(view, '土').click();
    expect(decide(view).disabled).toBe(true);
    day(view, '日').click();
    expect(textOf(view)).toContain('シフト：週2日');
    decide(view).click();
    expect(choose).toHaveBeenCalledWith('few');
  });
  it('adds a line about what happens on each day that gets a shift, and drops it when taken back', () => {
    const { view } = setup();
    day(view, '土').click();
    expect(textOf(view)).toContain('友達との約束と重なる');
    day(view, '水').click();
    expect(textOf(view)).toContain('ゼミのあとで、帰りが遅くなる');
    day(view, '土').click();
    expect(textOf(view)).not.toContain('友達との約束と重なる');
  });
  it('does not allow a count that has no matching choice, and lets the player take a day back', () => {
    const { view, choose } = setup();
    for (const d of ['月', '火', '水']) day(view, d).click();
    expect(decide(view).disabled).toBe(true);
    day(view, '水').click();
    expect(decide(view).disabled).toBe(false);
    expect(choose).not.toHaveBeenCalled();
  });
  it('leaves the employed route to the original screen', () => {
    expect(setup('employment').handled).toBe(false);
  });
});
