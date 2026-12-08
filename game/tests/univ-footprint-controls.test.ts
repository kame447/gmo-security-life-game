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
  const found = Array.from(view.querySelectorAll<HTMLButtonElement>('button')).find(b => b.textContent?.includes(label));
  if (!found) throw new Error(`Missing ${label}`);
  return found;
};

describe('univ footprint controls', () => {
  it('shows the public post to strangers and lets the player leave it', () => {
    const { view, choose } = setup();
    expect(textOf(view)).toContain('修学旅行の夜');
    expect(textOf(view)).not.toContain('部活の集合写真');
    btn(view, '友達として見る').click();
    expect(textOf(view)).toContain('部活の集合写真');
    btn(view, '投稿は今のまま閉じる').click();
    expect(choose).toHaveBeenCalledWith('leave');
  });
  it('needs both the friend request and the search removal before the delete result', () => {
    const { view, choose } = setup();
    expect(btn(view, '依頼と申請を済ませて閉じる').disabled).toBe(true);
    btn(view, '修学旅行の夜').click();
    btn(view, '検索結果からの削除を申請する').click();
    expect(btn(view, '依頼と申請を済ませて閉じる').disabled).toBe(true);
    btn(view, '検索結果へ戻る').click();
    expect(textOf(view)).not.toContain('修学旅行の夜');
    btn(view, '友達として見る').click();
    expect(textOf(view)).toContain('修学旅行の夜');
    btn(view, '修学旅行の夜').click();
    btn(view, 'ハルに削除を頼む').click();
    btn(view, '検索結果へ戻る').click();
    expect(textOf(view)).not.toContain('修学旅行の夜');
    btn(view, '依頼と申請を済ませて閉じる').click();
    expect(choose).toHaveBeenCalledWith('delete');
  });
  it('lets the player widen or narrow their own post and see who can find it', () => {
    const { view } = setup();
    btn(view, '友達として見る').click();
    btn(view, '部活の集合写真').click();
    btn(view, '公開範囲を全体にする').click();
    expect(textOf(view)).toContain('知らない人の検索結果にも、この投稿が出る');
    btn(view, '検索結果へ戻る').click();
    btn(view, '知らない人として見る').click();
    expect(textOf(view)).toContain('部活の集合写真');
    btn(view, '部活の集合写真').click();
    btn(view, '公開範囲を友達だけにする').click();
    btn(view, '検索結果へ戻る').click();
    expect(textOf(view)).not.toContain('部活の集合写真');
  });
  it('says the search removal hides the post only from strangers', () => {
    const { view } = setup();
    btn(view, '修学旅行の夜').click();
    btn(view, '検索結果からの削除を申請する').click();
    expect(textOf(view)).toContain('知らない人の検索結果には出なくなった。友達の画面には残っている');
  });
});
