import type { PhoneModel } from '../phone/model';
import { copyGameMailAddress } from './phone-mail-clipboard';
import type { MailFilter, MailFolder, MailLink } from '../phone/mail/types';
import { personalize } from '../core/player-name';

/** View-only mail data. The phone model owns the inbox, read state and persistence. */
export interface MailView {
  id: string;
  from: string;
  fromAddress: string;
  to: string;
  subject: string;
  body: string;
  links: readonly MailLink[];
  time: string;
  unread: boolean;
  folder?: MailFolder;
  starred?: true;
  authentication?: 'pass' | 'fail';
  /** Data-side mark for a legitimate notice. Only these offer "配信停止". */
  newsletter?: true;
  dateTime?: string;
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = personalize(text);
  return node;
};

const subjectText = (mail: MailView) => mail.subject || '（件名なし）';

type MailTab = MailFolder | 'starred' | 'unread' | 'all';
const tabNames: Record<MailTab, string> = { inbox: '受信トレイ', starred: 'スター付き', unread: '未読', archive: 'アーカイブ', spam: '迷惑メール', trash: 'ゴミ箱', all: 'すべてのメール' };
const fieldNames: Record<MailFilter['field'], string> = { sender: '差出人', subject: '件名', domain: 'ドメイン', address: 'メールアドレス（完全一致）' };
const filterFolders = ['archive', 'spam', 'trash'] as const;
const states = new WeakMap<PhoneModel, { tab: MailTab; query: string; settings: boolean }>();
// Authentication mail remains reachable even if a previous filter moved it.
export function prepareMailView(model: PhoneModel, all = false): void {
  states.set(model, { tab: all ? 'all' : 'inbox', query: '', settings: false });
}
function action(label: string, click: () => void, cls = 'phone-mail-action'): HTMLButtonElement {
  const button = make('button', cls, label);
  button.type = 'button'; button.addEventListener('click', click);
  return button;
}
function choices<T extends string>(label: string, values: readonly T[], names: Record<T, string>, selected: T): HTMLSelectElement {
  const select = make('select', 'phone-mail-select');
  select.setAttribute('aria-label', label);
  for (const value of values) {
    const option = make('option', '', names[value]); option.value = value; select.append(option);
  }
  select.value = selected; return select;
}
/** Short result of 配信停止, kept across the redraw the change triggers. */
const unsubscribeNotices = new WeakMap<PhoneModel, { id: string; text: string }>();
function starButton(mail: MailView, model: PhoneModel): HTMLButtonElement {
  const button = action(mail.starred ? '★' : '☆', () => model.toggleMailStar(mail.id), 'phone-mail-star');
  button.dataset.mailStar = mail.id; button.setAttribute('aria-pressed', String(!!mail.starred));
  button.setAttribute('aria-label', mail.starred ? 'スターを外す' : 'スターを付ける');
  return button;
}
function renderFilters(model: PhoneModel): HTMLElement {
  const section = make('section', 'phone-mail-filter-panel');
  section.append(make('h2', '', '受信設定'), make('p', '', '条件に一致する今後のメールを、指定したフォルダに移動します。上から順に適用します。'));
  const notice = action(model.mailNotifications ? '通知：オン' : '通知：オフ', () => model.setMailNotifications(!model.mailNotifications));
  notice.setAttribute('aria-pressed', String(model.mailNotifications)); section.append(notice);
  if (model.mailUnsubscribed.length) {
    const stopped = make('div', 'phone-mail-unsubscribed');
    stopped.dataset.mailUnsubscribed = '';
    stopped.append(make('h3', '', '配信を停止中の送信元'));
    for (const address of model.mailUnsubscribed) {
      const row = make('div', 'phone-mail-filter-row');
      row.append(make('p', '', address), action('再開', () => model.resumeMail(address)));
      stopped.append(row);
    }
    section.append(stopped);
  }
  const form = make('form', 'phone-mail-filter-form');
  let editing: number | null = null;
  const field = choices('条件', ['sender','subject','domain','address'] as const, fieldNames, 'sender');
  const value = make('input', 'phone-mail-input'); value.placeholder = '条件の文字列'; value.maxLength = 72; value.required = true;
  value.setAttribute('aria-label', '条件の文字列');
  const folder = choices('移動先', filterFolders, tabNames, 'spam');
  const save = make('button', 'phone-mail-action', 'フィルターを追加'); save.type = 'submit';
  const status = make('p', 'phone-mail-copy-status'); status.setAttribute('role', 'status');
  const cancel = action('編集をキャンセル', () => {
    editing = null; form.reset(); save.textContent = 'フィルターを追加'; cancel.hidden = true;
  });
  cancel.hidden = true;
  form.append(field, value, folder, save, cancel, status);
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!model.setMailFilter(editing, { field: field.value as MailFilter['field'], value: value.value, folder: folder.value as MailFilter['folder'] })) {
      status.textContent = '条件またはフィルターの件数を確認してください。';
    }
  });
  model.mailFilters.forEach((filter, index) => {
    const row = make('div', 'phone-mail-filter-row');
    const label = make('p', '', fieldNames[filter.field] + '：' + filter.value + ' → ' + tabNames[filter.folder]);
    const edit = action('編集', () => {
      editing = index; field.value = filter.field; value.value = filter.value; folder.value = filter.folder;
      save.textContent = '変更を保存'; cancel.hidden = false; value.focus();
    });
    const remove = action(filter.field === 'address' && filter.folder === 'spam' ? 'ブロック解除' : '削除', () => model.removeMailFilter(index));
    row.append(label, edit, remove); section.append(row);
  });
  section.append(form);
  return section;
}

/** Inbox in the order a mail app reads: sender and time, subject, then a one-line preview. */
export function renderMailList(mails: readonly MailView[], open: (id: string) => void, model: PhoneModel): HTMLElement {
  const view = make('section', 'phone-mail-list');
  unsubscribeNotices.delete(model);
  const state = states.get(model) ?? { tab: 'inbox' as MailTab, query: '', settings: false };
  states.set(model, state);
  const title = make('h1', 'phone-mail-title', tabNames[state.tab]); view.append(title);
  const toolbar = make('div', 'phone-mail-toolbar');
  const tabs = choices('メールボックス', Object.keys(tabNames) as MailTab[], tabNames, state.tab);
  tabs.dataset.mailFolder = '';
  const search = make('input', 'phone-mail-input'); search.type = 'search'; search.placeholder = 'メールを検索';
  search.setAttribute('aria-label', 'メールを検索'); search.value = state.query; search.dataset.mailSearch = '';
  const settings = action('受信設定', () => {
    state.settings = !state.settings; filterPanel.hidden = !state.settings;
    settings.setAttribute('aria-expanded', String(state.settings));
  });
  settings.dataset.mailSettings = ''; settings.setAttribute('aria-expanded', String(state.settings));
  const filterPanel = renderFilters(model); filterPanel.hidden = !state.settings;
  toolbar.append(search, tabs, settings); view.append(toolbar, filterPanel);
  const account = make('div', 'phone-mail-account');
  const toggle = make('button', 'phone-mail-account-toggle', 'アカウント情報');
  toggle.type = 'button'; toggle.dataset.mailAccountOpen = ''; toggle.setAttribute('aria-expanded', 'false');
  const info = make('div', 'phone-mail-account-info');
  info.hidden = true;
  const ownAddress = make('p', 'phone-mail-own-address', model.gameMailAddress);
  ownAddress.dataset.mailOwnAddress = '';
  const card = make('div', 'phone-mail-account-card');
  const accountLabel = make('p', 'phone-mail-account-label', '自分のメールアドレス');
  card.append(accountLabel, ownAddress);
  const copy = make('button', 'social-button phone-mail-copy', 'メールアドレスをコピー');
  copy.type = 'button'; copy.dataset.mailAddressCopy = '';
  const status = make('p', 'phone-mail-copy-status');
  status.setAttribute('role', 'status');
  copy.addEventListener('click', async () => {
    const copied = await copyGameMailAddress(model);
    status.textContent = copied ? 'コピーしました' : 'ゲーム内にコピーしました。登録画面の「貼り付け」を使ってください。';
  });
  info.append(card, copy, status);
  toggle.addEventListener('click', () => {
    info.hidden = !info.hidden; toggle.setAttribute('aria-expanded', String(!info.hidden));
  });
  account.append(toggle, info); view.append(account);
  const rows = make('div', 'phone-mail-rows');
  const count = make('p', 'phone-mail-count');
  function redraw(): void {
    rows.replaceChildren();
    const query = state.query.trim().normalize('NFKC').toLowerCase();
    const visible = mails.filter(mail => {
      const folder = mail.folder ?? 'inbox';
      const matchesTab = state.tab === 'all' || (state.tab === 'starred' ? !!mail.starred && folder !== 'trash' :
        state.tab === 'unread' ? mail.unread && folder === 'inbox' : folder === state.tab);
      return matchesTab && (!query || [mail.from, mail.fromAddress, mail.subject, mail.body, mail.to].some(
        text => text.normalize('NFKC').toLowerCase().includes(query)));
    });
    if (!visible.length) rows.append(make('p', 'phone-mail-empty', 'メールはありません'));
    for (const mail of visible) {
      const wrapper = make('div', 'phone-mail-row-wrap');
      const button = make('button', `phone-mail-row${mail.unread ? ' is-unread' : ''}`);
      button.type = 'button'; button.dataset.mail = mail.id;
      button.setAttribute('aria-label', `${mail.unread ? '未読 ' : ''}${mail.from}　${subjectText(mail)}　${mail.time}`);
      const dot = make('span', 'phone-mail-dot'); dot.setAttribute('aria-hidden', 'true');
      const summary = make('span', 'phone-mail-summary');
      const head = make('span', 'phone-mail-head');
      head.append(make('strong', 'phone-mail-from', mail.from), make('time', 'phone-mail-time', mail.time));
      summary.append(head, make('span', 'phone-mail-subject', subjectText(mail)),
        make('span', 'phone-mail-preview', mail.body.replace(/\n/g, ' ')));
      if (state.tab === 'all' && mail.folder) summary.append(make('span','phone-mail-preview',tabNames[mail.folder]));
      button.append(dot, summary);
      button.addEventListener('click', () => open(mail.id));
      wrapper.append(button, starButton(mail, model)); rows.append(wrapper);
    }
    const unread = visible.filter(mail => mail.unread).length;
    count.textContent = `${visible.length}件のメール${unread ? `・未読${unread}件` : ''}`;
  }
  tabs.addEventListener('change', () => { state.tab = tabs.value as MailTab; title.textContent = tabNames[state.tab]; redraw(); });
  search.addEventListener('input', () => { state.query = search.value; redraw(); });
  redraw();
  view.append(rows, count);
  return view;
}

/** Show the real address first; the optional action opens it inside the game. */
function renderLink(link: MailLink, open?: (href: string) => void): HTMLElement {
  const item = make('div', 'phone-mail-link-item');
  const button = make('button', 'phone-mail-link', link.label); button.type = 'button';
  const target = make('p', 'phone-mail-link-href');
  target.append(make('span', 'phone-mail-link-href-label', '実際のリンク先'), make('span', 'phone-mail-link-href-url', link.href));
  if (open) {
    const navigate = make('button', 'phone-mail-open-web', 'Webで開く');
    navigate.type = 'button';
    navigate.addEventListener('click', () => open(link.href));
    target.append(navigate);
  }
  target.hidden = true;
  button.setAttribute('aria-expanded', 'false');
  button.addEventListener('click', () => {
    target.hidden = !target.hidden;
    button.setAttribute('aria-expanded', String(!target.hidden));
  });
  item.append(button, target);
  return item;
}

/** Local SVG icons: accessible names stay on their buttons. */
function mailIcon(label: string, path: string, click: () => void): HTMLButtonElement {
  const button = action('', click, 'phone-mail-icon');
  button.setAttribute('aria-label', label); button.title = label;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '1.7');
  svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const shape = document.createElementNS(svg.namespaceURI, 'path'); shape.setAttribute('d', path);
  svg.append(shape); button.append(svg); return button;
}

function detailActions(mail: MailView, model: PhoneModel): HTMLElement {
  const controls = make('div', 'phone-mail-detail-actions');
  const current = mail.folder ?? 'inbox';
  const move = (folder: MailFolder) => { if (model.setMailFolder(mail.id, folder)) model.back(); };
  controls.append(mailIcon('受信トレイへ戻る', 'M19 12H5m7-7-7 7 7 7', () => model.back()));
  controls.append(make('span', 'phone-mail-action-spacer'));
  if (current !== 'archive') controls.append(mailIcon('アーカイブ', 'M3 4h18v4H3z M5 8v12h14V8 M10 12h4', () => move('archive')));
  if (current !== 'trash') controls.append(mailIcon('ゴミ箱に移動', 'M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7', () => move('trash')));
  controls.append(mailIcon('未読にする', 'M3 6h18v13H3z M3 7l9 7 9-7', () => { model.markMailUnread(mail.id); model.back(); }));
  const menu = make('div', 'phone-mail-more');
  const more = mailIcon('その他の操作', 'M12 4h.01 M12 12h.01 M12 20h.01', () => {
    menu.hidden = !menu.hidden; more.setAttribute('aria-expanded', String(!menu.hidden));
  });
  more.classList.add('phone-mail-more-toggle');
  more.setAttribute('aria-expanded', 'false'); more.setAttribute('aria-controls', 'phone-mail-more-menu');
  menu.id = 'phone-mail-more-menu'; menu.hidden = true;
  if (current !== 'inbox') menu.append(action('受信トレイに戻す', () => move('inbox'), 'phone-mail-menu-item'));
  if (current !== 'spam') menu.append(action('迷惑メールを報告', () => move('spam'), 'phone-mail-menu-item'));
  if (mail.fromAddress) {
    const blocked = model.mailFilters.findIndex(rule => rule.field === 'address' && rule.folder === 'spam' && rule.value === mail.fromAddress.toLowerCase());
    menu.append(action(blocked >= 0 ? '送信者のブロックを解除' : '送信者をブロック', () => {
      if (blocked >= 0) model.removeMailFilter(blocked);
      else if (model.setMailFilter(null, { field: 'address', value: mail.fromAddress, folder: 'spam' })) move('spam');
    }, 'phone-mail-menu-item'));
  }
  if (mail.newsletter && mail.fromAddress && !model.mailUnsubscribed.includes(mail.fromAddress.toLowerCase())) {
    const item = action('配信停止', () => {
      // The change redraws the screen at once, so the notice has to be set first.
      unsubscribeNotices.set(model, { id: mail.id, text: `${mail.from}からのお知らせを停止しました` });
      if (!model.unsubscribeMail(mail.id)) unsubscribeNotices.delete(model);
    }, 'phone-mail-menu-item');
    item.dataset.mailUnsubscribe = '';
    menu.append(item);
  }
  controls.append(more, menu);
  controls.addEventListener('focusout', event => {
    if (event.relatedTarget instanceof Node && !controls.contains(event.relatedTarget)) {
      menu.hidden = true; more.setAttribute('aria-expanded', 'false');
    }
  });
  return controls;
}

export function renderMailDetail(mail: MailView, open?: (href: string) => void, model?: PhoneModel): HTMLElement {
  const view = make('article', 'phone-mail-detail'); view.dataset.mailDetail = mail.id;
  if (model) view.append(detailActions(mail, model));
  const header = make('header', 'phone-mail-detail-header');
  const subject = make('div', 'phone-mail-subject-row');
  subject.append(make('h1', 'phone-mail-detail-subject', subjectText(mail)));
  if (model) subject.append(starButton(mail, model));
  header.append(subject);
  const sender = make('div', 'phone-mail-sender');
  const avatar = make('span', 'phone-mail-avatar', [...mail.from][0] ?? ''); avatar.setAttribute('aria-hidden', 'true');
  const info = make('div', 'phone-mail-sender-info');
  const top = make('div', 'phone-mail-detail-meta');
  const details = make('button', 'phone-mail-sender-toggle');
  details.type = 'button';
  details.setAttribute('aria-label', `${mail.from}の差出人アドレス`);
  details.setAttribute('aria-expanded', 'false');
  const panel = make('div', 'phone-mail-sender-panel'); panel.id = 'phone-mail-sender-address'; panel.hidden = true;
  details.setAttribute('aria-controls', panel.id);
  const address = make('p', 'phone-mail-detail-address', mail.fromAddress || 'アドレスの記録なし');
  panel.append(make('p', 'phone-mail-sender-label', '差出人'), address,
    make('p', 'phone-mail-sender-label', '宛先'),
    make('p', 'phone-mail-recipient-address', mail.to || model?.gameMailAddress || '自分'),
    make('p', 'phone-mail-detail-auth', '送信元認証：' + (mail.authentication === 'pass' ? '成功' : mail.authentication === 'fail' ? '失敗' : '不明')),
    make('p', 'phone-mail-auth-note', '認証結果だけではメールの安全性は判断できません。'));
  const identity = make('span', 'phone-mail-sender-identity');
  identity.append(make('strong', 'phone-mail-detail-from', mail.from), make('span', 'phone-mail-detail-to', `宛先：${mail.to || '自分'}`));
  details.append(identity);
  details.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    details.setAttribute('aria-expanded', String(!panel.hidden));
  });
  top.append(details, make('time', 'phone-mail-time', mail.dateTime ?? mail.time));
  info.append(top);
  sender.append(avatar, info);
  header.append(sender, panel);
  const body = make('div', 'phone-mail-body');
  for (const paragraph of mail.body.split('\n')) body.append(make('p', '', paragraph));
  for (const link of mail.links) body.append(renderLink(link, open));
  const notice = model && unsubscribeNotices.get(model);
  if (notice?.id === mail.id) {
    const status = make('p', 'phone-mail-copy-status', notice.text);
    status.setAttribute('role', 'status'); status.dataset.mailUnsubscribeStatus = '';
    view.append(header, status, body);
  } else view.append(header, body);
  return view;
}
