import { matchRanges, normalizeSearchText } from '../phone/web/model';
import type { WebPage, WebView } from '../phone/web/types';
import type { WebOrderQuote, WebOrderResult } from '../phone/web/commerce';
import { renderWebOrder } from './phone-web-order';
import { renderBicycleStorefront } from './phone-web-storefront';
import { BICYCLE_SEARCH_QUERIES, BICYCLE_WEB_OFFERS } from '../data/bicycle-web';
import { BICYCLE_COMPARISON_QUERY } from '../data/bicycle-reputation';
import { renderBicycleReputation } from './phone-web-reputation';
import { renderTownWebsite } from './phone-web-town';
import { renderSchoolWebsite } from './phone-web-school';
import { renderJobsWebsite } from './phone-web-jobs';
import { PICDAYS_RECOVERY_PAGE } from '../data/picdays-recovery';
import { PICDAYS_ACTIVITY_ACTIONS, PICDAYS_ACTIVITY_PAGE, type PicDaysActivityAction } from '../data/picdays-shared-pc';

export interface PicDaysRecovery {
  status: 'available' | 'submitted';
  submit: () => boolean;
}

export interface PicDaysActivity {
  status: Readonly<Record<PicDaysActivityAction, boolean>>;
  submit: (action: PicDaysActivityAction) => boolean;
}

export interface WebHandlers {
  searchExample?: string;
  search: (query: string) => void;
  /** Searches and opens the top result straight away. */
  lucky: (query: string) => void;
  open: (href: string) => void;
  picDaysRecovery?: PicDaysRecovery;
  picDaysActivity?: PicDaysActivity;
}

/** In-game search engine name, a nod to "ググる". */
export const SEARCH_ENGINE_NAME = 'Guguru';

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const PICDAYS_ACTIVITY_ROWS = {
  'remove-post': { heading: '公開中の投稿', detail: '知り合いをからかう、身に覚えのない投稿（昨日）', button: 'この投稿を削除する', done: '投稿を削除しました。' },
  'sign-out': { heading: 'ログイン中の端末', detail: '共用 PC（昨日ログイン）', button: 'この端末からログアウトする', done: '共用 PC からログアウトしました。' },
} satisfies Record<PicDaysActivityAction, { heading: string; detail: string; button: string; done: string }>;

function renderPicDaysActivity(activity: PicDaysActivity): HTMLElement {
  const root = make('div', '');
  for (const action of PICDAYS_ACTIVITY_ACTIONS) {
    const row = PICDAYS_ACTIVITY_ROWS[action];
    const group = make('section', '');
    group.append(make('h2', '', row.heading));
    if (activity.status[action]) {
      const status = make('p', '', row.done);
      status.setAttribute('role', 'status');
      group.append(status);
    } else {
      const button = make('button', 'phone-web-link', row.button);
      button.type = 'button';
      button.dataset.picdaysActivity = action;
      button.addEventListener('click', () => activity.submit(action));
      group.append(make('p', '', row.detail), button);
    }
    root.append(group);
  }
  return root;
}

const SVG = 'http://www.w3.org/2000/svg';
function icon(className: string, path: string): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('phone-web-icon', className);
  const line = document.createElementNS(SVG, 'path'); line.setAttribute('d', path); svg.append(line);
  return svg;
}
const SEARCH_ICON = 'M10.5 4a6.5 6.5 0 1 0 4.03 11.6l4.43 4.44 1.06-1.06-4.44-4.43A6.5 6.5 0 0 0 10.5 4zm0 1.5a5 5 0 1 1 0 10 5 5 0 0 1 0-10z';
const CLEAR_ICON = 'M6.4 5.3 5.3 6.4 10.9 12l-5.6 5.6 1.1 1.1 5.6-5.6 5.6 5.6 1.1-1.1-5.6-5.6 5.6-5.6-1.1-1.1-5.6 5.6z';

/** Each letter gets its own color class, like the real thing's multicolor logo. */
function logo(className: string): HTMLElement {
  const node = make('h1', `phone-web-logo ${className}`); node.setAttribute('aria-label', SEARCH_ENGINE_NAME);
  [...SEARCH_ENGINE_NAME].forEach((letter, index) => {
    const span = make('span', `phone-web-logo-${index % 6}`, letter); span.setAttribute('aria-hidden', 'true'); node.append(span);
  });
  return node;
}

/**
 * The query is kept as typed; only the model trims and limits it.
 * Home has the two buttons under the box; results put a search button inside the box instead.
 */
function searchForm(query: string, handlers: WebHandlers, home: boolean): HTMLFormElement {
  const form = make('form', 'phone-web-form'); form.setAttribute('role', 'search');
  const box = make('div', 'phone-web-box');
  const input = make('input', 'phone-web-input'); input.type = 'search'; input.autocomplete = 'off';
  input.setAttribute('aria-label', `${SEARCH_ENGINE_NAME}で検索`); input.placeholder = handlers.searchExample ? `例：${handlers.searchExample}` : home ? '検索ワードを入力' : ''; input.value = query;
  input.enterKeyHint = 'search';
  const clear = make('button', 'phone-web-clear'); clear.type = 'button'; clear.setAttribute('aria-label', '入力を消す');
  clear.append(icon('phone-web-clear-icon', CLEAR_ICON));
  const submit = make('button', 'phone-web-submit', home ? `${SEARCH_ENGINE_NAME} 検索` : undefined); submit.type = 'submit';
  const buttons: HTMLButtonElement[] = [submit];
  if (home) {
    box.append(icon('phone-web-box-icon', SEARCH_ICON), input, clear);
    const lucky = make('button', 'phone-web-lucky', '運だめし'); lucky.type = 'button';
    lucky.addEventListener('click', () => { if (!lucky.disabled) handlers.lucky(input.value); });
    buttons.push(lucky);
    const row = make('div', 'phone-web-buttons'); row.append(submit, lucky);
    form.append(box, row);
  } else {
    submit.setAttribute('aria-label', '検索'); submit.append(icon('phone-web-submit-icon', SEARCH_ICON));
    box.append(input, clear, submit); form.append(box);
  }
  const update = () => {
    const empty = !input.value.trim();
    for (const button of buttons) button.disabled = empty;
    // Disabled, not hidden, so keyboard focus skips it while the box is empty.
    clear.disabled = !input.value;
  };
  input.addEventListener('input', update);
  clear.addEventListener('click', () => { input.value = ''; update(); input.focus(); });
  form.addEventListener('submit', event => { event.preventDefault(); if (!submit.disabled) handlers.search(input.value); });
  update();
  return form;
}

/** "https://host › a › b", the way search results show where a page lives. */
function breadcrumb(address: string): string {
  const url = new URL(address);
  return [`${url.protocol}//${url.host}`, ...url.pathname.split('/').filter(Boolean)].join(' › ');
}

/** A colored circle with the site's first letter stands in for a favicon. */
function favicon(page: WebPage): HTMLElement {
  const host = new URL(page.address).hostname;
  let hash = 0; for (const ch of host) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const node = make('span', `phone-web-favicon phone-web-favicon-${hash % 5}`, [...(page.site || host)][0] ?? '');
  node.setAttribute('aria-hidden', 'true');
  return node;
}

/** Query words in the snippet are bold, as text nodes only. */
function snippet(text: string, query: string): HTMLElement {
  const node = make('span', 'phone-web-result-summary');
  let at = 0;
  for (const [start, end] of matchRanges(text, query)) {
    if (start > at) node.append(text.slice(at, start));
    node.append(make('b', '', text.slice(start, end)));
    at = end;
  }
  if (at < text.length) node.append(text.slice(at));
  return node;
}

function resultRow(page: WebPage, query: string, handlers: WebHandlers): HTMLButtonElement {
  const button = make('button', 'phone-web-result'); button.type = 'button'; button.dataset.webResult = page.address;
  const source = make('span', 'phone-web-result-source'), names = make('span', 'phone-web-result-names');
  names.append(make('span', 'phone-web-result-site', page.site || new URL(page.address).hostname),
    make('span', 'phone-web-result-address', breadcrumb(page.address)));
  source.append(favicon(page), names);
  button.append(source, make('span', 'phone-web-result-title', page.title), snippet(page.summary, query));
  button.addEventListener('click', () => handlers.open(page.address));
  return button;
}

function noResults(handlers: WebHandlers): HTMLElement {
  const box = make('div', 'phone-web-empty');
  const tips = make('ul', 'phone-web-tips');
  for (const tip of ['キーワードに誤字・脱字がないか確かめてください。', '別のキーワードを試してください。', 'もっと短いキーワードを試してください。']) {
    tips.append(make('li', '', tip));
  }
  box.append(make('p', 'phone-web-tips-title', '検索のヒント:'), tips);
  if (handlers.searchExample) {
    const example = handlers.searchExample;
    const retry = make('button', 'phone-web-related-search', `検索例：${example}`);
    retry.type = 'button';
    retry.addEventListener('click', () => handlers.search(example));
    box.append(retry);
  }
  return box;
}

function addressBar(address: string): HTMLElement {
  const url = new URL(address);
  const bar = make('div', 'phone-web-address-bar');
  const toggle = make('button', 'phone-web-address'); toggle.type = 'button';
  toggle.setAttribute('aria-label', 'URLの全文を確認：' + address);
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', 'phone-web-full-address');
  // Hide the scheme in the compact view and give the host priority over the path.
  const authority = /^https?:\/\/[^/?#]+/.exec(address)?.[0] ?? url.origin;
  const scheme = make('span', 'phone-web-address-scheme', authority.slice(0, authority.length - url.host.length));
  const host = make('span', 'phone-web-address-host', url.host);
  const path = make('span', 'phone-web-address-path', address.slice(authority.length));
  toggle.append(scheme, host, path);
  const details = make('div', 'phone-web-address-details');
  details.id = 'phone-web-full-address'; details.hidden = true;
  const full = make('p', 'phone-web-address-full', address);
  const copy = make('button', 'phone-web-address-copy', 'URLをコピー'); copy.type = 'button';
  const status = make('p', 'phone-web-address-status'); status.setAttribute('role', 'status');
  details.append(full, copy, status);
  toggle.addEventListener('click', () => {
    details.hidden = !details.hidden;
    toggle.setAttribute('aria-expanded', String(!details.hidden));
    status.textContent = '';
  });
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(address);
      status.textContent = 'コピーしました';
    } catch {
      const range = document.createRange(); range.selectNodeContents(full);
      const selection = window.getSelection(); selection?.removeAllRanges(); selection?.addRange(range);
      status.textContent = '選択したURLをコピーしてください';
    }
  });
  bar.append(toggle, details);
  return bar;
}

/** All page and query text is assigned as text, including future event-provided pages. */
export function renderWeb(view: WebView, handlers: WebHandlers,
  commerce?: { quote: WebOrderQuote | null; purchase: (address: string) => WebOrderResult }): HTMLElement {
  const root = make('section', `phone-web phone-web-${view.kind}`); root.dataset.webView = view.kind;
  if (view.kind === 'home') {
    root.append(logo('phone-web-logo-large'), searchForm('', handlers, true));
    return root;
  }
  if (view.kind === 'results') {
    const header = make('header', 'phone-web-header');
    const tabs = make('div', 'phone-web-tabs'); tabs.append(make('span', 'phone-web-tab is-current', 'すべて'));
    header.append(logo('phone-web-logo-small'), searchForm(view.query, handlers, false), tabs);
    const status = make('p', 'phone-web-count',
      view.results.length ? `${view.results.length} 件の結果` : `「${view.query}」に一致する情報は見つかりませんでした。`);
    status.setAttribute('role', 'status');
    const list = make('div', 'phone-web-results');
    for (const page of view.results) list.append(resultRow(page, view.query, handlers));
    list.firstElementChild?.setAttribute('data-focus-first', '');
    root.append(header, status);
    const normalized = (text: string) => normalizeSearchText(text).trim().replace(/\s+/g, ' ');
    if (view.results.length === BICYCLE_WEB_OFFERS.length && BICYCLE_SEARCH_QUERIES.some(query => normalized(query) === normalized(view.query))) {
      const related = make('button', 'phone-web-related-search', '関連検索：自転車 価格比較');
      related.type = 'button'; related.addEventListener('click', () => handlers.search(BICYCLE_COMPARISON_QUERY)); root.append(related);
    }
    root.append(view.results.length ? list : noResults(handlers));
    return root;
  }
  root.append(addressBar(view.address));
  if (view.page) {
    const site = renderSchoolWebsite(view.page, handlers.open) ?? renderBicycleStorefront(view.page, handlers.open, commerce)
      ?? renderBicycleReputation(view.page, handlers.open) ?? renderTownWebsite(view.page, handlers.open)
      ?? renderJobsWebsite(view.page, handlers.open);
    if (site) { root.classList.add('phone-web-designed-page'); root.append(site); return root; }
  }
  const article = make('article', 'phone-web-page');
  if (!view.page) {
    article.append(make('h1', 'phone-web-title', 'ページが見つかりません'), make('p', '', 'このアドレスのページはありません。'));
  } else {
    article.append(make('h1', 'phone-web-title', view.page.title));
    for (const text of view.page.paragraphs) article.append(make('p', '', text));
    for (const link of view.page.links) {
      const button = make('button', 'phone-web-link', link.label); button.type = 'button'; button.dataset.webLink = link.href;
      button.addEventListener('click', () => handlers.open(link.href));
      article.append(button);
    }
    article.querySelector('.phone-web-link')?.setAttribute('data-focus-first', '');
    if (view.address === PICDAYS_RECOVERY_PAGE.address && handlers.picDaysRecovery) {
      const recovery = handlers.picDaysRecovery;
      if (recovery.status === 'available') {
        const submit = make('button', 'phone-web-link', '本人確認と復旧を申し込む');
        submit.type = 'button';
        submit.dataset.picdaysRecoverySubmit = '';
        submit.addEventListener('click', recovery.submit);
        article.append(submit);
      } else {
        const status = make('p', '', '復旧の申し込みを受け付けました。');
        status.setAttribute('role', 'status');
        article.append(status);
      }
    }
    if (view.address === PICDAYS_ACTIVITY_PAGE.address && handlers.picDaysActivity) {
      article.append(renderPicDaysActivity(handlers.picDaysActivity));
    }
    if (commerce?.quote) article.append(renderWebOrder(commerce.quote, () => commerce.purchase(view.address)));
  }
  root.append(article);
  return root;
}
