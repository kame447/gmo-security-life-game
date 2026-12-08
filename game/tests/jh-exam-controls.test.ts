import { describe, expect, it, vi } from 'vitest';
import { renderParkChoiceContent } from '../src/story/experience/jh-park-controls';
import { JH_EXAM, JH_RETRY_EXAM } from '../src/story/experience/jh-admissions-scenes';
import { shopDom } from './fixtures/shop-review-dom';

const textOf = (el: HTMLElement): string => [el.textContent ?? '', ...Array.from(el.children).map(c => textOf(c as HTMLElement))].join('\n');
const btn = (view: HTMLElement, label: string) => {
  const found = Array.from(view.querySelectorAll<HTMLButtonElement>('button')).find(b => b.textContent === label);
  if (!found) throw new Error(`Missing ${label}`);
  return found;
};
function setup(scene = JH_EXAM) {
  const { document } = shopDom();
  (globalThis as { document?: unknown }).document = document;
  const view = document.createElement('div') as unknown as HTMLElement;
  const choose = vi.fn();
  const handled = renderParkChoiceContent(view, { event: scene, areaId: 'a', interactionId: 'b' }, choose);
  return { view, choose, handled };
}

describe('junior high entrance exam screen', () => {
  it('reaches mark after marking, answering the easy questions, returning and writing', () => {
    const { view, choose } = setup();
    expect(btn(view, '印をつけて進んだところで提出する').disabled).toBe(true);
    btn(view, '問1を見る').click();
    btn(view, '問1に印をつけて、次の問題へ').click();
    btn(view, '27').click();
    btn(view, '16cm').click();
    expect(textOf(view)).toContain('（答えた）');
    expect(btn(view, '印をつけて進んだところで提出する').disabled).toBe(true);
    btn(view, '問1を見る').click();
    btn(view, '印をつけた問1に戻る').click();
    btn(view, '途中までの考えを書く').click();
    btn(view, '印をつけて進んだところで提出する').click();
    expect(choose).toHaveBeenCalledWith('mark');
  });
  it('reaches draw after both givens are written into the diagram', () => {
    const { view, choose } = setup();
    btn(view, '問1の図を描く').click();
    btn(view, 'えんぴつ3本とノート2冊で480円').click();
    expect(btn(view, '図に描いたところで提出する').disabled).toBe(true);
    btn(view, 'えんぴつ1本とノート2冊で320円').click();
    expect(textOf(view)).toContain('えんぴつ2本」が160円');
    btn(view, '図に描いたところで提出する').click();
    expect(choose).toHaveBeenCalledWith('draw');
  });
  it('shows only the old choices of the second-round exam for a save decided at the application', () => {
    const { view, choose, handled } = setup(JH_RETRY_EXAM);
    expect(handled).toBe(true);
    expect(Array.from(view.querySelectorAll('button')).map(b => (b as HTMLElement).dataset.choiceId)).toEqual(['outline', 'example']);
    btn(view, '気づいた違いを並べ、最初に話すことを決める').click();
    expect(choose).toHaveBeenCalledWith('outline');
  });
});
