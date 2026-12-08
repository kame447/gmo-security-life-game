/** 出来事のスマホで使う標準アプリ（メール・ウェブ・トーク・着信）。 */
import { h, type GameGuide } from '../desktop/desktop';
import type { BrowserNav, WebPageDef } from '../desktop/browser';
import { normalizeUrl } from '../desktop/browser';
import '../desktop/apps.css';
import { handsetGlyph, hsButton, hsList, hsText, type Handset, type HandsetApp, type HandsetScreen } from './handset';

/* ---------- ウェブ ---------- */

/** アドレスバーには、日本語の検索語を読める形で出す。 */
export function displayUrl(url: string): string {
  try { return decodeURI(url); } catch { return url; }
}

export interface PhoneBrowserOptions {
  home: string;
  page(url: string): WebPageDef | undefined;
  searchUrl?(query: string): string;
  onNavigate?(url: string): void;
  /** そのページを表示している間の「やること」（なければ全体の「やること」のまま）。 */
  guide?(url: string): GameGuide | undefined;
}

/** 1つのタブだけのブラウザ。ページの定義はパソコンのブラウザと共通。 */
export class PhoneBrowser {
  private history: string[] = [];
  private index = -1;
  constructor(readonly options: PhoneBrowserOptions) {}
  get url(): string | undefined { return this.history[this.index]; }

  go(handset: Handset, url: string): void {
    this.history = this.history.slice(0, this.index + 1);
    this.history.push(url);
    this.index = this.history.length - 1;
    this.options.onNavigate?.(url);
    if (handset.currentApp !== 'web') handset.open('web');
    handset.replace(this.screen(handset));
  }

  back(handset: Handset): boolean {
    if (this.index <= 0) return false;
    this.index--;
    handset.replace(this.screen(handset));
    return true;
  }

  screen(handset: Handset): HandsetScreen {
    if (!this.url) { this.history = [this.options.home]; this.index = 0; }
    const url = this.url!;
    const page = this.options.page(url) ?? {
      title: 'ページを開けません', render: () => {
        const view = h('div', 'web-error');
        view.append(h('h1', '', 'ページを開けません'), h('p', '', 'アドレスを確認してください。'));
        return view;
      },
    };
    return {
      title: page.title,
      guide: this.options.guide?.(url),
      action: this.index > 0 ? { label: '前のページ', id: 'web-back', run: () => { this.back(handset); } } : undefined,
      build: () => {
        const root = h('div', 'hs-browser');
        const secure = url.startsWith('https://');
        const address = h('form', `hs-address${secure ? '' : ' is-insecure'}`);
        const input = h('input');
        input.value = displayUrl(url);
        input.setAttribute('aria-label', 'アドレス');
        input.dataset.phoneAddress = '';
        address.append(h('span', '', secure ? '🔒' : '⚠ 保護されていない通信'), input);
        address.addEventListener('submit', event => {
          event.preventDefault();
          const value = input.value.trim();
          if (!value) return;
          const isUrl = /^https?:\/\//i.test(value) || /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(value);
          this.go(handset, isUrl || !this.options.searchUrl ? normalizeUrl(value) : this.options.searchUrl(value));
        });
        const view = h('div', 'hs-browser-view');
        const nav: BrowserNav = {
          url,
          go: next => this.go(handset, next),
          openTab: next => this.go(handset, next),
          reload: () => handset.replace(this.screen(handset)),
          closeTab: () => handset.home(),
          link: (label, href, className = 'web-link') => {
            const a = h('a', className, label);
            a.href = '#';
            a.dataset.href = href;
            a.addEventListener('click', event => { event.preventDefault(); this.go(handset, href); });
            return a;
          },
        };
        view.append(page.render(nav));
        root.append(address, view);
        return root;
      },
    };
  }

  app(color = '#3b8eea'): HandsetApp {
    return { id: 'web', name: 'ウェブ', color, glyph: 'web', screen: handset => this.screen(handset) };
  }
}

/* ---------- メール ---------- */

export interface PhoneMail {
  id: string;
  from: string;
  address: string;
  subject: string;
  date: string;
  body: readonly string[];
  links?: readonly { label: string; href: string }[];
  read?: boolean;
}

/** リンクは押すと行き先を確認するシートが出る（長押しでURLを確かめる操作の代わり）。 */
export function phoneMailApp(options: {
  messages(): readonly PhoneMail[];
  onOpen?(mail: PhoneMail): void;
  onLink(href: string, mail: PhoneMail, handset: Handset): void;
  color?: string;
}): HandsetApp {
  const detail = (handset: Handset, mail: PhoneMail): HandsetScreen => ({
    title: mail.subject,
    build: () => {
      const root = h('div');
      const head = h('div', 'hs-mail-head');
      head.append(h('h2', '', mail.subject), h('span', 'hs-mail-from', mail.from), h('span', 'hs-mail-address', `<${mail.address}>`),
        h('span', 'hs-mail-address', mail.date));
      const body = h('div', 'hs-mail-body');
      body.append(...mail.body.map(line => h('p', '', line)));
      for (const link of mail.links ?? []) {
        const button = h('button', 'hs-link', link.label);
        button.type = 'button';
        button.dataset.mailLink = link.href;
        button.addEventListener('click', () => handset.showSheet(close => {
          const sheet = h('div');
          sheet.style.display = 'grid';
          sheet.style.gap = '8px';
          const open = hsButton('開く', () => { close(); options.onLink(link.href, mail, handset); });
          open.dataset.linkOpen = '';
          sheet.append(hsText('リンク先', 'is-muted'), hsText(link.href), open, hsButton('キャンセル', close, 'is-secondary'));
          return sheet;
        }));
        body.append(button);
      }
      root.append(head, body);
      return root;
    },
  });
  return {
    id: 'mail', name: 'メール', color: options.color ?? '#e06b5c', glyph: 'mail',
    badge: () => options.messages().filter(mail => !mail.read).length,
    screen: handset => ({
      title: '受信トレイ',
      build: () => hsList(options.messages().map(mail => ({
        id: mail.id, title: mail.from, detail: mail.subject, meta: mail.date, unread: !mail.read,
        run: () => { mail.read = true; options.onOpen?.(mail); handset.push(detail(handset, mail)); },
      }))),
    }),
  };
}

/* ---------- トーク ---------- */

export interface ChatMessage { from: 'me' | string; text: string; time?: string }
export interface ChatThread {
  id: string;
  name: string;
  messages: ChatMessage[];
  /** 送れる返事（押すと送信され、onSend が呼ばれる）。 */
  replies?(): readonly { id: string; label: string; text?: string; /** 送信せずに、このアプリを開く（次の行き先への誘導）。 */ openApp?: string }[];
  onSend?(replyId: string, handset: Handset): void;
  /** この会話を開いている間の「やること」。 */
  guide?(): GameGuide | undefined;
}

export function phoneChatApp(options: { threads(): readonly ChatThread[]; name?: string; color?: string }): HandsetApp {
  const thread = (handset: Handset, item: ChatThread): HandsetScreen => ({
    title: item.name,
    get guide() { return item.guide?.(); },
    build: () => {
      const root = h('div', 'hs-chat');
      const log = h('div', 'hs-chat-log');
      for (const message of item.messages) {
        const bubble = h('div', `hs-bubble${message.from === 'me' ? ' is-me' : ''}`);
        bubble.append(h('span', '', message.text));
        if (message.time) bubble.append(h('small', '', message.time));
        log.append(bubble);
      }
      const replies = h('div', 'hs-chat-replies');
      for (const reply of item.replies?.() ?? []) {
        const button = hsButton(reply.label, () => {
          if (reply.openApp) { handset.open(reply.openApp); return; }
          item.messages.push({ from: 'me', text: reply.text ?? reply.label });
          item.onSend?.(reply.id, handset);
          handset.refresh();
        }, 'is-secondary');
        button.dataset.chatReply = reply.id;
        replies.append(button);
      }
      replies.hidden = !replies.childElementCount;
      root.append(log, replies);
      setTimeout(() => { log.scrollTop = log.scrollHeight; }, 0);
      return root;
    },
  });
  return {
    id: 'chat', name: options.name ?? 'メッセージ', color: options.color ?? '#3aa876', glyph: 'chat',
    screen: handset => ({
      title: options.name ?? 'メッセージ',
      build: () => hsList(options.threads().map(item => ({
        id: item.id, title: item.name, detail: item.messages.at(-1)?.text ?? '',
        run: () => handset.push(thread(handset, item)),
      }))),
    }),
  };
}

/* ---------- 着信 ---------- */

/** 受話器のボタンと、その下の文字（アイコンだけでは何のボタンか分かりにくいので、文字も添える）。 */
function callButton(kind: 'is-accept' | 'is-decline', label: string, run: () => void): { root: HTMLElement; button: HTMLButtonElement } {
  const root = h('div', 'hs-call-option');
  const button = h('button', `hs-call-button ${kind}`);
  button.type = 'button';
  button.setAttribute('aria-label', label);
  button.append(handsetGlyph('phone', 28));
  button.addEventListener('click', run);
  const caption = h('span', 'hs-call-caption', label);
  caption.setAttribute('aria-hidden', 'true');
  caption.addEventListener('click', run);
  root.append(button, caption);
  return { root, button };
}

/** 着信画面。応答すると onAnswer（会話の画面を push する）。 */
export function incomingCall(handset: Handset, caller: { name: string; number: string; note?: string }, onAnswer: () => void, onDecline?: () => void): void {
  handset.push({
    title: '着信',
    guide: { goal: `${caller.name}から電話がかかってきた`, how: ['緑の「応答」で電話に出る。赤の「拒否」で切る'] },
    build: () => {
      const root = h('div', 'hs-call');
      const who = h('div');
      who.append(h('p', '', '着信中…'), h('h2', '', caller.name), h('p', '', caller.number));
      if (caller.note) who.append(h('p', '', caller.note));
      const actions = h('div', 'hs-call-actions');
      const decline = callButton('is-decline', '拒否', () => { handset.back(); onDecline?.(); });
      const accept = callButton('is-accept', '応答', onAnswer);
      accept.button.dataset.callAccept = '';
      actions.append(decline.root, accept.root);
      root.append(who, actions);
      return root;
    },
  }, 'call');
}

/** 自分からかける電話。「発信中…」のあと、相手が出ると connected の画面に変わる。 */
export function outgoingCall(handset: Handset, callee: { name: string; number: string }, connected: HandsetScreen, delayMs = 1400): void {
  handset.push({
    title: '発信中',
    guide: { goal: `${callee.name}に電話をかけている`, how: ['相手が出るまで待つ。やめるなら赤の「発信をやめる」'] },
    build: () => {
      const root = h('div', 'hs-call');
      const who = h('div');
      who.append(h('p', '', '発信中…'), h('h2', '', callee.name), h('p', '', callee.number));
      const actions = h('div', 'hs-call-actions');
      const end = callButton('is-decline', '発信をやめる', () => { window.clearTimeout(timer); handset.back(); });
      actions.append(end.root);
      root.append(who, actions);
      const timer = window.setTimeout(() => { if (root.isConnected) handset.replace(connected); }, delayMs);
      return root;
    },
  }, 'call');
}
