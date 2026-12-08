/**
 * 「おかしくなったスマホ」の操作画面。設定アプリ風の架空画面で、電池・アプリの権限・
 * バックアップ・更新を確かめ、家族に連絡手段を伝えてから初期化へ進む。実機の設定は変えない。
 * 結果の ID は従来の選択肢（keep / reset）のまま。見た目は app-screens.css を共用する。
 */
import type { RenderLifeChoiceContent } from '../../ui/life-event-panel';

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label: string, run: () => void, className = 'app-screen-action'): HTMLButtonElement {
  const node = element('button', className, label);
  node.type = 'button';
  node.addEventListener('click', run);
  return node;
}

/** 項目の切り替えは2列に並べ、PCの画面でも「使い続ける」まで一画面に収める。 */
function navRow(buttons: HTMLElement[]): HTMLElement {
  const row = element('div', 'app-screen-actions');
  row.style.cssText = 'flex-direction:row;flex-wrap:wrap';
  for (const item of buttons) item.style.cssText = 'flex:1 1 40%;min-height:40px;padding:4px 8px';
  row.append(...buttons);
  return row;
}

export const renderPhoneHijackScreen: RenderLifeChoiceContent = (container, pending, choose) => {
  const ids = new Set((pending.event.choices ?? []).map(choice => choice.id));
  if (!ids.has('keep') || !ids.has('reset')) return false;

  let closedApps = false;
  let backedUp = false;
  let toldFamily = false;
  const root = element('section', 'app-screen app-screen--settings');
  root.setAttribute('aria-label', '設定：スマホの状態');
  const bar = element('header', 'app-screen-bar');
  const title = element('strong', 'app-screen-title', 'スマホの状態');
  bar.append(element('span', 'app-screen-app', '設定'), title);
  const content = element('div', 'app-screen-content');
  root.append(bar, content);

  function show(heading: string, lines: string[], ...extra: HTMLElement[]): void {
    title.textContent = heading;
    const nav = [
      button('電池', battery), button('アプリの権限', permissions), button('バックアップ', backup),
      button('ソフトウェア更新', update), button('家族への連絡', family),
    ];
    const status = element('p', 'app-screen-status');
    status.setAttribute('aria-live', 'polite');
    const reset = button('端末を初期化して更新する', () => choose('reset'), 'app-screen-action app-screen-primary');
    reset.dataset.choiceId = 'reset';
    reset.disabled = !(backedUp && toldFamily);
    const keep = button('今のまま使い続ける', () => choose('keep'), 'app-screen-action app-screen-secondary');
    keep.dataset.choiceId = 'keep';
    content.replaceChildren(...lines.map(line => element('p', 'app-screen-line', line)), ...extra, status,
      element('p', 'app-screen-line', `バックアップ：${backedUp ? '済' : '未'}　家族への連絡：${toldFamily ? '済' : '未'}`),
      navRow(nav), reset, keep);
    content.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }

  function home(): void {
    show('スマホの状態', ['スマホが熱くなり、電池がすぐ減る。', '見覚えのないアプリが一つ増えている。設定を確かめられる。']);
  }
  function battery(): void {
    show('電池', [`電池の使用量：「Cleaner Pro」が ${closedApps ? 31 : 48}%`, closedApps ? '閉じたあとも、広告は画面に出続けている。' : '最近、画面に広告が勝手に出る。'],
      button('使っていないアプリを閉じる', () => { closedApps = true; battery(); }));
  }
  function permissions(): void {
    show('アプリの権限：Cleaner Pro', ['端末の管理：許可', '連絡先：許可', '広告の表示：許可',
      '端末の管理を許可されているため、通常の操作では削除できない。']);
  }
  function backup(): void {
    show('バックアップ', [backedUp ? '写真 234 枚・連絡先 48 件：保存済み' : '写真 234 枚・連絡先 48 件：まだ保存していない'],
      ...(backedUp ? [] : [button('写真と連絡先を保存する', () => { backedUp = true; backup(); })]));
  }
  function update(): void {
    show('ソフトウェア更新', ['この端末の更新：未適用', '古いバージョンのままでは、勝手に動くアプリの問題が残ることがある。']);
  }
  function family(): void {
    show('家族への連絡', [toldFamily ? '母に連絡手段を送った：「しばらく電話が使えないから、家の電話か、お母さんのスマホで連絡して」' : '初期化している間は、スマホで連絡を受けられない。'],
      ...(toldFamily ? [] : [button('家族に連絡手段を伝える', () => { toldFamily = true; family(); })]));
  }

  container.replaceChildren(root);
  home();
  return true;
};
