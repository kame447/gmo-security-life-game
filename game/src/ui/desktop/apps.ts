/** パソコン画面の標準アプリ（メール・エクスプローラー・メモ帳・ファイル名を指定して実行）。 */
import { deskButton, h, textInput, type Desktop, type DesktopAppDef } from './desktop';
import { desktopIcon, type DesktopIconId } from './icons';
import './apps.css';

/* ---------- メール ---------- */

export interface DeskMail {
  id: string;
  folder?: string;
  from: string;
  address: string;
  to?: string;
  subject: string;
  date: string;
  body: readonly string[];
  /** 本文中のリンク。見た目の文字と行き先（href）を分けて持つ。 */
  links?: readonly { label: string; href: string }[];
  attachments?: readonly { name: string; icon: DesktopIconId; open?(): void }[];
  read?: boolean;
  /** 本文の下に追加する操作（返信・転送など）。 */
  actions?: readonly { label: string; run(): void; primary?: boolean; id?: string }[];
}

export interface MailOptions {
  id?: string;
  account: string;
  folders?: readonly string[];
  messages(): readonly DeskMail[];
  onOpen?(mail: DeskMail): void;
  onLink?(href: string, mail: DeskMail): void;
}

export function mailApp(options: MailOptions): DesktopAppDef & { refresh(): void } {
  let redraw: (() => void) | undefined;
  return {
    id: options.id ?? 'mail', name: 'メール', icon: 'mail', singleton: true, width: 820, height: 470,
    refresh: () => redraw?.(),
    render(ctx) {
      const root = h('div', 'mail-app');
      const folders = h('nav', 'mail-folders');
      folders.setAttribute('aria-label', 'フォルダー');
      const list = h('div', 'mail-list');
      list.setAttribute('aria-label', 'メールの一覧');
      const reader = h('article', 'mail-read');
      root.append(folders, list, reader);
      const names = options.folders ?? ['受信トレイ', '送信済み', '迷惑メール'];
      let folder = names[0];
      let selected: string | undefined;
      const draw = () => {
        const all = options.messages();
        folders.replaceChildren(h('p', 'web-muted', options.account), ...names.map(name => {
          const count = all.filter(mail => (mail.folder ?? names[0]) === name && !mail.read).length;
          const button = deskButton(count ? `${name}（${count}）` : name, () => { folder = name; selected = undefined; draw(); });
          button.setAttribute('aria-pressed', String(name === folder));
          return button;
        }));
        const shown = all.filter(mail => (mail.folder ?? names[0]) === folder);
        list.replaceChildren(...(shown.length ? shown.map(mail => {
          const item = h('button', `mail-item${mail.read ? '' : ' is-unread'}`);
          item.type = 'button';
          item.dataset.mailId = mail.id;
          item.setAttribute('aria-pressed', String(mail.id === selected));
          item.append(h('strong', '', mail.from), h('span', '', mail.subject), h('span', '', mail.date));
          item.addEventListener('click', () => { selected = mail.id; mail.read = true; options.onOpen?.(mail); draw(); reader.focus(); });
          return item;
        }) : [h('p', 'mail-empty', 'メールはありません')]));
        const mail = shown.find(item => item.id === selected);
        reader.tabIndex = -1;
        if (!mail) { reader.replaceChildren(h('p', 'mail-empty', '読むメールを選んでください')); return; }
        const from = h('div', 'mail-from');
        // 差出人は表示名とアドレスの両方を出す（表示名だけでは本物か分からない）。
        from.append(h('strong', '', mail.from), h('span', 'mail-from-address', `<${mail.address}>`),
          h('span', 'web-muted', `宛先：${mail.to ?? options.account}　${mail.date}`));
        const body = mail.body.map(line => h('p', '', line));
        const links = (mail.links ?? []).map(link => {
          const a = h('a', 'web-link', link.label);
          a.href = '#';
          a.dataset.href = link.href;
          a.title = link.href;
          a.addEventListener('click', event => { event.preventDefault(); options.onLink?.(link.href, mail); });
          return a;
        });
        const attachments = (mail.attachments ?? []).map(file => {
          const button = h('button', 'mail-attachment');
          button.type = 'button';
          button.append(desktopIcon(file.icon, 18), h('span', '', file.name));
          button.addEventListener('click', () => file.open?.());
          return button;
        });
        const actions = h('div', 'desk-dialog-actions');
        actions.style.background = 'transparent';
        actions.style.border = '0';
        actions.style.justifyContent = 'flex-start';
        actions.style.padding = '0';
        for (const action of mail.actions ?? []) {
          const button = deskButton(action.label, action.run, action.primary ? 'desk-btn is-primary' : 'desk-btn');
          if (action.id) button.dataset.mailAction = action.id;
          actions.append(button);
        }
        const linkStatus = h('p', 'web-muted');
        linkStatus.textContent = links.length ? 'リンクにマウスを乗せるか長押しすると、本当の行き先が表示されます。' : '';
        reader.replaceChildren(h('h2', '', mail.subject), from, ...body, ...links, ...attachments, linkStatus, actions);
      };
      redraw = draw;
      ctx.window.onClose(() => { redraw = undefined; });
      draw();
      return root;
    },
  };
}

/* ---------- エクスプローラー ---------- */

export interface DeskFile {
  name: string;
  icon: DesktopIconId;
  kind: string;
  modified: string;
  size: string;
  open?(): void;
  /** 選んだときに詳細欄に出す操作。 */
  actions?: readonly { label: string; run(): void; id?: string }[];
  note?: string;
}

export interface DeskFolder {
  id: string;
  name: string;
  icon: DesktopIconId;
  path: string;
  files(): readonly DeskFile[];
}

export function filesApp(options: { id?: string; folders(): readonly DeskFolder[]; start?: string }): DesktopAppDef & { refresh(): void; show(folderId: string): void } {
  let redraw: (() => void) | undefined;
  let current = options.start;
  return {
    id: options.id ?? 'files', name: 'エクスプローラー', icon: 'explorer', singleton: true, width: 760, height: 440,
    refresh: () => redraw?.(),
    show: id => { current = id; redraw?.(); },
    render(ctx) {
      const root = h('div', 'files-app');
      const toolbar = h('div', 'files-toolbar');
      const path = h('div', 'files-path');
      toolbar.append(desktopIcon('explorer', 16), path);
      const main = h('div', 'files-main');
      const tree = h('nav', 'files-tree');
      tree.setAttribute('aria-label', 'フォルダー');
      const list = h('div', 'files-list');
      main.append(tree, list);
      const detail = h('div', 'files-detail');
      detail.setAttribute('role', 'status');
      root.append(toolbar, main, detail);
      let selected: string | undefined;
      const draw = () => {
        const folders = options.folders();
        const folder = folders.find(item => item.id === current) ?? folders[0];
        if (!folder) return;
        current = folder.id;
        path.textContent = folder.path;
        ctx.window.setTitle(`${folder.name} - エクスプローラー`);
        tree.replaceChildren(...folders.map(item => {
          const button = h('button');
          button.type = 'button';
          button.dataset.folder = item.id;
          button.setAttribute('aria-pressed', String(item.id === folder.id));
          button.append(desktopIcon(item.icon, 16), h('span', '', item.name));
          button.addEventListener('click', () => { current = item.id; selected = undefined; draw(); });
          return button;
        }));
        const head = h('div', 'files-row is-head');
        head.append(h('span', '', '名前'), h('span', '', '更新日時'), h('span', '', '種類'), h('span', '', 'サイズ'));
        const files = folder.files();
        list.replaceChildren(head, ...files.map(file => {
          const row = h('button', 'files-row');
          row.type = 'button';
          row.dataset.file = file.name;
          row.setAttribute('aria-pressed', String(file.name === selected));
          const name = h('span', 'files-name');
          name.append(desktopIcon(file.icon, 18), h('span', '', file.name));
          row.append(name, h('span', '', file.modified), h('span', '', file.kind), h('span', '', file.size));
          row.addEventListener('click', () => {
            if (selected === file.name && file.open) { file.open(); return; }
            selected = file.name; draw();
          });
          row.addEventListener('dblclick', () => file.open?.());
          row.addEventListener('keydown', event => { if (event.code === 'Enter' && file.open) { event.preventDefault(); event.stopPropagation(); file.open(); } });
          return row;
        }), ...(files.length ? [] : [h('p', 'mail-empty', 'このフォルダーは空です。')]));
        const file = files.find(item => item.name === selected);
        if (!file) { detail.replaceChildren(h('p', 'web-muted', `${files.length} 個の項目`)); return; }
        detail.replaceChildren(h('p', '', file.note ?? `${file.name}　${file.kind}　${file.modified}`),
          ...(file.open ? [deskButton('開く', () => file.open?.())] : []),
          ...(file.actions ?? []).map(action => {
            const button = deskButton(action.label, action.run);
            if (action.id) button.dataset.fileAction = action.id;
            return button;
          }));
        list.querySelector<HTMLElement>(`[aria-pressed="true"]`)?.focus({ preventScroll: true });
      };
      redraw = draw;
      ctx.window.onClose(() => { redraw = undefined; });
      draw();
      return root;
    },
  };
}

/* ---------- 文書・メモを表示するだけのアプリ ---------- */

export function openDocument(desktop: Desktop, title: string, icon: DesktopIconId, lines: readonly string[], mono = false, heading?: string): void {
  const id = `doc-${title}`;
  if (!desktop.app(id)) desktop.registerApp({ id, name: title, icon, hidden: true, singleton: true, width: 560, height: 380,
    render: () => {
      const view = h('div', `doc-view${mono ? ' is-mono' : ''}`);
      if (heading) view.append(h('h1', '', heading));
      view.append(...lines.map(line => h('p', '', line)));
      return view;
    } });
  desktop.open(id);
}

/* ---------- ファイル名を指定して実行 ---------- */

export function openRunDialog(desktop: Desktop, options: { initial?: string; onRun(command: string): void }): void {
  desktop.dialog('ファイル名を指定して実行', 'run', close => {
    const body = h('div');
    const inner = h('div', 'desk-dialog-body');
    inner.append(h('p', '', '実行するプログラム名、または開くフォルダーやドキュメント名、インターネットリソース名を入力してください。'));
    const { field, input } = textInput('名前', options.initial ?? '');
    input.dataset.runCommand = '';
    input.style.fontFamily = 'Consolas, monospace';
    inner.append(field);
    const actions = h('div', 'desk-dialog-actions');
    const ok = deskButton('OK', () => { const command = input.value; close(); options.onRun(command); }, 'desk-btn is-primary');
    ok.dataset.runOk = '';
    actions.append(ok, deskButton('キャンセル', close));
    input.addEventListener('keydown', event => { if (event.code === 'Enter') { event.preventDefault(); event.stopPropagation(); ok.click(); } });
    body.append(inner, actions);
    setTimeout(() => input.focus(), 0);
    return body;
  });
}

/** 確認ダイアログ。 */
export function confirmDialog(desktop: Desktop, title: string, icon: DesktopIconId, lines: readonly string[],
  buttons: readonly { label: string; run?(): void; primary?: boolean; id?: string }[]): void {
  desktop.dialog(title, icon, close => {
    const body = h('div');
    const inner = h('div', 'desk-dialog-body');
    const row = h('div');
    row.style.display = 'flex';
    row.style.gap = '12px';
    row.append(desktopIcon(icon, 32));
    const text = h('div');
    text.style.display = 'grid';
    text.style.gap = '6px';
    text.append(...lines.map(line => h('p', '', line)));
    row.append(text);
    inner.append(row);
    const actions = h('div', 'desk-dialog-actions');
    for (const item of buttons) {
      const button = deskButton(item.label, () => { close(); item.run?.(); }, item.primary ? 'desk-btn is-primary' : 'desk-btn');
      if (item.id) button.dataset.dialogAction = item.id;
      actions.append(button);
    }
    body.append(inner, actions);
    return body;
  });
}
