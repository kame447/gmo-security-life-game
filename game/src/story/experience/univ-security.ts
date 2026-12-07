import { innerLine } from '../../events/dialog';
import { UNIV_CARD_REVIEW_MAIL_ID, UNIV_CARD_SEARCH, UNIV_CARD_STATUS } from '../../data/univ-card-mail';
import type { StoryChoiceDef, StoryEventDef } from '../score';
import type { ExperienceScene } from './scene';

export const UNIV_SECURITY = {
  phishing: 'story.univ.phishing',
  cardFraud: 'story.univ.card-fraud',
  sharedPc: 'story.univ.shared-pc',
  sharedPcAftermath: 'story.univ.shared-pc-aftermath',
  wifi: 'story.univ.free-wifi',
  captcha: 'story.univ.captcha',
  pcInfected: 'story.univ.pc-infected',
} as const;

function event(def: Omit<StoryEventDef, 'category' | 'trigger'>): StoryEventDef {
  return { ...def, category: 'security', trigger: { eventKey: def.id } };
}

export const UNIV_CARD_FIRST_DEBIT_YEN = 50_000;
export const UNIV_CARD_REFUND_YEN = 30_000;
export const UNIV_CARD_RESPONSE_MEMORY = '不正利用に気づいてすぐカード会社に連絡し、利用停止と調査を依頼した。';

export function univCardRefundLine(refundedYen: number): string {
  return refundedYen > 0
    ? `このケースでは調査後に${refundedYen.toLocaleString('ja-JP')}円が戻った。`
    : 'このケースでは返金はなかった。';
}

export const UNIV_CARD_OPENING = '新生活で作ったこもれびカードを、明日の日用品の買い足しに使う予定だ。そのカード会社を名乗る連絡が、スマホの受信トレイに届いている。';

export const UNIV_CARD_PHISHING: ExperienceScene = {
  trigger: { type: 'mail', target: UNIV_CARD_REVIEW_MAIL_ID },
  event: event({
    id: UNIV_SECURITY.phishing, title: 'カード会社からのメール', speaker: '自分',
    intro: [UNIV_CARD_OPENING],
    prompt: 'カードの利用について、どうする？',
    choices: [
      {
        id: 'ignore', label: '今は保留する',
        result: ['連絡は閉じた。次に使うときは、いつもの会員画面から直近の利用を確かめよう。'],
        score: { judgment: 'normal' },
      },
      {
        id: 'official', label: '会員画面やカード裏面の窓口で確かめる',
        result: [
          '会員画面には利用制限がなく、窓口からも本人確認は不要だと聞けた。',
          '差出人の名前やボタンの表示は同じでも、実際の行き先はいつもの入口と違っていた。',
        ],
        score: { judgment: 'safe' },
        memory: 'カードの利用確認メールが届き、普段使うアプリから状況を照会して見破った。',
      },
      {
        id: 'link', label: '届いた案内に沿って確認を済ませる',
        result: ['案内に沿ってカード情報を伝えたが、手続きの完了は確認できなかった。'],
        score: { judgment: 'risky', damage: true, moneyYen: -UNIV_CARD_FIRST_DEBIT_YEN },
        memory: 'カード会社を装ったメールの確認フォームへ情報を送信し、カードを不正利用された。',
      },
      {
        id: 'inspect', label: 'スマホでもう少し確かめる',
        result: [`差出人名と本文のリンクを押せば、実際のアドレスが分かる。ウェブで「${UNIV_CARD_SEARCH}」を検索して、会社の案内と照らし合わせてもよさそうだ。`],
        defer: true,
      },
    ],
  }),
};

export const UNIV_CARD_OFFICIAL_TRIGGER = { type: 'web', target: UNIV_CARD_STATUS } as const;

export const UNIV_CARD_FRAUD = event({
  id: UNIV_SECURITY.cardFraud, title: '身に覚えのない請求', speaker: '自分',
  intro: ['後日、カードの利用明細が届いた。メールの案内を使った翌日に、覚えのない5万円の買い物がある。'],
  prompt: '明細について、どうする？',
  choices: [
    {
      id: 'leave', label: '窓口への連絡を待ち、次の明細と照らし合わせる',
      result: ['まだ窓口には連絡しなかった。カードを止めなかったため、翌月も覚えのない5万円の買い物が見つかった。'],
      score: { response: false, moneyYen: -50_000 },
      memory: 'カードの明細の確認を優先して窓口への連絡を待ち、不正利用が続いてしまった。',
    },
    {
      id: 'call', label: 'カード裏面の窓口に利用停止と調査を相談する',
      result: ['利用を止めて覚えのない明細を伝え、調査を依頼した。警察にも相談した。'],
      score: { response: true, moneyYen: UNIV_CARD_REFUND_YEN },
      memory: UNIV_CARD_RESPONSE_MEMORY,
    },
  ],
});

export const UNIV_SHARED_PC_EXIT = {
  bothLeft: 'leave-both',
  mailLeft: 'leave-mail',
  snsLeft: 'leave-sns',
  bothSignedOut: 'sign-out-both',
} as const;

// Old saves used 'leave' when both sessions were kept open.
export const UNIV_SHARED_PC_SNS_EXPOSURE_CHOICES = [
  'leave', UNIV_SHARED_PC_EXIT.bothLeft, UNIV_SHARED_PC_EXIT.snsLeft,
] as const;

export function univSharedPcExitChoice(mailSignedIn: boolean, snsSignedIn: boolean) {
  if (mailSignedIn) return snsSignedIn ? UNIV_SHARED_PC_EXIT.bothLeft : UNIV_SHARED_PC_EXIT.mailLeft;
  return snsSignedIn ? UNIV_SHARED_PC_EXIT.snsLeft : UNIV_SHARED_PC_EXIT.bothSignedOut;
}

export const UNIV_SHARED_PC = event({
  id: UNIV_SECURITY.sharedPc, title: '共用のパソコン', speaker: '自分',
  intro: ['共用のパソコンで、メールとSNSを使ってから資料を印刷した。次に使う人が待っている。'],
  prompt: 'どうやって席を譲る？',
  choices: [
    {
      id: UNIV_SHARED_PC_EXIT.bothLeft, label: 'メールとSNSのログイン状態を残して席を譲る',
      result: ['ブラウザを閉じて席を譲った。メールとSNSの両方でログイン状態が端末に残っていた。'],
      score: { judgment: 'risky' },
      memory: '共用パソコンにメールとSNSのログイン状態を残したまま席を譲った。',
    },
    {
      id: UNIV_SHARED_PC_EXIT.mailLeft, label: 'SNSからログアウトして席を譲る',
      result: ['SNSのログイン状態は終了した。ブラウザを閉じた後も、メールにはログインしたままだった。'],
      score: { judgment: 'risky' },
      memory: '共用パソコンでSNSからログアウトしたが、メールのログイン状態が残った。',
    },
    {
      id: UNIV_SHARED_PC_EXIT.snsLeft, label: 'メールからログアウトして席を譲る',
      result: ['メールのログイン状態は終了した。ブラウザを閉じた後も、SNSにはログインしたままだった。'],
      score: { judgment: 'risky' },
      memory: '共用パソコンでメールからログアウトしたが、SNSのログイン状態が残った。',
    },
    {
      id: UNIV_SHARED_PC_EXIT.bothSignedOut, label: 'メールとSNSからログアウトして席を譲る',
      result: ['メールとSNSの両方からログアウトし、ブラウザを閉じた。この端末から両方のログイン状態が消えた。'],
      score: { judgment: 'safe' },
      memory: '共用パソコンでメールとSNSの両方からログアウトして席を譲った。',
    },
  ],
});

export const UNIV_LEGACY_SHARED_PC_CHOICES: readonly StoryChoiceDef[] = [
  {
    id: 'leave', label: 'ブラウザを閉じて、次の学生へ席を譲る',
    result: ['ブラウザを閉じて席を譲り、印刷物を持って教室へ向かった。',
      'この端末ではログイン状態を保存していたため、次に同じサイトを開くと自分のアカウントが表示された。'],
    score: { judgment: 'risky' },
    memory: '大学の共用パソコンでブラウザを閉じて席を譲ったが、保存されたログイン状態は残っていた。',
  },
  {
    id: 'logout', label: 'メールとSNSをログアウトして、席を譲る',
    result: ['メールとSNSをそれぞれログアウトし、ブラウザも閉じた。少し遅れて教室へ向かった。',
      '画面を閉じることと、サービス側でログインを終えることは別だった。'],
    score: { judgment: 'safe' },
    memory: '大学の共用パソコンでは、メールとSNSをログアウトしてから席を譲った。',
  },
];

export const UNIV_SHARED_PC_AFTERMATH = event({
  id: UNIV_SECURITY.sharedPcAftermath, title: '勝手な投稿', speaker: 'ハル',
  intro: ['翌日、ハルから連絡が来た。', 'きのう、SNSに覚えのない投稿が出ていたよ。念のため一緒に確かめようか？'],
  prompt: '心当たりのない投稿にどう対応する？',
  choices: [
    {
      id: 'leave', label: '投稿は残し、知り合いに事情を説明する',
      result: ['知り合いには自分の投稿ではないと話した。投稿は残り、事情を聞いていない人にも広がった。'],
      score: { response: false, damage: true, ties: -1 },
      memory: '共用パソコンでログインしたまま離れ、勝手に投稿された。放っておいて誤解された。',
    },
    {
      id: 'fix', label: '投稿とログイン中の端末を確認する',
      result: ['ハルが教えてくれた投稿を消し、設定でログイン中の端末を確かめてログアウトした。'],
      score: { response: true, damage: true },
      memory: '共用パソコンから勝手に投稿されたが、すぐ消して全端末をログアウトさせた。',
    },
  ],
});

export const UNIV_PC_INFECTED = event({
  id: UNIV_SECURITY.pcInfected, title: '開けなくなったファイル', speaker: '自分',
  intro: [
    '翌日、パソコンで作業の資料を開けなくなった。画面には「復元には5万円」と出ている。',
    '昨日の資料は共有の保存先にもある。使っている端末について、情報窓口に相談できる。',
  ],
  prompt: '開けない資料について、どうする？',
  choices: [
    {
      id: 'pay', label: '今のファイルを戻すため、表示された支払いを進める',
      result: ['払ったが、ファイルは戻らなかった。'],
      score: { response: false, moneyYen: -50_000 },
      memory: 'ウイルスに「払えば戻す」と言われて払ったが、何も戻らなかった。',
    },
    {
      id: 'ask', label: '情報窓口に相談し、昨日の資料を確認する',
      result: ['窓口に端末の状況を伝え、別の端末で昨日の資料を取り出せた。端末の初期化と、保存していたパスワードの変更を進めた。'],
      score: { response: true, growth: 1 },
      memory: 'ウイルスに感染したパソコンは、情報窓口に相談して立て直した。',
    },
  ],
});

export const UNIV_WIFI = event({
  id: UNIV_SECURITY.wifi, title: 'カフェの無料Wi-Fi', speaker: 'カフェのマスター',
  intro: ['いらっしゃい。Wi-Fiも使えるから、必要ならメニューボードの案内を見てね。', innerLine('飲み物を待つ間に、口座の残高を確認しておこうかな。')],
  prompt: 'どうやって口座の残高を確認する？',
  choices: [
    {
      id: 'login', label: '表示された残高照会を使う',
      result: [
        'Wi-Fiの案内から開いたページで残高照会を進めた。',
        'あとから画面を見直すと、接続名はお店の案内と違い、口座の案内は通信が暗号化されていなかった。',
      ],
      score: { judgment: 'risky' },
      memory: '鍵のない無料Wi-Fiで、http の銀行サイトにログインした。',
    },
    {
      id: 'mobile', label: '接続を切り、いつもの銀行アプリを開く',
      result: ['Wi-Fiを切り、いつものアプリから残高を照会した。店の接続先は、お店の掲示と見比べると確かめられる。'],
      score: { judgment: 'safe', growth: 1 },
      memory: '店のものではない無料Wi-Fiを見抜き、銀行は自分の回線で使った。',
    },
  ],
});
