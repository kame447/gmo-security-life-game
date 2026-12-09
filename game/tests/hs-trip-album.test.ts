import { describe, expect, it } from 'vitest';
import { renderTripAlbum } from '../src/ui/event-evidence-view';
import { shopDom } from './fixtures/shop-review-dom';

function setup(): void {
  const { document } = shopDom();
  const create = document.createElement;
  document.createElement = (tag: string) => {
    const node = create(tag);
    if (tag === 'canvas') Object.assign(node, { getContext: () => null });
    return node;
  };
}
// The review DOM fixture does not match attribute selectors, so walk the tree.
const descendants = (node: HTMLElement): HTMLElement[] =>
  Array.from(node.children as unknown as HTMLElement[]).flatMap(child => [child, ...descendants(child)]);
const photos = (album: HTMLElement) => descendants(album).flatMap(item => item.dataset?.tripPhoto ? [item.dataset.tripPhoto] : []);

describe('high-school trip album in PicDays', () => {
  it('shows six ordinary trip photos with one sleeping photo among them, publicly by default', () => {
    setup();
    const album = renderTripAlbum();
    expect(photos(album)).toEqual(['town', 'food', 'park', 'sky', 'inn', 'train']);
    expect(album.dataset.picdaysTripAlbum).toBe('public');
    // The header uses the same audience wording as other posts; nothing singles out the risky photo.
    expect(album.querySelector('.social-author')?.textContent).toBe('ハル · 修学旅行のアルバム（6枚） · 全員');
    expect(album.textContent).not.toMatch(/注意|危険|寝顔/);
  });

  it('reflects the requested removal and audience change in the album itself', () => {
    setup();
    const removed = renderTripAlbum('removed');
    expect(photos(removed)).toEqual(['town', 'food', 'park', 'sky', 'train']);
    expect(removed.querySelector('.social-author')?.textContent).toContain('（5枚） · 全員');
    const friends = renderTripAlbum('friends');
    expect(photos(friends)).toContain('inn');
    expect(friends.querySelector('.social-author')?.textContent).toContain('友達だけ');
  });
});
