import { describe, expect, it, vi } from 'vitest';
import { APP_STORE_LISTINGS, ratingBreakdown, reviewStats } from '../src/data/app-store-listings';
import { renderAppStore, starFillPercent } from '../src/ui/phone-app-store';
import { STORE_APP_IDS } from '../src/phone/installed-apps';
import { shopDom } from './fixtures/shop-review-dom';

// 簡易 DOM は SVG の classList を持たないので、カードの絵だけ差し替える（画面の流れの確認には関係しない）。
vi.mock('../src/ui/memolink-art', () => ({ memoCardArt: () => document.createElement('span') }));

describe('app store listings', () => {
  it('has a listing and a mixed set of reviews for every store app', () => {
    for (const id of STORE_APP_IDS) {
      const listing = APP_STORE_LISTINGS[id];
      expect(listing.provider.length).toBeGreaterThan(0);
      expect(listing.reviews.length).toBeGreaterThanOrEqual(8);
      const stars = new Set(listing.reviews.map(review => review.stars));
      expect([...stars].some(value => value <= 2)).toBe(true);
      expect([...stars].some(value => value >= 4)).toBe(true);
      expect(new Set(listing.reviews.map(review => review.id)).size).toBe(listing.reviews.length);
      for (const review of listing.reviews) {
        expect(review.title.length).toBeGreaterThan(0);
        expect(review.body.length).toBeGreaterThan(10);
      }
    }
  });

  it('computes the shown average and count from the review data itself', () => {
    expect(reviewStats(APP_STORE_LISTINGS.picdays)).toEqual({ count: 10, average: 3.6 });
    expect(reviewStats(APP_STORE_LISTINGS['class-puzzle'])).toEqual({ count: 10, average: 3.5 });
    for (const id of STORE_APP_IDS) {
      const listing = APP_STORE_LISTINGS[id];
      const manual = listing.reviews.reduce((sum, review) => sum + review.stars, 0) / listing.reviews.length;
      expect(Math.abs(reviewStats(listing).average - manual)).toBeLessThan(0.05);
    }
  });

  it('mentions rankings and playing with friends for the memory game, and public ranges for the photo app', () => {
    const text = (id: 'picdays' | 'class-puzzle') => APP_STORE_LISTINGS[id].reviews.map(review => review.title + review.body).join('\n');
    expect(text('class-puzzle')).toMatch(/ランキング/);
    expect(text('class-puzzle')).toMatch(/友達と対戦/);
    expect(text('picdays')).toMatch(/全員/);
    expect(text('picdays')).toMatch(/友達だけ/);
  });
});

const textOf = (el: HTMLElement): string => [el.textContent ?? '', ...Array.from(el.children).map(c => textOf(c as HTMLElement))].join('\n');
function fakeModel(installed: StoreIds[], installResult = true) {
  const calls = { install: [] as string[], launch: [] as string[] };
  const apps = [{ id: 'picdays', label: 'PicDays' }, { id: 'class-puzzle', label: 'メモリンク' }];
  const model = {
    storeCatalog: apps, installedAppState: { installed },
    installApp: (id: string) => { calls.install.push(id); return installResult; },
    launch: (id: string) => { calls.launch.push(id); },
  };
  return { model, calls };
}
type StoreIds = 'picdays' | 'class-puzzle';
function open(installed: StoreIds[] = [], installResult = true) {
  const { document } = shopDom();
  (globalThis as { document?: unknown }).document = document;
  const { model, calls } = fakeModel(installed, installResult);
  const view = renderAppStore(model as never);
  // 簡易 DOM は属性セレクターを持たないので、data-* を直接たどる。
  const find = (key: string, value?: string): HTMLButtonElement | null => {
    const visit = (node: HTMLElement): HTMLButtonElement | null => {
      if (key in node.dataset && (value === undefined || node.dataset[key] === value)) return node as HTMLButtonElement;
      for (const child of Array.from(node.children)) { const hit = visit(child as HTMLElement); if (hit) return hit; }
      return null;
    };
    return visit(view);
  };
  return { view, calls, find };
}

describe('app store flow', () => {
  it('shows the list without installing, and installs only from the detail screen', () => {
    const { view, calls, find } = open();
    expect(find('storeGet')).toBeNull();
    find('storeApp', 'class-puzzle')!.click();
    expect(calls.install).toEqual([]);
    expect(textOf(view)).toContain('評価とレビュー');
    expect(textOf(view)).toContain('3.5');
    expect(textOf(view)).toContain('メモリンク製作所');
    expect(textOf(view)).toContain('カードをめくって友達と対戦');
    find('storeGet', 'class-puzzle')!.click();
    expect(calls.install).toEqual(['class-puzzle']);
  });

  it('shows the first reviews and the rest only after 「すべて見る」, without installing', () => {
    const { view, calls, find } = open();
    find('storeApp', 'picdays')!.click();
    expect(textOf(view)).toContain('友達の写真を見るのが楽しい');
    expect(textOf(view)).not.toContain('見るだけでも使える');
    find('storeMore')!.click();
    expect(textOf(view)).toContain('見るだけでも使える');
    expect(find('storeMore')).toBeNull();
    expect(calls.install).toEqual([]);
  });

  it('draws the average as a fill of the original value, not rounded to whole stars', () => {
    expect(starFillPercent(3.5)).toBe(70);
    expect(starFillPercent(3.6)).toBe(72);
    const { find } = open();
    find('storeApp', 'class-puzzle')!.click();
    expect(find('starFill')!.dataset.starFill).toBe(String(starFillPercent(reviewStats(APP_STORE_LISTINGS['class-puzzle']).average)));
    find('storeBack')!.click();
    find('storeApp', 'picdays')!.click();
    expect(find('starFill')!.dataset.starFill).toBe('72');
  });

  it('goes back from the detail to the list without installing', () => {
    const { view, calls, find } = open();
    find('storeApp', 'picdays')!.click();
    find('storeBack')!.click();
    expect(find('storeApp', 'picdays')).not.toBeNull();
    expect(find('storeGet')).toBeNull();
    expect(calls.install).toEqual([]);
    expect(textOf(view)).toContain('アプリストア');
  });

  it('offers to open an installed app instead of getting it again', () => {
    const { calls, find } = open(['picdays']);
    find('storeApp', 'picdays')!.click();
    expect(find('storeGet')).toBeNull();
    find('storeOpen', 'picdays')!.click();
    expect(calls.launch).toEqual(['picdays']);
    expect(calls.install).toEqual([]);
  });

  it('keeps the detail open and says so when the app cannot be installed (no signal)', () => {
    const { view, calls, find } = open([], false);
    find('storeApp', 'picdays')!.click();
    find('storeGet', 'picdays')!.click();
    expect(calls.install).toEqual(['picdays']);
    expect(find('storeGet', 'picdays')).not.toBeNull();
    expect(textOf(view)).toContain('いまは入手できません');
  });
});

describe('store listing data', () => {
  it('has subtitle, category, age and a star breakdown that adds up to the review count', () => {
    for (const listing of Object.values(APP_STORE_LISTINGS)) {
      expect(listing.subtitle.length).toBeGreaterThan(0);
      expect(listing.category.length).toBeGreaterThan(0);
      expect(listing.age).toMatch(/^\d+\+$/);
      expect(ratingBreakdown(listing).reduce((sum, row) => sum + row.count, 0)).toBe(listing.reviews.length);
    }
  });
});
