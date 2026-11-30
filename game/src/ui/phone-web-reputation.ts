import { bicycleComparison, bicycleReputation, BICYCLE_COMPARISON_ADDRESS, type ComparisonSort, type Rating, type ReputationSummary } from '../data/bicycle-reputation';
import type { WebPage } from '../phone/web/types';
import { bicycleProductArt } from './phone-web-bicycle-art';
import { webButton as button, webElement as el, webLink as link } from './phone-web-elements';

const yen = (price: number) => '¥' + price.toLocaleString('ja-JP');
const ratings = [5, 4, 3, 2, 1] as const;
function stars(value: number): HTMLElement {
  const root = el('span', 'bike-rating-stars');
  root.setAttribute('aria-label', '5段階評価 ' + value.toFixed(1));
  const back = el('span', 'bike-rating-stars-back', '★★★★★');
  const fill = el('span', 'bike-rating-stars-fill', '★★★★★');
  fill.style.width = Math.max(0, Math.min(100, value / 5 * 100)) + '%';
  back.setAttribute('aria-hidden', 'true'); fill.setAttribute('aria-hidden', 'true');
  root.append(back, fill);
  return root;
}
function score(summary: ReputationSummary): HTMLElement {
  const root = el('div', 'bike-rating-score');
  root.append(stars(summary.average), el('strong', 'bike-rating-number', summary.average.toFixed(1)), el('span', 'bike-rating-count', '(' + summary.count + '件)'));
  return root;
}
function header(name: string, subtitle: string): HTMLElement {
  const root = el('header', 'bike-reputation-header');
  root.append(el('div', 'bike-reputation-brand', name), el('p', '', subtitle));
  return root;
}
function comparison(open: (href: string) => void): HTMLElement {
  const root = el('article', 'phone-web-page bike-reputation bike-comparison');
  root.dataset.bikeReputation = 'comparison';
  root.append(header('買い物ノート', '価格・口コミを見比べる'), el('p', 'bike-comparison-category', '自転車・通学用シティサイクル'),
    el('h1', 'phone-web-title', '価格・口コミ比較'), el('p', 'bike-reputation-disclaimer', '掲載価格と利用者の評価を比較できます。商品の仕様や配送条件は店舗によって異なります。'));
  const controls = el('div', 'bike-comparison-sort');
  controls.setAttribute('role', 'group'); controls.setAttribute('aria-label', '並び替え');
  const list = el('div', 'bike-comparison-list');
  const count = el('p', 'bike-comparison-count', '5サイトの商品');
  let sort: ComparisonSort = 'price';
  function render() {
    controls.querySelectorAll('button').forEach(item => item.setAttribute('aria-pressed', String(item.dataset.sort === sort)));
    list.replaceChildren();
    for (const row of bicycleComparison(sort)) {
      const card = el('section', 'bike-comparison-row');
      card.dataset.comparisonSeller = row.offer.choiceId;
      const image = el('div', 'bike-comparison-image'); image.append(bicycleProductArt(row.color, 'side'));
      const details = el('div', 'bike-comparison-details');
      details.append(el('h2', 'bike-comparison-product', row.product), el('p', 'bike-comparison-seller', row.offer.seller),
        el('p', 'bike-comparison-domain', new URL(row.offer.address).hostname),
        el('strong', 'bike-comparison-price', yen(row.offer.priceYen)),
        row.reviewRegistered ? score(row.summary) : el('span', 'bike-rating-count', 'このURLの口コミ：未掲載'),
        el('p', 'bike-comparison-conditions', row.payment),
        el('p', 'bike-comparison-conditions', row.delivery));
      const actions = el('div', 'bike-comparison-actions');
      actions.append(link(row.reviewRegistered ? '口コミを見る' : '店名の口コミを調べる', row.reviews, open), link('販売店へ', row.offer.address, open));
      details.append(actions);
      card.append(image, details); list.append(card);
    }
  }
  for (const [id,label] of [['price','価格が安い順'],['rating','評価が高い順'],['count','口コミが多い順']] as const) {
    const item = button(label, () => { sort = id; render(); }, 'bike-reputation-chip');
    item.dataset.sort = id; controls.append(item);
  }
  root.append(count, controls, list);
  render(); return root;
}
type Filter = 'all' | 'high' | 'low' | Rating;
export function renderBicycleReputation(page: WebPage, open: (href: string) => void): HTMLElement | null {
  if (page.address === BICYCLE_COMPARISON_ADDRESS) return comparison(open);
  const data = bicycleReputation(page.address);
  if (!data) return null;
  const root = el('article', 'phone-web-page bike-reputation bike-reputation-' + data.source);
  root.dataset.bikeReputation = data.source;
  root.append(header(data.source === 'reviews' ? '買い物ノート' : '街乗りレポート', data.source === 'reviews' ? 'みんなの購入体験' : '暮らしの買い物メモ'),
    link('‹ 価格・口コミ比較 一覧へ', BICYCLE_COMPARISON_ADDRESS, open, 'bike-comparison-back'),
    el('h1', 'phone-web-title', page.title),
    el('p', 'bike-reputation-listing', '登録販売先：' + new URL(data.listing).hostname),
    el('p', 'bike-reputation-disclaimer', data.source === 'reviews' ? '利用者の投稿です。内容は個人の感想であり、事実を保証するものではありません。' : '掲載情報をもとにした比較メモ。購入前には最新の案内をご確認ください。'));
  if (data.source === 'reviews') {
    const overview = el('section', 'bike-rating-overview');
    const average = el('div', 'bike-rating-overall');
    average.append(el('span', '', '総合評価'), score(data.summary));
    const distribution = el('div', 'bike-rating-distribution');
    const toolbar = el('div', 'bike-review-filters'); toolbar.setAttribute('role', 'group'); toolbar.setAttribute('aria-label', '口コミの絞り込み');
    const status = el('p', 'bike-review-status'); status.setAttribute('aria-live', 'polite');
    const list = el('div', 'bike-review-list');
    let filter: Filter = 'all', limit = 5;
    function choose(next: Filter) { filter = next; limit = 5; render(); }
    function render() {
      toolbar.querySelectorAll('button').forEach(item => item.setAttribute('aria-pressed', String(item.dataset.filter === String(filter))));
      distribution.querySelectorAll('button').forEach(item => item.setAttribute('aria-pressed', String(item.dataset.rating === String(filter))));
      const entries = data!.entries.filter(entry => filter === 'all' || (filter === 'high' ? entry.rating >= 4 : filter === 'low' ? entry.rating <= 2 : entry.rating === filter));
      status.textContent = entries.length ? '新着順 · ' + entries.length + '件中 ' + Math.min(limit, entries.length) + '件を表示' : '該当する口コミはありません。';
      list.replaceChildren();
      for (const entry of entries.slice(0, limit)) {
        const item = el('section', 'bike-reputation-entry'); item.dataset.rating = String(entry.rating);
        const meta = el('div', 'bike-review-meta'); meta.append(el('strong', '', entry.author), el('small', '', entry.date.replaceAll('-', '/')));
        item.append(meta, stars(entry.rating), el('p', '', entry.text)); list.append(item);
      }
      if (limit < entries.length) {
        list.append(button('もっと見る（残り' + (entries.length - limit) + '件）', () => { limit += 5; render(); }, 'bike-review-more'));
      }
    }
    for (const rating of ratings) {
      const count = data.summary.ratings[rating];
      const item = button('', () => choose(filter === rating ? 'all' : rating), 'bike-rating-row');
      item.dataset.rating = String(rating); item.setAttribute('aria-label', '星' + rating + 'の口コミ ' + count + '件');
      const track = el('span', 'bike-rating-track'), fill = el('span', 'bike-rating-bar');
      fill.style.width = (data.summary.count ? 100 * count / data.summary.count : 0) + '%'; track.append(fill);
      item.append(el('span', '', '★' + rating), track, el('span', 'bike-rating-row-count', String(count))); distribution.append(item);
    }
    for (const [id,label] of [['all','すべて'],['high','高評価'],['low','低評価']] as const) {
      const item = button(label, () => choose(id), 'bike-reputation-chip');
      item.dataset.filter = id; toolbar.append(item);
    }
    overview.append(average, distribution);
    root.append(overview, el('h2', '', '利用者の投稿'), toolbar, status, list);
    render();
  } else {
    root.append(el('h2', '', '購入前に確認したいこと'), el('p', 'bike-reputation-note', data.note));
  }
  const links = el('nav', 'bike-reputation-links');
  for (const item of page.links) links.append(link(item.label, item.href, open));
  root.append(links);
  return root;
}
