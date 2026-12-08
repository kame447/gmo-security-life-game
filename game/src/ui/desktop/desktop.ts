/**
 * ゲーム内のパソコン画面（Windows風のデスクトップ）。タスクバー・スタートメニュー・ウィンドウ・
 * 通知・サインイン画面を持ち、出来事はこの上でアプリを実際に操作して進める
 * （試遊の指摘：選択肢を選ぶだけでなく、本物の画面の中でログアウトなどを操作したい）。
 * すべてゲーム内の架空の画面で、実際の端末・通信・認証情報には触れない。
 */
import { desktopIcon, type DesktopIconId } from './icons';
import './desktop.css';

export type PowerAction = 'sign-out' | 'lock' | 'shutdown' | 'restart';

export interface AppContext {
  desktop: Desktop;
  window: DesktopWindow;
  args?: unknown;
}

export interface DesktopAppDef {
  id: string;
  name: string;
  icon: DesktopIconId;
  render(ctx: AppContext): HTMLElement;
  /** 2つ目を開かず、開いているウィンドウを前に出す。 */
  singleton?: boolean;
  width?: number;
  height?: number;
  /** スタートメニューに出さない（ファイルを開いたときだけ使うアプリなど）。 */
  hidden?: boolean;
}

export interface DesktopShortcut {
  id: string;
  label: string;
  icon: DesktopIconId;
  open(desktop: Desktop): void;
}

export interface DesktopOptions {
  /** 画面全体の説明（読み上げ用）。 */
  label: string;
  userName: string;
  /** サインイン画面などに出す、所属やアカウントの補足。 */
  account?: string;
  wallpaper?: 'campus' | 'office' | 'home' | 'dark';
  apps: readonly DesktopAppDef[];
  shortcuts?: readonly DesktopShortcut[];
  pinned?: readonly string[];
  clock?: { time: string; date: string };
  powerActions?: readonly PowerAction[];
  onPower?(action: PowerAction, desktop: Desktop): void;
  /** 実物の画面の外（上の帯）に出す、ゲームとしての手がかり。 */
  hint?: GameGuide;
  /** 上の帯に置く、ゲームとしての操作（席を立つ・相談しに行くなど）。 */
  gameActions?: readonly { id: string; label: string; run(desktop: Desktop): void }[];
}

export interface ToastOptions {
  icon: DesktopIconId;
  app: string;
  title: string;
  body: string;
  onOpen?(): void;
  /** 0 で自動では消えない。 */
  timeoutMs?: number;
}

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function deskButton(label: string, onClick: () => void, className = 'desk-btn'): HTMLButtonElement {
  const button = h('button', className, label);
  button.type = 'button';
  button.addEventListener('click', onClick);
  return button;
}

/** 帯に出す「やること」。goal は目的、how はそのための操作のしかた（どの選択が正しいかは書かない）。 */
export type GameGuide = string | { goal: string; how?: readonly string[] };
export interface GameNote { title: string; lines: readonly string[]; id?: string }

/** パソコンとスマホで共通の、画面の上の帯（やること・操作のしかた・手元の資料・画面の外の操作）。 */
export function renderGameBar(bar: HTMLElement, guide: GameGuide, actions: readonly { id: string; label: string; run(): void }[],
  notes: readonly GameNote[] = []): void {
  const { goal, how = [] } = typeof guide === 'string' ? { goal: guide } : guide;
  const main = h('div', 'desk-guide');
  const head = h('p', 'desk-game-hint');
  head.setAttribute('role', 'status');
  head.append(h('span', 'desk-guide-label', 'やること'), h('span', '', goal));
  main.append(head);
  if (how.length) {
    const list = h('ul', 'desk-guide-how');
    list.setAttribute('aria-label', '操作のしかた');
    list.append(...how.map(item => h('li', '', item)));
    main.append(list);
  }
  const children: HTMLElement[] = [main];
  if (notes.length) {
    const pile = h('div', 'desk-guide-notes');
    for (const note of notes) {
      const card = h('div', 'desk-guide-note');
      if (note.id) card.dataset.note = note.id;
      card.append(h('strong', '', note.title), ...note.lines.map(line => h('span', '', line)));
      pile.append(card);
    }
    children.push(pile);
  }
  if (actions.length) {
    const group = h('div', 'desk-guide-actions');
    for (const action of actions) {
      const button = deskButton(action.label, action.run, 'desk-game-action');
      button.dataset.gameAction = action.id;
      group.append(button);
    }
    children.push(group);
  }
  bar.replaceChildren(...children);
  bar.hidden = !goal && !actions.length && !notes.length;
}

let windowSequence = 0;

export class DesktopWindow {
  readonly root = h('section', 'desk-window');
  readonly body = h('div', 'desk-window-body');
  private readonly titleText = h('span', 'desk-window-title');
  readonly id = `desk-window-${++windowSequence}`;
  minimized = false;
  maximized = false;
  private closeHandlers: (() => boolean | void)[] = [];

  constructor(readonly desktop: Desktop, readonly app: DesktopAppDef, title: string) {
    this.root.id = this.id;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-labelledby', `${this.id}-title`);
    this.root.dataset.app = app.id;
    this.titleText.id = `${this.id}-title`;
    const bar = h('header', 'desk-window-bar');
    const icon = desktopIcon(app.icon, 16);
    const controls = h('div', 'desk-window-controls');
    const min = deskButton('—', () => this.minimize(), 'desk-window-control');
    min.setAttribute('aria-label', '最小化');
    const max = deskButton('□', () => this.toggleMaximize(), 'desk-window-control');
    max.setAttribute('aria-label', '最大化');
    const close = deskButton('✕', () => this.close(), 'desk-window-control is-close');
    close.setAttribute('aria-label', '閉じる');
    close.dataset.windowClose = '';
    controls.append(min, max, close);
    bar.append(icon, this.titleText, controls);
    this.root.append(bar, this.body);
    this.setTitle(title);
    this.root.addEventListener('pointerdown', () => desktop.focus(this));
    bar.addEventListener('dblclick', event => { if (!(event.target as Element).closest('button')) this.toggleMaximize(); });
    this.enableDrag(bar);
  }

  get title(): string { return this.titleText.textContent ?? ''; }
  setTitle(title: string): void { this.titleText.textContent = title; this.desktop.refreshTaskbar(); }
  /** false を返すと閉じない（保存の確認など）。 */
  onClose(handler: () => boolean | void): void { this.closeHandlers.push(handler); }

  close(): void {
    for (const handler of this.closeHandlers) if (handler() === false) return;
    this.desktop.removeWindow(this);
  }

  minimize(): void {
    this.minimized = true;
    this.root.hidden = true;
    this.desktop.refreshTaskbar();
    this.desktop.focusTop();
  }

  restore(): void {
    this.minimized = false;
    this.root.hidden = false;
    this.desktop.focus(this);
  }

  toggleMaximize(): void {
    this.maximized = !this.maximized;
    this.root.classList.toggle('is-maximized', this.maximized);
  }

  private enableDrag(bar: HTMLElement): void {
    bar.addEventListener('pointerdown', event => {
      if (this.maximized || (event.target as Element).closest('button') || event.button !== 0) return;
      const area = this.desktop.area.getBoundingClientRect();
      const start = { x: event.clientX, y: event.clientY, left: this.root.offsetLeft, top: this.root.offsetTop };
      bar.setPointerCapture?.(event.pointerId);
      const move = (e: PointerEvent) => {
        const left = Math.min(Math.max(start.left + e.clientX - start.x, -this.root.offsetWidth + 80), area.width - 80);
        const top = Math.min(Math.max(start.top + e.clientY - start.y, 0), area.height - 32);
        this.root.style.left = `${left}px`;
        this.root.style.top = `${top}px`;
      };
      const up = () => { bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); };
      bar.addEventListener('pointermove', move);
      bar.addEventListener('pointerup', up);
    });
  }
}

export class Desktop {
  readonly root = h('div', 'desk-os');
  readonly area = h('div', 'desk-area');
  private readonly iconsLayer = h('div', 'desk-shortcuts');
  private readonly taskbar = h('nav', 'desk-taskbar');
  private readonly taskApps = h('div', 'desk-task-apps');
  private readonly startMenu = h('div', 'desk-start');
  private readonly toasts = h('div', 'desk-toasts');
  private readonly overlay = h('div', 'desk-overlay');
  private readonly gameBar = h('div', 'desk-game-bar');
  readonly windows: DesktopWindow[] = [];
  private z = 10;
  private readonly apps = new Map<string, DesktopAppDef>();
  private listeners: (() => void)[] = [];

  constructor(readonly options: DesktopOptions) {
    for (const app of options.apps) this.apps.set(app.id, app);
    this.root.setAttribute('role', 'application');
    this.root.setAttribute('aria-label', options.label);
    this.root.dataset.wallpaper = options.wallpaper ?? 'campus';
    this.renderShortcuts();
    this.renderTaskbar();
    this.startMenu.hidden = true;
    this.overlay.hidden = true;
    this.area.append(this.iconsLayer, this.toasts);
    this.root.append(this.gameBar, this.area, this.startMenu, this.taskbar, this.overlay);
    this.setHint(options.hint ?? '');
    this.root.addEventListener('pointerdown', event => {
      const target = event.target as Element;
      if (!this.startMenu.hidden && !target.closest('.desk-start, .desk-start-button')) this.toggleStart(false);
    });
    this.root.addEventListener('keydown', event => {
      if (event.code === 'Escape' && !this.startMenu.hidden) { event.preventDefault(); event.stopPropagation(); this.toggleStart(false); }
    });
  }

  private guide: GameGuide = '';
  private guideActions: readonly { id: string; label: string; run(desktop: Desktop): void }[] = [];
  private notes: readonly GameNote[] = [];

  /** 上の帯の「やること」を書き換える（操作に応じて次にすることと、その操作のしかたを示す）。 */
  setHint(guide: GameGuide, gameActions = this.options.gameActions ?? []): void {
    this.guide = guide;
    this.guideActions = gameActions;
    this.drawBar();
  }

  /** 手元の資料（しおり・メモなど）を、帯にいつでも見える紙として出す。 */
  setNotes(notes: readonly GameNote[]): void { this.notes = notes; this.drawBar(); }

  private drawBar(): void {
    renderGameBar(this.gameBar, this.guide, this.guideActions.map(action => ({ ...action, run: () => action.run(this) })), this.notes);
  }

  mount(container: HTMLElement): void {
    container.replaceChildren(this.root);
  }

  /** 状態が変わったとき（ウィンドウの開閉など）に呼ばれる。 */
  onChange(listener: () => void): void { this.listeners.push(listener); }
  private changed(): void { for (const listener of this.listeners) listener(); }

  app(id: string): DesktopAppDef | undefined { return this.apps.get(id); }
  registerApp(app: DesktopAppDef): void { this.apps.set(app.id, app); }

  find(appId: string): DesktopWindow | undefined { return this.windows.find(win => win.app.id === appId); }

  open(appId: string, args?: unknown, title?: string): DesktopWindow {
    const app = this.apps.get(appId);
    if (!app) throw new Error(`Unknown desktop app: ${appId}`);
    const existing = app.singleton ? this.find(appId) : undefined;
    if (existing) {
      if (existing.minimized) existing.restore(); else this.focus(existing);
      return existing;
    }
    this.toggleStart(false);
    const win = new DesktopWindow(this, app, title ?? app.name);
    const width = app.width ?? 640;
    const height = app.height ?? 420;
    const offset = (this.windows.length % 5) * 26;
    win.root.style.width = `${width}px`;
    win.root.style.height = `${height}px`;
    win.root.style.left = `calc(max(4px, (100% - ${width}px) / 2) + ${offset}px)`;
    win.root.style.top = `calc(max(4px, (100% - ${height}px) / 2 - 12px) + ${offset}px)`;
    this.windows.push(win);
    this.area.append(win.root);
    win.body.append(app.render({ desktop: this, window: win, args }));
    this.focus(win);
    this.refreshTaskbar();
    this.changed();
    return win;
  }

  focus(win: DesktopWindow): void {
    for (const other of this.windows) other.root.classList.toggle('is-active', other === win);
    win.root.style.zIndex = String(++this.z);
    this.refreshTaskbar();
    if (!win.root.contains(document.activeElement)) {
      win.body.querySelector<HTMLElement>('[data-autofocus], input:not([type=hidden]):not(:disabled), button:not(:disabled)')?.focus({ preventScroll: true });
    }
  }

  focusTop(): void {
    const visible = this.windows.filter(win => !win.minimized);
    const top = visible.sort((a, b) => Number(b.root.style.zIndex) - Number(a.root.style.zIndex))[0];
    if (top) this.focus(top); else this.refreshTaskbar();
  }

  removeWindow(win: DesktopWindow): void {
    const index = this.windows.indexOf(win);
    if (index < 0) return;
    this.windows.splice(index, 1);
    win.root.remove();
    this.focusTop();
    this.refreshTaskbar();
    this.changed();
  }

  closeAll(): void {
    for (const win of [...this.windows]) this.removeWindow(win);
  }

  toast(options: ToastOptions): void {
    const toast = h('div', 'desk-toast');
    toast.setAttribute('role', 'status');
    const head = h('div', 'desk-toast-head');
    head.append(desktopIcon(options.icon, 16), h('span', '', options.app));
    const close = deskButton('✕', () => toast.remove(), 'desk-toast-close');
    close.setAttribute('aria-label', '通知を閉じる');
    head.append(close);
    const open = h('button', 'desk-toast-body');
    open.type = 'button';
    open.append(h('strong', '', options.title), h('span', '', options.body));
    open.addEventListener('click', () => { toast.remove(); options.onOpen?.(); });
    toast.append(head, open);
    this.toasts.append(toast);
    const timeout = options.timeoutMs ?? 0;
    if (timeout > 0) setTimeout(() => toast.remove(), timeout);
  }

  /** 画面全体を覆うシステムの画面（サインイン・ロック・警告）。閉じる関数を返す。 */
  cover(content: HTMLElement, className = ''): () => void {
    this.toggleStart(false);
    this.overlay.className = `desk-overlay ${className}`.trim();
    this.overlay.replaceChildren(content);
    this.overlay.hidden = false;
    content.querySelector<HTMLElement>('[data-autofocus], input:not(:disabled), button:not(:disabled)')?.focus({ preventScroll: true });
    return () => this.uncover();
  }

  get covered(): boolean { return !this.overlay.hidden; }

  uncover(): void { this.overlay.hidden = true; this.overlay.replaceChildren(); this.focusTop(); }

  setPinned(ids: readonly string[]): void {
    (this.options as { pinned?: readonly string[] }).pinned = ids;
    this.refreshTaskbar();
  }

  /** ウィンドウの上に出す小さなシステムダイアログ（ファイル名を指定して実行・確認など）。 */
  dialog(title: string, icon: DesktopIconId, build: (close: () => void) => HTMLElement, width = 420): DesktopWindow {
    const id = `dialog-${++windowSequence}`;
    const app: DesktopAppDef = { id, name: title, icon, hidden: true, width, height: 0,
      render: ({ window }) => build(() => window.close()) };
    this.apps.set(id, app);
    const win = this.open(id);
    win.root.classList.add('is-dialog');
    win.root.style.height = 'auto';
    win.onClose(() => { this.apps.delete(id); });
    return win;
  }

  private renderShortcuts(): void {
    for (const shortcut of this.options.shortcuts ?? []) {
      const button = h('button', 'desk-shortcut');
      button.type = 'button';
      button.dataset.shortcut = shortcut.id;
      button.append(desktopIcon(shortcut.icon, 36), h('span', '', shortcut.label));
      button.addEventListener('dblclick', () => shortcut.open(this));
      // タッチや一度のクリックでも開けるよう、選択中にもう一度押すか Enter で開く。
      button.addEventListener('click', () => {
        if (button.classList.contains('is-selected')) { shortcut.open(this); return; }
        for (const other of this.iconsLayer.querySelectorAll('.is-selected')) other.classList.remove('is-selected');
        button.classList.add('is-selected');
      });
      button.addEventListener('keydown', event => { if (event.code === 'Enter') { event.preventDefault(); event.stopPropagation(); shortcut.open(this); } });
      this.iconsLayer.append(button);
    }
  }

  private renderTaskbar(): void {
    const start = h('button', 'desk-task-button desk-start-button');
    start.type = 'button';
    start.setAttribute('aria-label', 'スタート');
    start.dataset.desktopStart = '';
    start.append(desktopIcon('start', 22));
    start.addEventListener('click', () => this.toggleStart());
    const tray = h('div', 'desk-tray');
    const icons = h('span', 'desk-tray-icons');
    icons.append(desktopIcon('wifi', 16), desktopIcon('volume', 16));
    const clock = h('span', 'desk-clock');
    clock.append(h('span', '', this.options.clock?.time ?? '10:24'), h('span', '', this.options.clock?.date ?? '2026/04/08'));
    tray.append(icons, clock);
    const center = h('div', 'desk-task-center');
    center.append(start, this.taskApps);
    this.taskbar.setAttribute('aria-label', 'タスクバー');
    this.taskbar.append(center, tray);
    this.refreshTaskbar();
  }

  refreshTaskbar(): void {
    const pinned = this.options.pinned ?? [];
    const ids = [...pinned, ...this.windows.map(win => win.app.id).filter(id => !pinned.includes(id) && !this.apps.get(id)?.hidden)];
    const buttons = [...new Set(ids)].map(id => {
      const app = this.apps.get(id);
      if (!app) return undefined;
      const wins = this.windows.filter(win => win.app.id === id);
      const button = h('button', 'desk-task-button');
      button.type = 'button';
      button.dataset.taskApp = id;
      button.setAttribute('aria-label', wins.length ? `${app.name}（開いています）` : app.name);
      button.title = app.name;
      button.append(desktopIcon(app.icon, 22));
      if (wins.length) button.classList.add('is-running');
      if (wins.some(win => win.root.classList.contains('is-active') && !win.minimized)) button.classList.add('is-active');
      button.addEventListener('click', () => {
        const win = wins[0];
        if (!win) { this.open(id); return; }
        if (win.minimized) win.restore();
        else if (win.root.classList.contains('is-active')) win.minimize();
        else this.focus(win);
      });
      return button;
    }).filter((b): b is HTMLButtonElement => !!b);
    this.taskApps.replaceChildren(...buttons);
  }

  toggleStart(open = this.startMenu.hidden): void {
    if (!open) { this.startMenu.hidden = true; return; }
    const search = h('input', 'desk-start-search');
    search.type = 'search';
    search.placeholder = 'アプリを検索';
    search.setAttribute('aria-label', 'アプリを検索');
    const grid = h('div', 'desk-start-grid');
    const apps = [...this.apps.values()].filter(app => !app.hidden);
    const draw = () => {
      const query = search.value.trim();
      grid.replaceChildren(...apps.filter(app => !query || app.name.includes(query)).map(app => {
        const button = h('button', 'desk-start-app');
        button.type = 'button';
        button.dataset.startApp = app.id;
        button.append(desktopIcon(app.icon, 30), h('span', '', app.name));
        button.addEventListener('click', () => { this.toggleStart(false); this.open(app.id); });
        return button;
      }));
    };
    search.addEventListener('input', draw);
    draw();
    const footer = h('div', 'desk-start-footer');
    const user = h('button', 'desk-start-user');
    user.type = 'button';
    user.dataset.startUser = '';
    user.append(desktopIcon('user', 28), h('span', '', this.options.userName));
    const userMenu = h('div', 'desk-start-menu');
    userMenu.hidden = true;
    userMenu.setAttribute('role', 'menu');
    const powerMenu = h('div', 'desk-start-menu is-power');
    powerMenu.hidden = true;
    powerMenu.setAttribute('role', 'menu');
    const actions = this.options.powerActions ?? ['lock', 'sign-out', 'shutdown'];
    const item = (action: PowerAction, label: string) => {
      const button = h('button', 'desk-start-menu-item', label);
      button.type = 'button';
      button.setAttribute('role', 'menuitem');
      button.dataset.power = action;
      button.addEventListener('click', () => { this.toggleStart(false); this.options.onPower?.(action, this); });
      return button;
    };
    if (actions.includes('lock')) userMenu.append(item('lock', 'ロック'));
    if (actions.includes('sign-out')) userMenu.append(item('sign-out', 'サインアウト'));
    if (actions.includes('shutdown')) powerMenu.append(item('shutdown', 'シャットダウン'));
    if (actions.includes('restart')) powerMenu.append(item('restart', '再起動'));
    user.addEventListener('click', () => { powerMenu.hidden = true; userMenu.hidden = !userMenu.hidden; userMenu.querySelector('button')?.focus(); });
    const power = h('button', 'desk-start-power');
    power.type = 'button';
    power.setAttribute('aria-label', '電源');
    power.dataset.startPower = '';
    power.append(desktopIcon('power', 20));
    power.addEventListener('click', () => { userMenu.hidden = true; powerMenu.hidden = !powerMenu.hidden; powerMenu.querySelector('button')?.focus(); });
    footer.append(user, userMenu, power, powerMenu);
    this.startMenu.replaceChildren(search, h('p', 'desk-start-heading', 'ピン留め済み'), grid, footer);
    this.startMenu.hidden = false;
    search.focus({ preventScroll: true });
  }
}

/** パスワード入力欄。ブラウザのパスワード管理に保存されないようにする（ゲーム内の架空の値だけを扱う）。 */
export function gamePasswordInput(label: string): { field: HTMLLabelElement; input: HTMLInputElement } {
  const field = h('label', 'desk-field');
  field.append(h('span', 'desk-field-label', label));
  const input = h('input', 'desk-input');
  input.type = 'password';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('autocapitalize', 'none');
  input.setAttribute('data-1p-ignore', '');
  input.setAttribute('data-lpignore', 'true');
  input.maxLength = 64;
  field.append(input);
  return { field, input };
}

export function textInput(label: string, value = '', type = 'text'): { field: HTMLLabelElement; input: HTMLInputElement } {
  const field = h('label', 'desk-field');
  field.append(h('span', 'desk-field-label', label));
  const input = h('input', 'desk-input');
  input.type = type;
  input.value = value;
  input.autocomplete = 'off';
  input.spellcheck = false;
  field.append(input);
  return { field, input };
}
