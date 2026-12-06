/**
 * 高校以降のセキュリティの出来事を、スマホやパソコンのアプリ画面の中で操作して選ぶ（試遊の指摘：
 * 高校以降は選択肢を選ぶだけでつまらない。中学のように画面の操作で選びたい）。
 * 選択肢の id はそのままにし、見せ方だけをアプリの画面とボタンにする。保存や採点は変えない。
 */
import type { PendingLifeChoice } from '../../events/director';
import type { RenderLifeChoiceContent } from '../../ui/life-event-panel';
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
    app: 'bank', title: 'カードのご利用明細', body: ['ゲームストア：−3,000円 × 10件', '子どもが、知らないうちにゲームで課金していた。'],
    actions: { scold: '課金はさせず、しばらくゲームを休ませる', rules: '一緒にルールを決め、購入前に保護者の承認が要る設定をオンにする', review: '購入履歴をもう一度確かめる' },
  },
  'story.later.nephew-game': {
    app: 'bank', title: 'カードのご利用明細', body: ['ゲームストア：−6,000円 × 10件', '遊びに来た甥が、登録したままのカードで課金していた。'],
    actions: { pay: 'カードは登録したまま、次から連絡してもらう', settings: 'カードの登録を外し、購入前の承認をオンにする', review: '購入履歴をもう一度確かめる' },
  },
  'story.later.refund-call': {
    app: 'call', title: '非通知', body: ['「市役所の福祉課です。医療費の還付金がありますが、手続きの期限が今日までです。」', '「近くのATMに行って、携帯電話で操作を案内します。」'],
    alert: '通話中 03:41',
    actions: { atm: '言われたとおりATMへ向かう', family: '「いったん切ります」と伝え、家族と市の公式の窓口に確かめる', review: '家族に話すか、Webで窓口を調べてから考える' },
  },
  'story.later.refund-aftermath': {
    app: 'bank', title: '入出金明細', body: ['ATMからの振込：−300,000円', '振込先：知らない個人名義の口座'],
    actions: { silent: '誰にも言わず、記録だけ確かめる', police: '振込の記録を持って、銀行と警察にすぐ連絡する' },
  },
  'story.later.training': {
    app: 'docs', title: 'セキュリティ研修のご案内', body: ['以前の USB メモリの件をきっかけに、部署で再発防止の研修を行います。', '研修のあと、対策づくりの担当を募集します。'],
    actions: { learn: '作業時間を調整して、再発防止案をまとめる', avoid: '研修は受けるが、対策づくりには参加しない' },
  },
};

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
  for (const line of screen.body) content.append(element('p', 'app-screen-line', line));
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
