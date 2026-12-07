/**
 * 高校以降のセキュリティの出来事を、スマホやパソコンのアプリ画面の中で操作して選ぶ（試遊の指摘：
 * 高校以降は選択肢を選ぶだけでつまらない。中学のように画面の操作で選びたい）。
 * イベントが提示する選択肢に沿って表示し、保存・採点は各イベントの定義へ任せる。
 */
import type { PendingLifeChoice } from '../../events/director';
import type { RenderLifeChoiceContent } from '../../ui/life-event-panel';
import { LATER_GAME_PURCHASE_LINES } from '../../data/later-game';
import { LATER_REFUND_AFTERMATH_ID } from './later-refund-call';
import './app-screens.css';

type AppKind = 'sms' | 'settings' | 'sns' | 'pc' | 'mail' | 'bank' | 'call' | 'chat' | 'docs';

interface AppScreen {
  app: AppKind;
  /** アプリの見出し（差出人・発信者・画面名）。 */
  title: string;
  /** 画面に表示される内容。 */
  body: readonly string[];
  /** 選択肢 id → 画面上のボタンの文言。省略した選択肢は元の文言を使う。 */
  actions?: Readonly<Record<string, string>>;
  /** 警告など、目立たせる行。 */
  alert?: string;
}

const APP_LABELS: Readonly<Record<AppKind, string>> = {
  sms: 'メッセージ', settings: '設定', sns: 'ひよこSNS', pc: 'パソコン', mail: 'メール', bank: '銀行アプリ', call: '着信', chat: 'トーク', docs: '書類',
};

export const APP_SCREENS: Readonly<Record<string, AppScreen>> = {
  'story.hs.contact-spam': {
    app: 'sms', title: 'クラスの友達', body: ['ねえ、そっちの番号から「当選しました！ここから受け取って」ってSMSが来たんだけど……。', 'ほかの子にも届いてるみたい。'],
    alert: '送信済み：あなたが送った覚えのないメッセージが 12 件',
    actions: { ignore: '「送ってないよ」とだけ返信する', fix: '友達に注意を回し、SMSを送れるアプリの許可を確認する' },
  },
  'story.hs.phone-hijack': {
    app: 'settings', title: 'バッテリーとアプリ', body: ['電池の使用量：知らないアプリ「Cleaner Pro」が 48%', '最近、画面に広告が勝手に出る。'],
    alert: 'このアプリは端末の管理を許可されています',
    actions: { reset: '家族に連絡手段を伝えてから、初期化して更新する', keep: '使っていないアプリを閉じて様子を見る' },
  },
  'story.hs.photo-followup': {
    app: 'sns', title: '知らないアカウント', body: ['文化祭の写真を見たよ。名札と校門で学校が分かった。', '今度の土曜、駅前で会えない？'],
    actions: { ignore: '返信せず、様子を見る', consult: 'メッセージを保存して、担任と家族に見せる' },
  },
  'story.univ.secret-question': {
    app: 'sns', title: 'ログイン', body: ['パスワードが変更されています。', 'プロフィールには知らない人の投稿が並んでいる。'],
    alert: 'このアカウントは別の端末でログイン中です',
    actions: { abandon: '前のアカウントは放置して、新しく作り直す', recover: '「アカウントを取り戻す」から復旧を申し込み、友達には別の方法で知らせる' },
  },
  'story.univ.shared-pc-aftermath': {
    app: 'sns', title: '自分のアカウント', body: ['身に覚えのない投稿：「今日の講義つまらなすぎ（笑）」', 'いいね 23 件・コメント 5 件'],
    actions: { leave: '投稿は残して、知り合いにだけ事情を話す', fix: '投稿を消し、ログイン中の端末を確認してすべてログアウトする' },
  },
  'story.univ.pc-infected': {
    app: 'pc', title: 'あなたのファイルは暗号化されました', body: ['レポートや写真が開けない。', '「48時間以内に支払えば元に戻します」と表示されている。'],
    alert: 'お支払い：電子マネー 50,000円',
    actions: { pay: '表示に従って支払う', ask: '支払わずに、大学の情報窓口に相談する' },
  },
  'story.univ.phishing': {
    app: 'mail', title: 'カード会社 サポート <support@card-security-check.example>',
    body: ['【重要】カードの利用を停止しました', '24時間以内に下のリンクから、カード番号と暗証番号を入力して本人確認をしてください。'],
    alert: 'リンク先：https://card-security-check.example/login',
    actions: { link: 'メールのリンクを開いて入力する', official: 'カードの裏面の番号や公式アプリで確かめる', ignore: '今は開かずに置いておく', inspect: 'もう少し確かめてから決める' },
  },
  'story.work.account-frozen': {
    app: 'bank', title: '取引の確認のお願い', body: ['お客様の口座が、詐欺に使われた疑いで一時停止されています。', '取引の経緯について確認させてください。'],
    actions: { deny: '「取引はしていません」とだけ答える', explain: '口座を送ったときのやり取りをまとめて、担当窓口に渡す' },
  },
  'story.work.account-takeover': {
    app: 'mail', title: '情報システム部', body: ['あなたのアカウントに、深夜に海外からのログインがありました。', '心当たりがなければ、すぐに対応してください。'],
    alert: 'ログイン元：不明な国・午前 3:12',
    actions: { report: '情報システム部に連絡し、状況を伝えながらパスワードを変える', hide: '自分で調べてから報告することにし、先にパスワードだけ変える' },
  },
  'story.work.bank-fraud': {
    app: 'bank', title: '入出金明細', body: ['身に覚えのない振込：−400,000円', '振込先：知らない名義の口座'],
    alert: '不正な取引の可能性があります',
    actions: { leave: '先に家計の記録と照らし合わせる', report: 'すぐに銀行に取引の停止を頼み、記録も確かめる',
      'leave-post-school': '先に家計の記録と照らし合わせる', 'report-post-school': 'すぐに銀行に取引の停止を頼み、記録も確かめる' },
  },
  'story.work.invoice-aftermath': {
    app: 'mail', title: '取引先', body: ['先日の請求の件ですが、まだ入金が確認できていません。', '振込先の変更はお願いしていないのですが……？'],
    actions: { hide: '自分で経緯をまとめてから報告する', report: '分かっていることをすぐ上司に伝え、送金先を調べる' },
  },
  'story.later.child-game': {
    app: 'bank', title: 'カードのご利用明細', body: [...LATER_GAME_PURCHASE_LINES, '家のスマホで、子どもが追加購入していた。購入ごとの保護者の承認：オフ'],
    actions: { scold: '購入の承認はオフのまま、端末を預かる', rules: '子ども用のアカウントを管理し、購入前の承認をオンにする',
      'pause-device': '購入の承認はオフのまま、端末を預かる', 'configure-approval': '子ども用のアカウントを管理し、購入前の承認をオンにする',
      review: '購入履歴をもう一度確かめる' },
  },
  'story.later.nephew-game': {
    app: 'bank', title: 'カードのご利用明細', body: [...LATER_GAME_PURCHASE_LINES, '譲ったスマホで、甥が追加購入していた。自分のカード：登録あり／購入前の承認：オフ'],
    actions: { pay: 'カードは登録したまま、次から連絡してもらう', settings: 'カードの登録を外し、購入前の承認をオンにする',
      'leave-card': 'カードは登録したまま、次から連絡してもらう', 'remove-card': 'カードの登録を外し、購入前の承認をオンにする',
      review: '購入履歴をもう一度確かめる' },
  },
  'story.later.refund-call': {
    app: 'call', title: '市の担当者を名乗る相手からの電話', body: ['着信メモ：「医療費の還付金がありますが、手続きの期限が今日までです。」', '「近くのATMに行ってください。携帯電話で操作を案内します。」'],
    actions: { atm: '電話の案内どおりATMの操作を進める', family: '電話を切り、自分で調べた市の公式窓口に確認する',
      'atm-transfer': '電話の案内どおりATMの操作を進める', 'atm-unfunded': '電話の案内どおりATMの操作を進める',
      'check-contact': '電話を切り、市の公式窓口を自分で調べる', 'verify-contact': '確認した市の代表窓口へかけ直す',
      review: '身近な人に話すか、市の公式案内を調べてから考える' },
  },
  'story.later.refund-aftermath': {
    app: 'bank', title: '入出金明細', body: ['ATMの明細で、実際に送った金額と振込先を確認する。', '払い戻しを受けるはずが、知らない相手へ送金していた。'],
    actions: { silent: '窓口には連絡せず、手元の記録だけ確かめる', police: '振込の記録を手元に、銀行と警察へすぐ連絡する',
      'report-now': '振込の記録を手元に、銀行と警察へすぐ連絡する' },
  },
  'story.later.training': {
    app: 'docs', title: 'セキュリティ研修のご案内', body: ['拾った USB メモリをつなぐ危険を題材に、部署で定期研修を行います。', '受講後は、自分の取扱い手順に直すべき点がないか確認します。'],
    actions: { learn: '取扱い手順を見直し、対策案を共有する', avoid: '研修は受け、自分の取扱い手順の見直しは保留する',
      'review-procedure': '取扱い手順を見直し、対策案を共有する', 'defer-review': '研修は受け、自分の取扱い手順の見直しは保留する' },
  },
};

/** A refund receipt reuses the event's stored debit instead of repeating a fixed amount. */
export function appScreenBody(event: PendingLifeChoice['event']): readonly string[] {
  const body = APP_SCREENS[event.id]?.body ?? [];
  const record = event.intro[0];
  return event.id === LATER_REFUND_AFTERMATH_ID && record
    ? [typeof record === 'string' ? record : record.text, ...body.slice(1)] : body;
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label: string, onClick: () => void, className = 'app-screen-action'): HTMLButtonElement {
  const node = element('button', className, label);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

function frame(screen: Pick<AppScreen, 'app' | 'title'>): { root: HTMLElement; content: HTMLElement } {
  const root = element('section', `app-screen app-screen--${screen.app}`);
  root.setAttribute('aria-label', `${APP_LABELS[screen.app]}：${screen.title}`);
  const bar = element('header', 'app-screen-bar');
  bar.append(element('span', 'app-screen-app', APP_LABELS[screen.app]), element('strong', 'app-screen-title', screen.title));
  const content = element('div', 'app-screen-content');
  root.append(bar, content);
  return { root, content };
}

/** 流出のお知らせ：新しいパスワードを実際に入力し、ほかのサービスも変えるかを選ぶ。 */
function renderPasswordChange(container: HTMLElement, pending: PendingLifeChoice, choose: (id: string) => void): void {
  const ids = new Set((pending.event.choices ?? []).map(choice => choice.id));
  const { root, content } = frame({ app: 'settings', title: 'ゲームステーション：アカウント設定' });
  content.append(element('p', 'app-screen-alert', '不正アクセスにより、パスワードが流出した可能性があります。'));
  const form = element('form', 'app-screen-form');
  const label = element('label', 'app-screen-field', '新しいパスワード（8文字以上）');
  const input = element('input', 'app-screen-input');
  input.type = 'password';
  input.autocomplete = 'new-password';
  // ゲームのキー操作に入力を奪われないようにする。
  input.addEventListener('keydown', event => event.stopPropagation());
  input.addEventListener('keyup', event => event.stopPropagation());
  label.append(input);
  const status = element('p', 'app-screen-status');
  status.setAttribute('aria-live', 'polite');
  const others = element('label', 'app-screen-check');
  const check = element('input', '');
  check.type = 'checkbox';
  others.append(check, document.createTextNode(' 同じパスワードを使っている、ほかのサービスも変更する'));
  const submit = element('button', 'app-screen-action app-screen-primary', 'パスワードを変更する');
  submit.type = 'submit';
  form.append(label, status, ...(ids.has('change') ? [others] : []), submit);
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (input.value.length < 8) { status.textContent = '8文字以上で入力してください。'; input.focus(); return; }
    if (/^(?:password|12345678|qwerty)/i.test(input.value)) { status.textContent = '推測されやすいパスワードです。別のものにしましょう。'; return; }
    choose(ids.has('change') && check.checked ? 'change' : ids.has('change-affected') ? 'change-affected' : 'change');
  });
  content.append(form, button('今は変えずに閉じる', () => choose('ignore'), 'app-screen-action app-screen-secondary'));
  container.replaceChildren(root);
}

/** アプリ画面がある出来事なら、選択欄をその画面に置き換える。 */
export const renderAppChoiceContent: RenderLifeChoiceContent = (container, pending, choose) => {
  if (pending.event.id === 'story.hs.leak-notice' && pending.event.choices?.some(choice => choice.id === 'ignore')) {
    renderPasswordChange(container, pending, choose);
    return true;
  }
  const screen = APP_SCREENS[pending.event.id];
  const choices = pending.event.choices ?? [];
  if (!screen || !choices.length) return false;
  const { root, content } = frame(screen);
  for (const line of appScreenBody(pending.event)) content.append(element('p', 'app-screen-line', line));
  if (screen.alert) content.append(element('p', 'app-screen-alert', screen.alert));
  const actions = element('div', 'app-screen-actions');
  for (const choice of choices) {
    const action = button(screen.actions?.[choice.id] ?? choice.label, () => choose(choice.id));
    action.dataset.choiceId = choice.id;
    actions.append(action);
  }
  content.append(actions);
  container.replaceChildren(root);
  return true;
};
