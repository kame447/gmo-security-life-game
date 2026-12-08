/**
 * アプリストア。App Store の商品ページを参考にした作り：一覧のアプリをタップすると詳細が開き、
 * アイコン・提供元・サブタイトル・「入手」・評価とカテゴリ・画面のプレビュー・概要・星の内訳・口コミが読める。
 * 詳細を見ただけでは入らず、詳細の「入手」を押したときだけ導入する。
 */
import type { PhoneModel } from '../phone/model';
import { SOCIAL_TOPICS, type StoreAppId, type TopicId, type Audience } from '../phone/installed-apps';
import { APP_STORE_LISTINGS, ratingBreakdown, reviewStats, type AppListing } from '../data/app-store-listings';
import { renderPicdaysPhoto } from './picdays-art';
import { memoCardArt } from './memolink-art';
import './phone-app-store.css';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label: string, cls: string, run: () => void): HTMLButtonElement {
  const node = el('button', cls, label);
  node.type = 'button';
  node.addEventListener('click', run);
  return node;
}

const icon = (id: string, large = false) => el('span', `store-art ${id}${large ? ' store-art-large' : ''}`, id === 'picdays' ? '◎' : '▦');

/** 星の塗りの割合（%）。平均を四捨五入せず、3.5なら半分、3.6なら6割の塗りで見せる。 */
export function starFillPercent(average: number): number {
  return Math.round(Math.max(0, Math.min(5, average)) / 5 * 100);
}

function stars(average: number): HTMLElement {
  const node = el('span', 'store-stars');
  node.dataset.starFill = String(starFillPercent(average));
  const fill = el('span', 'store-stars-fill', '★★★★★');
  fill.style.width = `${starFillPercent(average)}%`;
  node.append(el('span', 'store-stars-base', '★★★★★'), fill);
  node.setAttribute('aria-hidden', 'true');
  return node;
}

function rating(listing: AppListing): HTMLElement {
  const { count, average } = reviewStats(listing);
  const node = el('span', 'store-rating');
  node.append(stars(average), el('span', 'store-rating-label', `${average.toFixed(1)}（${count}件）`));
  return node;
}

function screen(...children: HTMLElement[]): HTMLElement {
  const card = el('figure', 'store-shot');
  card.append(...children);
  return card;
}

/** 実際のアプリの画面に近い見た目のプレビュー（横にスクロールできる）。 */
function previews(id: StoreAppId): HTMLElement {
  const strip = el('div', id === 'picdays' ? 'store-preview light' : 'store-preview dark');
  strip.dataset.storePreview = '';
  strip.tabIndex = 0;
  strip.setAttribute('role', 'group');
  strip.setAttribute('aria-label', '画面のプレビュー');
  if (id === 'picdays') {
    const photoShot = (topicId: TopicId, seed: number, title: string) => {
      const topic = SOCIAL_TOPICS.find(item => item.id === topicId)!;
      const head = el('div', 'store-shot-head', title);
      return screen(head, renderPicdaysPhoto(topicId, seed, topic.caption, topic.title), el('p', 'store-shot-caption', topic.caption));
    };
    const audienceShot = (() => {
      const options: readonly [Audience, string][] = [['public', '全員'], ['friends', '友達だけ'], ['private', '自分だけ']];
      const row = el('div', 'store-shot-options');
      options.forEach(([key, label]) => row.append(el('span', key === 'friends' ? 'store-shot-option on' : 'store-shot-option', label)));
      return screen(el('div', 'store-shot-head', '新しい投稿'), el('p', 'store-shot-caption', '見られる人を選ぶ'), row,
        el('p', 'store-shot-note', '知らない人も閲覧でき、写真を保存・共有できるのは「全員」です。'));
    })();
    strip.append(photoShot('pet', 3, 'フィード'), audienceShot, photoShot('sea', 4, 'ストーリー'));
  } else {
    const board = (() => {
      const grid = el('div', 'store-shot-grid');
      [0, undefined, 3, undefined, 3, undefined, undefined, 0, undefined, 5, undefined, 5].forEach(value => {
        const tile = el('span', value === undefined ? 'store-shot-tile hidden' : 'store-shot-tile');
        tile.append(memoCardArt(value));
        grid.append(tile);
      });
      return screen(el('div', 'store-shot-head dark', 'フレンド対戦'), grid, el('p', 'store-shot-caption dark', '同じ絵柄のカードを見つけよう'));
    })();
    const score = screen(el('div', 'store-shot-head dark', '対戦'),
      el('strong', 'store-shot-score', '12 pt  VS  8 pt'), el('p', 'store-shot-caption dark', 'リンクチャージで逆転も'));
    const ranking = (() => {
      const list = el('ol', 'store-shot-rank');
      ['ミナト  38 pt', 'ユウ  34 pt', 'あなた  30 pt'].forEach(text => list.append(el('li', '', text)));
      return screen(el('div', 'store-shot-head dark', 'ランキング'), list, el('p', 'store-shot-caption dark', '公開するかは設定で選べる'));
    })();
    strip.append(board, score, ranking);
  }
  return strip;
}

function breakdown(listing: AppListing): HTMLElement {
  const { count, average } = reviewStats(listing);
  const box = el('div', 'store-breakdown');
  const big = el('div', 'store-average');
  big.append(el('strong', '', average.toFixed(1)), el('span', '', `${count}件の評価`));
  const bars = el('div', 'store-bars');
  for (const row of ratingBreakdown(listing)) {
    const line = el('div', 'store-bar-row');
    const track = el('span', 'store-bar');
    const fill = el('span', 'store-bar-fill');
    fill.style.width = `${count ? Math.round(row.count / count * 100) : 0}%`;
    track.append(fill);
    line.append(el('span', 'store-bar-label', '★'.repeat(row.stars)), track, el('span', 'store-bar-count', String(row.count)));
    line.setAttribute('aria-label', `星${row.stars}：${row.count}件`);
    bars.append(line);
  }
  box.append(big, bars);
  return box;
}

const FIRST_REVIEWS = 3;

export function renderAppStore(model: PhoneModel): HTMLElement {
  const view = el('section', 'social-app store-view');
  view.dataset.storeView = '';
  let selected: StoreAppId | undefined;
  let notice = '';
  let showAll = false;

  const isInstalled = (id: StoreAppId) => model.installedAppState.installed.includes(id);

  function list(): void {
    const items = model.storeCatalog.filter(app => app.id in APP_STORE_LISTINGS);
    const rows = items.map(app => {
      const id = app.id as StoreAppId;
      const listing = APP_STORE_LISTINGS[id];
      const row = el('button', 'store-card store-row');
      row.type = 'button';
      row.dataset.storeApp = id;
      row.setAttribute('aria-label', `${app.label}の詳細を見る`);
      const details = el('div', 'store-details');
      details.append(el('h2', '', app.label), el('p', 'social-muted', listing.subtitle), rating(listing));
      row.append(icon(id), details, el('span', 'store-state', isInstalled(id) ? '入手済み' : '詳細'));
      row.addEventListener('click', () => { selected = id; notice = ''; showAll = false; draw(); });
      return row;
    });
    view.replaceChildren(el('h1', '', 'アプリストア'), el('p', 'social-muted', 'おすすめのアプリ'), ...rows);
  }

  function detail(id: StoreAppId): void {
    const app = model.storeCatalog.find(item => item.id === id);
    if (!app) { selected = undefined; draw(); return; }
    const listing = APP_STORE_LISTINGS[id];
    const { count, average } = reviewStats(listing);
    const back = button('‹ アプリ一覧', 'store-back', () => { selected = undefined; notice = ''; draw(); });
    back.dataset.storeBack = '';

    const installed = isInstalled(id);
    const main = button(installed ? '開く' : '入手', 'store-get store-get-main', () => {
      if (installed) { model.launch(id); return; }
      if (model.installApp(id)) return;
      notice = 'いまは入手できません。通信できる場所で、もう一度ためしてね。';
      draw();
    });
    if (installed) main.dataset.storeOpen = id; else main.dataset.storeGet = id;
    const titles = el('div', 'store-details');
    titles.append(el('h1', '', app.label), el('p', 'store-subtitle', listing.subtitle), el('p', 'social-muted', listing.provider));
    const head = el('header', 'store-detail-head');
    head.append(icon(id, true), titles);
    const buyRow = el('div', 'store-buy-row');
    buyRow.append(main);
    const status = el('p', 'store-notice', notice);
    status.setAttribute('role', 'status');

    const info = el('div', 'store-info');
    const cell = (top: string, big: string, bottom: string | HTMLElement) => {
      const box = el('div', 'store-info-cell');
      box.append(el('small', '', top), el('strong', '', big), typeof bottom === 'string' ? el('small', '', bottom) : bottom);
      return box;
    };
    info.append(cell(`${count}件の評価`, average.toFixed(1), stars(average)), cell('年齢', listing.age, '才以上'), cell('カテゴリ', listing.category === 'ゲーム' ? '🎮' : '◎', listing.category));

    const reviewsBox = el('div', 'store-reviews');
    reviewsBox.tabIndex = 0;
    reviewsBox.setAttribute('role', 'region');
    reviewsBox.setAttribute('aria-label', `口コミの一覧（${count}件）`);
    reviewsBox.dataset.storeReviews = '';
    const shown = showAll ? listing.reviews : listing.reviews.slice(0, FIRST_REVIEWS);
    for (const review of shown) {
      const card = el('article', 'store-review');
      const top = el('div', 'store-review-top');
      top.append(stars(review.stars), el('strong', '', review.title));
      card.append(top, el('span', 'sr-only', `星${review.stars}`), el('p', '', review.body), el('small', 'social-muted', `${review.author}・${review.when}`));
      reviewsBox.append(card);
    }
    const nodes: HTMLElement[] = [back, head, buyRow, status, info,
      el('h2', 'store-section', 'プレビュー'), previews(id),
      el('h2', 'store-section', '概要'), el('p', 'store-description', listing.description),
      el('h2', 'store-section', '評価とレビュー'), breakdown(listing), reviewsBox];
    if (!showAll && listing.reviews.length > FIRST_REVIEWS) {
      const more = button(`すべて見る（${listing.reviews.length}件）`, 'store-more', () => { showAll = true; draw(); });
      more.dataset.storeMore = '';
      nodes.push(more);
    }
    view.replaceChildren(...nodes);
    back.focus({ preventScroll: true });
  }

  function draw(): void {
    if (selected) detail(selected); else list();
  }
  draw();
  return view;
}
