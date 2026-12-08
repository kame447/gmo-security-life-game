/**
 * 出来事の中で操作するスマホ（ゲームのスマホと同じ見た目）。ホーム画面・アプリ・戻る・通知・着信を持ち、
 * 出来事はこの中でアプリを実際に操作して進める（試遊の指摘：中途半端な画面に選択肢が出るだけでは物足りない）。
 * すべてゲーム内の架空の画面で、実際の通信・支払い・認証情報には触れない。
 */
import { h, renderGameBar, type GameGuide, type GameNote } from '../desktop/desktop';
import './handset.css';

export type HandsetGlyph = 'chat' | 'mail' | 'web' | 'settings' | 'bank' | 'card' | 'sns' | 'phone' | 'camera' | 'shield' | 'store' | 'note';

const GLYPHS: Readonly<Record<HandsetGlyph, string>> = {
  chat: '<path d="M5 6h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-8l-4 3v-3H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z" fill="none" stroke="#fff" stroke-width="1.8"/><path d="M7 10.5h10M7 13.5h6" stroke="#fff" stroke-width="1.6"/>',
  mail: '<rect x="3" y="6" width="18" height="13" rx="2" fill="none" stroke="#fff" stroke-width="1.8"/><path d="M3.5 7l8.5 6.5L20.5 7" fill="none" stroke="#fff" stroke-width="1.8"/>',
  web: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="#fff" stroke-width="1.8"/><path d="M15.5 8.5l-2 5-5 2 2-5z" fill="#fff"/>',
  settings: '<circle cx="12" cy="12" r="3" fill="none" stroke="#fff" stroke-width="1.8"/><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2.1 2.1M15.9 15.9L18 18M6 18l2.1-2.1M15.9 8.1L18 6" stroke="#fff" stroke-width="1.8"/>',
  bank: '<path d="M12 4l8 4H4z" fill="#fff"/><path d="M6 10v6M10 10v6M14 10v6M18 10v6" stroke="#fff" stroke-width="1.8"/><path d="M4 18.5h16" stroke="#fff" stroke-width="2"/>',
  card: '<rect x="3" y="6" width="18" height="12" rx="2" fill="none" stroke="#fff" stroke-width="1.8"/><path d="M3 10h18" stroke="#fff" stroke-width="2.2"/><path d="M6 15h4" stroke="#fff" stroke-width="1.6"/>',
  sns: '<rect x="4" y="4" width="16" height="16" rx="5" fill="none" stroke="#fff" stroke-width="1.8"/><circle cx="12" cy="12" r="3.6" fill="none" stroke="#fff" stroke-width="1.8"/><circle cx="16.8" cy="7.3" r="1.1" fill="#fff"/>',
  phone: '<path d="M7 4h3l1.5 4-2 1.5a10 10 0 0 0 5 5l1.5-2 4 1.5v3a2 2 0 0 1-2 2A15 15 0 0 1 5 6a2 2 0 0 1 2-2z" fill="#fff"/>',
  camera: '<rect x="3.5" y="7" width="17" height="12" rx="2" fill="none" stroke="#fff" stroke-width="1.8"/><circle cx="12" cy="13" r="3.4" fill="none" stroke="#fff" stroke-width="1.8"/><path d="M9 7l1.5-2h3L15 7" stroke="#fff" stroke-width="1.8" fill="none"/>',
  shield: '<path d="M12 3.5l7 2.8v5.2c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6.3z" fill="none" stroke="#fff" stroke-width="1.8"/><path d="M8.5 12l2.5 2.5 4.5-5" stroke="#fff" stroke-width="1.8" fill="none"/>',
  store: '<path d="M6 8h12l-1 12H7z" fill="none" stroke="#fff" stroke-width="1.8"/><path d="M9 8a3 3 0 0 1 6 0" fill="none" stroke="#fff" stroke-width="1.8"/>',
  note: '<rect x="5" y="3.5" width="14" height="17" rx="2" fill="none" stroke="#fff" stroke-width="1.8"/><path d="M8 8h8M8 11.5h8M8 15h5" stroke="#fff" stroke-width="1.6"/>',
};

export function handsetGlyph(glyph: HandsetGlyph, size = 26): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = GLYPHS[glyph];
  return svg;
}

export interface HandsetScreen {
  /** 画面上部の見出し。 */
  title: string;
  build(handset: Handset): HTMLElement;
  /** 見出しの右側に置く操作。 */
  action?: { label: string; run(): void; id?: string };
  /** この画面を表示している間だけ、上の帯に出す「やること」。戻る・ホームで元の「やること」に戻る。 */
  guide?: GameGuide;
}

export interface HandsetApp {
  id: string;
  name: string;
  color: string;
  glyph: HandsetGlyph;
  badge?(): number;
  /** ホーム画面からアプリを開いたときの最初の画面。 */
  screen(handset: Handset): HandsetScreen;
}

export interface HandsetOptions {
  label: string;
  time: string;
  apps: readonly HandsetApp[];
  hint?: GameGuide;
  gameActions?: readonly { id: string; label: string; run(handset: Handset): void }[];
  /** 通信の種類（右上の表示）。 */
  network?: string;
}

export interface HandsetNotice {
  app: string;
  glyph: HandsetGlyph;
  color: string;
  title: string;
  body: string;
  onOpen?(): void;
}

export class Handset {
  readonly root = h('div', 'hs-shell');
  private readonly device = h('div', 'hs-device');
  private readonly status = h('div', 'hs-status');
  private readonly screenEl = h('div', 'hs-screen');
  private readonly banner = h('div', 'hs-banner');
  private readonly sheet = h('div', 'hs-sheet');
  private readonly gameBar = h('div', 'desk-game-bar hs-game-bar');
  private readonly apps = new Map<string, HandsetApp>();
  private stack: { app?: string; screen: HandsetScreen }[] = [];
  /** アプリを切り替えても、それぞれのアプリで開いていた画面を覚えておく。 */
  private readonly saved = new Map<string, { app?: string; screen: HandsetScreen }[]>();
  private networkLabel: string;
  private bannerTimer = 0;

  constructor(readonly options: HandsetOptions) {
    for (const app of options.apps) this.apps.set(app.id, app);
    this.networkLabel = options.network ?? '4G';
    this.root.setAttribute('role', 'application');
    this.root.setAttribute('aria-label', options.label);
    const notch = h('div', 'hs-notch');
    const bar = h('div', 'hs-homebar');
    const back = h('button', 'hs-nav', '‹ 戻る');
    back.type = 'button';
    back.dataset.handsetBack = '';
    back.addEventListener('click', () => this.back());
    const home = h('button', 'hs-nav hs-home-button', 'ホーム');
    home.type = 'button';
    home.dataset.handsetHome = '';
    home.addEventListener('click', () => this.home());
    bar.append(back, home, h('span', 'hs-nav-spacer'));
    this.banner.hidden = true;
    this.sheet.hidden = true;
    this.device.append(notch, this.status, this.screenEl, this.banner, this.sheet, bar);
    this.root.append(this.gameBar, this.device);
    this.renderStatus();
    this.setHint(options.hint ?? '');
    this.home();
  }

  mount(container: HTMLElement): void { container.replaceChildren(this.root); }

  setNetwork(label: string): void { this.networkLabel = label; this.renderStatus(); }

  private renderStatus(): void {
    this.status.replaceChildren(h('span', 'hs-time', this.options.time), h('span', 'hs-net', `${this.networkLabel} ▮▮▮ 🔋`));
  }

  private guide: GameGuide = '';
  /** 今の画面だけの「やること」（HandsetScreen.guide）。 */
  private screenGuide: GameGuide | undefined;
  private guideActions: readonly { id: string; label: string; run(handset: Handset): void }[] = [];
  private notes: readonly GameNote[] = [];

  /** 上の帯の「やること」（目的と、そのための操作のしかた）を書き換える。 */
  setHint(guide: GameGuide, actions = this.options.gameActions ?? []): void {
    this.guide = guide;
    this.screenGuide = undefined;
    this.guideActions = actions;
    this.drawBar();
  }

  setNotes(notes: readonly GameNote[]): void { this.notes = notes; this.drawBar(); }

  private drawBar(): void {
    renderGameBar(this.gameBar, this.screenGuide ?? this.guide, this.guideActions.map(action => ({ ...action, run: () => action.run(this) })), this.notes);
  }

  private showScreenGuide(guide: GameGuide | undefined): void {
    if (guide === this.screenGuide) return;
    this.screenGuide = guide;
    this.drawBar();
  }

  get currentApp(): string | undefined { return this.stack.at(-1)?.app; }
  get currentTitle(): string | undefined { return this.stack.at(-1)?.screen.title; }

  home(): void {
    this.hideNotice();
    const app = this.currentApp;
    if (app && this.stack.length) this.saved.set(app, this.stack);
    this.stack = [];
    this.closeSheet();
    const grid = h('div', 'hs-home');
    for (const app of this.apps.values()) {
      const button = h('button', 'hs-app');
      button.type = 'button';
      button.dataset.handsetApp = app.id;
      const icon = h('span', 'hs-app-icon');
      icon.style.background = app.color;
      icon.append(handsetGlyph(app.glyph));
      const badge = app.badge?.() ?? 0;
      if (badge) icon.append(h('span', 'hs-badge', String(badge)));
      button.append(icon, h('span', 'hs-app-name', app.name));
      button.addEventListener('click', () => this.open(app.id));
      grid.append(button);
    }
    this.screenEl.replaceChildren(grid);
    this.screenEl.dataset.screen = 'home';
    this.showScreenGuide(undefined);
    grid.querySelector('button')?.focus({ preventScroll: true });
  }

  open(appId: string): void {
    const app = this.apps.get(appId);
    if (!app) return;
    this.hideNotice();
    const current = this.currentApp;
    if (current && current !== appId && this.stack.length) this.saved.set(current, this.stack);
    this.closeSheet();
    const saved = this.saved.get(appId);
    if (saved?.length && current !== appId) { this.stack = saved; this.saved.delete(appId); this.draw(); return; }
    this.stack = [];
    this.push(app.screen(this), appId);
  }

  /** アプリの中で次の画面へ進む（戻るで前の画面へ）。 */
  push(screen: HandsetScreen, app = this.currentApp): void {
    this.stack.push({ app, screen });
    this.draw();
  }

  /** 今の画面を置き換える（ログアウト後など、戻っても前の状態に戻らない画面）。 */
  replace(screen: HandsetScreen): void {
    const app = this.currentApp;
    this.stack.pop();
    this.push(screen, app);
  }

  /** 今の画面を作り直す（状態が変わったとき）。 */
  refresh(): void { if (this.stack.length) this.draw(); else this.home(); }

  back(): void {
    if (!this.sheet.hidden) { this.closeSheet(); return; }
    this.stack.pop();
    if (this.stack.length) this.draw(); else this.home();
  }

  private draw(): void {
    const top = this.stack.at(-1);
    if (!top) return;
    const app = top.app ? this.apps.get(top.app) : undefined;
    const header = h('header', 'hs-header');
    if (app) header.style.background = app.color;
    const back = h('button', 'hs-header-back', '‹');
    back.type = 'button';
    back.setAttribute('aria-label', '戻る');
    back.addEventListener('click', () => this.back());
    header.append(back, h('strong', 'hs-header-title', top.screen.title));
    if (top.screen.action) {
      const action = h('button', 'hs-header-action', top.screen.action.label);
      action.type = 'button';
      if (top.screen.action.id) action.dataset.headerAction = top.screen.action.id;
      action.addEventListener('click', top.screen.action.run);
      header.append(action);
    }
    const body = h('div', 'hs-body');
    body.append(top.screen.build(this));
    this.screenEl.replaceChildren(header, body);
    this.screenEl.dataset.screen = top.app ?? 'app';
    this.showScreenGuide(top.screen.guide);
    body.scrollTop = 0;
    (body.querySelector<HTMLElement>('[data-autofocus]') ?? back).focus({ preventScroll: true });
  }

  /** 画面上部の通知。押すと onOpen。 */
  notify(notice: HandsetNotice): void {
    const button = h('button', 'hs-banner-body');
    button.type = 'button';
    button.dataset.handsetNotice = notice.app;
    const icon = h('span', 'hs-banner-icon');
    icon.style.background = notice.color;
    icon.append(handsetGlyph(notice.glyph, 16));
    const text = h('span', 'hs-banner-text');
    text.append(h('strong', '', `${notice.app}　${notice.title}`), h('span', '', notice.body));
    button.append(icon, text);
    button.addEventListener('click', () => { this.banner.hidden = true; notice.onOpen?.(); });
    this.banner.replaceChildren(button);
    this.banner.hidden = false;
    // 本物と同じく、しばらくすると引っ込む（アプリを開いたときも消える）。
    window.clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => { this.banner.hidden = true; }, 8000);
  }

  hideNotice(): void { this.banner.hidden = true; }

  /** 下から出る確認シート（リンク先の確認・発信の確認など）。 */
  showSheet(build: (close: () => void) => HTMLElement): void {
    this.sheet.replaceChildren(build(() => this.closeSheet()));
    this.sheet.hidden = false;
    this.sheet.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }

  closeSheet(): void { this.sheet.hidden = true; this.sheet.replaceChildren(); }
}

/* ---------- よく使う部品 ---------- */

export function hsButton(label: string, run: () => void, kind: '' | 'is-secondary' | 'is-danger' | 'is-link' = ''): HTMLButtonElement {
  const button = h('button', `hs-btn ${kind}`.trim(), label);
  button.type = 'button';
  button.addEventListener('click', run);
  return button;
}

export function hsList(items: readonly { title: string; detail?: string; meta?: string; unread?: boolean; run(): void; id?: string }[]): HTMLElement {
  const list = h('div', 'hs-list');
  for (const item of items) {
    const row = h('button', `hs-row${item.unread ? ' is-unread' : ''}`);
    row.type = 'button';
    if (item.id) row.dataset.row = item.id;
    const text = h('span', 'hs-row-text');
    text.append(h('strong', '', item.title));
    if (item.detail) text.append(h('span', '', item.detail));
    row.append(text);
    if (item.meta) row.append(h('span', 'hs-row-meta', item.meta));
    row.addEventListener('click', item.run);
    list.append(row);
  }
  return list;
}

export function hsSection(title: string, ...children: HTMLElement[]): HTMLElement {
  const section = h('section', 'hs-section');
  if (title) section.append(h('h3', '', title));
  section.append(...children);
  return section;
}

export function hsText(text: string, className = ''): HTMLParagraphElement {
  return h('p', `hs-text ${className}`.trim(), text);
}
