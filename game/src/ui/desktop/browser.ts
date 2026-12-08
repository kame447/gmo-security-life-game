/**
 * パソコン画面のブラウザ。タブ・アドレスバー・戻る/進む・リンク先の表示（左下）を持つ。
 * ページはシナリオが用意した架空のページだけを表示し、外部へは一切通信しない。
 */
import { deskButton, h, type AppContext, type DesktopAppDef } from './desktop';
import { desktopIcon } from './icons';

export interface BrowserNav {
  readonly url: string;
  go(url: string): void;
  openTab(url: string): void;
  reload(): void;
  /** ページ内のリンク。マウスを乗せると左下に本当の行き先が出る。 */
  link(label: string, url: string, className?: string): HTMLAnchorElement;
  closeTab(): void;
}

export interface WebPageDef {
  title: string;
  render(nav: BrowserNav): HTMLElement;
  /** 表示用のサイト名（タブの見出しの先頭の色）。 */
  color?: string;
}

export interface BrowserOptions {
  id?: string;
  name?: string;
  homeUrl: string;
  tabs?: readonly string[];
  page(url: string): WebPageDef | undefined;
  /** アドレスバーに URL 以外を入れたときの検索結果の URL。 */
  searchUrl?(query: string): string;
  onNavigate?(url: string): void;
  onTabsChanged?(urls: readonly string[]): void;
  width?: number;
  height?: number;
}

interface Tab { history: string[]; index: number }

export function normalizeUrl(input: string): string {
  const value = input.trim();
  if (/^https?:\/\//i.test(value)) return value;
  return `https://${value}`;
}

function notFound(url: string): WebPageDef {
  return {
    title: 'このサイトにアクセスできません',
    render: () => {
      const page = h('div', 'web-error');
      page.append(h('h1', '', 'このサイトにアクセスできません'), h('p', '', `${url.replace(/^https?:\/\//, '')} のサーバーが見つかりませんでした。`),
        h('p', 'web-muted', 'アドレスのつづりを確認してください。'));
      return page;
    },
  };
}

export class BrowserApi {
  tabs: Tab[] = [];
  active = 0;
  private window?: AppContext['window'];
  private refresh?: () => void;

  constructor(readonly options: BrowserOptions) {}

  get urls(): string[] { return this.tabs.map(tab => tab.history[tab.index]); }
  get currentUrl(): string | undefined { const tab = this.tabs[this.active]; return tab?.history[tab.index]; }
  get isOpen(): boolean { return !!this.window && this.window.desktop.windows.includes(this.window); }

  attach(window: AppContext['window'], refresh: () => void): void { this.window = window; this.refresh = refresh; }
  reset(): void { this.tabs = []; this.active = 0; this.window = undefined; }

  go(url: string): void {
    const tab = this.tabs[this.active];
    if (!tab) { this.openTab(url); return; }
    tab.history = tab.history.slice(0, tab.index + 1);
    tab.history.push(url);
    tab.index = tab.history.length - 1;
    this.changed(url);
  }

  openTab(url: string): void {
    this.tabs.push({ history: [url], index: 0 });
    this.active = this.tabs.length - 1;
    this.changed(url);
  }

  closeTab(index = this.active): void {
    this.tabs.splice(index, 1);
    if (!this.tabs.length) { this.options.onTabsChanged?.(this.urls); this.window?.close(); return; }
    this.active = Math.min(this.active, this.tabs.length - 1);
    this.changed();
  }

  /** 表示中のページを描き直す（ログイン状態が変わったときなど）。 */
  reload(): void { this.refresh?.(); }

  private changed(url?: string): void {
    this.refresh?.();
    if (url) this.options.onNavigate?.(url);
    this.options.onTabsChanged?.(this.urls);
  }
}

export function browserApp(options: BrowserOptions, api = new BrowserApi(options)): DesktopAppDef & { api: BrowserApi } {
  return {
    id: options.id ?? 'browser', name: options.name ?? 'ブラウザ', icon: 'browser', singleton: true,
    width: options.width ?? 760, height: options.height ?? 470, api,
    render(ctx) {
      const root = h('div', 'web-browser');
      const tabStrip = h('div', 'web-tabs');
      tabStrip.setAttribute('role', 'tablist');
      const toolbar = h('div', 'web-toolbar');
      const back = deskButton('←', () => step(-1), 'web-nav');
      back.setAttribute('aria-label', '戻る');
      const forward = deskButton('→', () => step(1), 'web-nav');
      forward.setAttribute('aria-label', '進む');
      const reload = deskButton('⟳', () => draw(), 'web-nav');
      reload.setAttribute('aria-label', '再読み込み');
      const addressWrap = h('form', 'web-address');
      const security = h('span', 'web-security');
      const address = h('input', 'web-address-input');
      address.type = 'text';
      address.spellcheck = false;
      address.autocomplete = 'off';
      address.setAttribute('aria-label', 'アドレスバー');
      address.dataset.webAddress = '';
      addressWrap.append(security, address);
      addressWrap.addEventListener('submit', event => {
        event.preventDefault();
        const value = address.value.trim();
        if (!value) return;
        const isUrl = /^https?:\/\//i.test(value) || /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(value);
        api.go(isUrl || !options.searchUrl ? normalizeUrl(value) : options.searchUrl(value));
      });
      toolbar.append(back, forward, reload, addressWrap);
      const viewport = h('div', 'web-viewport');
      viewport.tabIndex = -1;
      const status = h('div', 'web-status');
      status.hidden = true;
      root.append(tabStrip, toolbar, viewport, status);

      const nav: BrowserNav = {
        get url() { return api.currentUrl ?? options.homeUrl; },
        go: url => api.go(url),
        openTab: url => api.openTab(url),
        reload: () => draw(),
        closeTab: () => api.closeTab(),
        link(label, url, className = 'web-link') {
          const a = h('a', className, label);
          a.href = '#';
          a.dataset.href = url;
          a.addEventListener('click', event => { event.preventDefault(); api.go(url); });
          return a;
        },
      };
      function step(delta: number) {
        const tab = api.tabs[api.active];
        if (!tab) return;
        const next = tab.index + delta;
        if (next < 0 || next >= tab.history.length) return;
        tab.index = next;
        draw();
        options.onNavigate?.(tab.history[next]);
      }
      // 左下にリンクの本当の行き先を出す（見た目の文字と行き先が違うことに気づけるように）。
      viewport.addEventListener('pointerover', event => {
        const link = (event.target as Element).closest<HTMLElement>('[data-href]');
        status.hidden = !link;
        if (link) status.textContent = link.dataset.href ?? '';
      });
      viewport.addEventListener('focusin', event => {
        const link = (event.target as Element).closest<HTMLElement>('[data-href]');
        status.hidden = !link;
        if (link) status.textContent = link.dataset.href ?? '';
      });
      viewport.addEventListener('pointerleave', () => { status.hidden = true; });

      function draw() {
        const url = api.currentUrl;
        if (!url) return;
        const page = options.page(url) ?? notFound(url);
        const secure = url.startsWith('https://');
        security.replaceChildren(desktopIcon(secure ? 'lock' : 'warning', 14));
        security.title = secure ? '接続は保護されています' : '保護されていない通信';
        security.classList.toggle('is-insecure', !secure);
        security.setAttribute('aria-label', security.title);
        if (!secure) security.append(h('span', '', '保護されていない通信'));
        address.value = (() => { try { return decodeURI(url); } catch { return url; } })();
        const tab = api.tabs[api.active];
        back.disabled = !tab || tab.index <= 0;
        forward.disabled = !tab || tab.index >= tab.history.length - 1;
        viewport.replaceChildren(page.render(nav));
        viewport.scrollTop = 0;
        status.hidden = true;
        ctx.window.setTitle(`${page.title} - ${options.name ?? 'ブラウザ'}`);
        tabStrip.replaceChildren(...api.tabs.map((item, index) => {
          const itemUrl = item.history[item.index];
          const def = options.page(itemUrl) ?? notFound(itemUrl);
          const tabEl = h('div', 'web-tab');
          tabEl.setAttribute('role', 'tab');
          tabEl.setAttribute('aria-selected', String(index === api.active));
          const select = deskButton(def.title, () => { api.active = index; draw(); }, 'web-tab-select');
          select.dataset.webTab = itemUrl;
          const dot = h('span', 'web-tab-dot');
          dot.style.background = def.color ?? '#6b7685';
          select.prepend(dot);
          const close = deskButton('✕', () => api.closeTab(index), 'web-tab-close');
          close.setAttribute('aria-label', `${def.title} のタブを閉じる`);
          close.dataset.webTabClose = itemUrl;
          tabEl.append(select, close);
          return tabEl;
        }), (() => {
          const add = deskButton('+', () => api.openTab(options.homeUrl), 'web-tab-new');
          add.setAttribute('aria-label', '新しいタブ');
          return add;
        })());
      }
      api.attach(ctx.window, draw);
      ctx.window.onClose(() => { api.reset(); options.onTabsChanged?.([]); });
      if (!api.tabs.length) for (const url of options.tabs?.length ? options.tabs : [options.homeUrl]) api.tabs.push({ history: [url], index: 0 });
      api.active = 0;
      draw();
      return root;
    },
  };
}
