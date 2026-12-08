import { describe, expect, it, vi } from 'vitest';
import { renderAppChoiceContent } from '../src/story/experience/app-screens';
import { storyExperienceEvents } from '../src/story/events';
import { LifeState } from '../src/events/life-state';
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
  const event = storyExperienceEvents(new LifeState()).find(item => item.id === 'story.hs.phone-hijack');
  if (!event) throw new Error('phone-hijack event is missing');
  expect(renderAppChoiceContent(view, { event, areaId: 'a', interactionId: 'b' }, choose)).toBe(true);
  return { view, choose };
}

describe('phone hijack settings screen', () => {
  it('keeps the phone as it is when the player chooses to', () => {
    const { view, choose } = setup();
    btn(view, '今のまま使い続ける').click();
    expect(choose).toHaveBeenCalledWith('keep');
  });
  it('shows that closing apps alone does not stop the ads, and that the app cannot simply be deleted', () => {
    const { view } = setup();
    btn(view, '電池').click();
    btn(view, '使っていないアプリを閉じる').click();
    expect(textOf(view)).toContain('広告は画面に出続けている');
    btn(view, 'アプリの権限').click();
    expect(textOf(view)).toContain('通常の操作では削除できない');
  });
  it('resets only after the backup and the family message are both done', () => {
    const { view, choose } = setup();
    expect(btn(view, '端末を初期化して更新する').disabled).toBe(true);
    btn(view, 'バックアップ').click();
    btn(view, '写真と連絡先を保存する').click();
    expect(btn(view, '端末を初期化して更新する').disabled).toBe(true);
    btn(view, '家族への連絡').click();
    btn(view, '家族に連絡手段を伝える').click();
    btn(view, '端末を初期化して更新する').click();
    expect(choose).toHaveBeenCalledWith('reset');
  });
});
