/** 架空のウェブサイトを組み立てる部品（ヘッダー・アカウントメニュー・ログイン画面）。 */
import { h } from './desktop';
import type { BrowserNav } from './browser';

export function webPage(className = ''): HTMLDivElement {
  return h('div', `web-page ${className}`.trim());
}

export function webButton(label: string, run: () => void, kind: '' | 'is-secondary' | 'is-danger' = ''): HTMLButtonElement {
  const button = h('button', `web-button ${kind}`.trim(), label);
  button.type = 'button';
  button.addEventListener('click', run);
  return button;
}

/** サイトのヘッダー。右端にアカウントのアイコン（押すとメニュー）を置ける。 */
export function siteHeader(name: string, color: string, options: {
  nav?: readonly HTMLElement[];
  account?: { initial: string; name: string; detail?: string; items: readonly { label: string; run(): void; id?: string }[] };
} = {}): HTMLElement {
  const header = h('header', 'web-site-header');
  header.style.background = color;
  header.append(h('strong', '', name));
  const nav = h('nav');
  nav.append(...(options.nav ?? []));
  if (options.account) {
    const account = options.account;
    const wrap = h('div', 'web-menu');
    const avatar = h('button', 'web-avatar', account.initial);
    avatar.type = 'button';
    avatar.setAttribute('aria-label', `アカウント：${account.name}`);
    avatar.setAttribute('aria-haspopup', 'menu');
    avatar.dataset.accountMenu = name;
    const panel = h('div', 'web-menu-panel');
    panel.setAttribute('role', 'menu');
    panel.hidden = true;
    const who = h('p', 'web-muted', account.detail ? `${account.name}\n${account.detail}` : account.name);
    who.style.whiteSpace = 'pre-line';
    who.style.margin = '4px 10px 6px';
    panel.append(who, ...account.items.map(item => {
      const button = h('button', '', item.label);
      button.type = 'button';
      button.setAttribute('role', 'menuitem');
      if (item.id) button.dataset.menuItem = item.id;
      button.addEventListener('click', () => { panel.hidden = true; item.run(); });
      return button;
    }));
    avatar.addEventListener('click', () => {
      panel.hidden = !panel.hidden;
      avatar.setAttribute('aria-expanded', String(!panel.hidden));
      if (!panel.hidden) panel.querySelector('button')?.focus();
    });
    wrap.append(avatar, panel);
    nav.append(wrap);
  }
  header.append(nav);
  return header;
}

/** ログイン画面。ゲーム内では本人のパスワードを知らない設定なので、送信しても入れない。 */
export function loginForm(service: string, color: string, message: string, onSubmit?: (id: string, password: string) => string | undefined): HTMLElement {
  const page = webPage();
  page.append(siteHeader(service, color));
  const main = h('main', 'web-main');
  const card = h('div', 'web-card');
  const form = h('form', 'web-form');
  form.autocomplete = 'off';
  const idLabel = h('label', '', 'ID・メールアドレス');
  const id = h('input');
  id.autocomplete = 'off';
  idLabel.append(id);
  const pwLabel = h('label', '', 'パスワード');
  const pw = h('input');
  pw.type = 'password';
  pw.autocomplete = 'off';
  pw.setAttribute('data-1p-ignore', '');
  pwLabel.append(pw);
  const status = h('p', 'web-muted');
  status.setAttribute('role', 'status');
  const submit = h('button', 'web-button', 'ログイン');
  submit.type = 'submit';
  form.append(idLabel, pwLabel, submit, status);
  form.addEventListener('submit', event => {
    event.preventDefault();
    status.textContent = onSubmit?.(id.value, pw.value) ?? 'IDまたはパスワードが正しくありません。';
    pw.value = '';
  });
  card.append(h('h1', '', 'ログイン'), h('p', '', message), form);
  main.append(card);
  page.append(main);
  return page;
}

export function searchResults(nav: BrowserNav, query: string, results: readonly { title: string; url: string; text: string; ad?: boolean }[]): HTMLElement {
  const page = webPage();
  const header = h('header', 'web-site-header');
  header.style.background = '#fff';
  header.style.color = '#1f2933';
  header.style.borderBottom = '1px solid #e1e5ea';
  const logo = h('strong', '', 'さがすネット');
  logo.style.color = '#2f8f83';
  const box = h('form', 'web-form');
  box.style.display = 'flex';
  box.style.maxWidth = '460px';
  box.style.flex = '1';
  const input = h('input');
  input.value = query;
  input.style.flex = '1';
  input.setAttribute('aria-label', '検索');
  box.append(input);
  box.addEventListener('submit', event => { event.preventDefault(); nav.go(`https://search.example/?q=${encodeURIComponent(input.value)}`); });
  header.append(logo, box);
  const main = h('main', 'web-main');
  main.append(h('p', 'web-muted', `「${query}」の検索結果`));
  for (const result of results) {
    const card = h('div');
    card.style.display = 'grid';
    card.style.gap = '2px';
    if (result.ad) card.append(h('span', 'web-muted', 'スポンサー'));
    card.append(h('span', 'web-muted', result.url), nav.link(result.title, result.url), h('p', '', result.text));
    main.append(card);
  }
  page.append(header, main);
  return page;
}
