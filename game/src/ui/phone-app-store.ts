/**
 * アプリストア。一覧のアプリをタップすると詳細（概要・評価・プレビュー・口コミ）が開き、
 * 詳細の「入手」を押したときだけ導入する。一覧をタップしただけでは何も入らない。
 */
import type { PhoneModel } from '../phone/model';
import { SOCIAL_TOPICS, type StoreAppId, type TopicId } from '../phone/installed-apps';
import { APP_STORE_LISTINGS, reviewStats, type AppListing } from '../data/app-store-listings';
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

function stars(average: number): HTMLElement {
  const full = Math.round(average);
  const node = el('span', 'store-stars', '★'.repeat(full) + '☆'.repeat(5 - full));
  node.setAttribute('aria-hidden', 'true');
  return node;
}

function rating(listing: AppListing): HTMLElement {
  const { count, average } = reviewStats(listing);
  const node = el('span', 'store-rating');
  const label = el('span', 'store-rating-label', `評価 ${average.toFixed(1)}（${count}件）`);
  node.append(stars(average), label);
  return node;
}

function preview(id: StoreAppId): HTMLElement {
  const strip = el('div', 'store-preview');
  strip.setAttribute('role', 'group');
  strip.setAttribute('aria-label', '画面のプレビュー');
  if (id === 'picdays') {
    const shots: readonly TopicId[] = ['pet', 'sea', 'flowers'];
    shots.forEach((topicId, index) => {
      const topic = SOCIAL_TOPICS.find(item => item.id === topicId)!;
      const card = el('figure', 'store-preview-card');
      card.append(renderPicdaysPhoto(topicId, 3 + index, topic.caption, topic.title), el('figcaption', '', topic.caption));
      strip.append(card);
    });
  } else {
    const board = el('figure', 'store-preview-card store-preview-board');
    const grid = el('div', 'store-preview-grid');
    [0, undefined, 3, undefined, 3, undefined, undefined, 0].forEach(value => {
      const tile = el('span', value === undefined ? 'store-preview-tile hidden' : 'store-preview-tile');
      tile.append(memoCardArt(value));
      grid.append(tile);
    });
    board.append(grid, el('figcaption', '', '同じ絵柄のカードを見つけよう'));
    const score = el('figure', 'store-preview-card store-preview-score');
    score.append(el('strong', '', '12 pt  VS  8 pt'), el('span', '', '友達と対戦しよう'), el('figcaption', '', '対戦の結果は記録に残る'));
    strip.append(board, score);
  }
  return strip;
}

export function renderAppStore(model: PhoneModel): HTMLElement {
  const view = el('section', 'social-app store-view');
  view.dataset.storeView = '';
  let selected: StoreAppId | undefined;
  let notice = '';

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
      details.append(el('h2', '', app.label), el('p', 'social-muted', listing.summary), rating(listing));
      row.append(icon(id), details, el('span', 'store-state', isInstalled(id) ? '入手済み' : '詳細'));
      row.addEventListener('click', () => { selected = id; notice = ''; draw(); });
      return row;
    });
    view.replaceChildren(el('h1', '', 'アプリストア'), el('p', 'social-muted', 'おすすめのアプリ'), ...rows);
  }

  function detail(id: StoreAppId): void {
    const app = model.storeCatalog.find(item => item.id === id);
    if (!app) { selected = undefined; draw(); return; }
    const listing = APP_STORE_LISTINGS[id];
    const back = button('‹ アプリ一覧', 'social-button store-back', () => { selected = undefined; notice = ''; draw(); });
    back.dataset.storeBack = '';
    const head = el('header', 'store-detail-head');
    const titles = el('div', 'store-details');
    titles.append(el('h1', '', app.label), el('p', 'social-muted', listing.provider), rating(listing));
    const installed = isInstalled(id);
    const main = button(installed ? '開く' : '入手', 'store-get store-get-main', () => {
      if (installed) { model.launch(id); return; }
      if (model.installApp(id)) return;
      notice = 'いまは入手できません。通信できる場所で、もう一度ためしてね。';
      draw();
    });
    if (installed) main.dataset.storeOpen = id; else main.dataset.storeGet = id;
    head.append(icon(id, true), titles);
    const status = el('p', 'store-notice', notice);
    status.setAttribute('role', 'status');

    const { count, average } = reviewStats(listing);
    const reviews = el('div', 'store-reviews');
    reviews.tabIndex = 0;
    reviews.setAttribute('role', 'region');
    reviews.setAttribute('aria-label', `口コミの一覧（${count}件）`);
    reviews.dataset.storeReviews = '';
    for (const review of listing.reviews) {
      const card = el('article', 'store-review');
      const top = el('div', 'store-review-top');
      top.append(stars(review.stars), el('strong', '', review.title));
      card.append(top, el('span', 'sr-only', `星${review.stars}`), el('p', '', review.body), el('small', 'social-muted', `${review.author}・${review.when}`));
      reviews.append(card);
    }
    view.replaceChildren(back, head, main, status,
      el('h2', 'store-section', '概要'), el('p', '', listing.description),
      el('h2', 'store-section', 'プレビュー'), preview(id),
      el('h2', 'store-section', `評価と口コミ　★${average.toFixed(1)}（${count}件）`), reviews);
    back.focus({ preventScroll: true });
  }

  function draw(): void {
    if (selected) detail(selected); else list();
  }
  draw();
  return view;
}
