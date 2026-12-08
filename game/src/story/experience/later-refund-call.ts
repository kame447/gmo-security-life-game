import type { StoryChoiceDef, StoryEventDef } from '../score';
import { LATER_CITY_CONTACT, LATER_REFUND_CALL_MAIL } from '../../data/later-refund-call';
import { innerLine, narrationLine, systemLine, type DialogLine } from '../../events/dialog';
import type { LifeState } from '../../events/life-state';
import type { ExperiencePosition } from './registry';
import type { ExperienceScene, ExperienceSignal } from './scene';

export const LATER_REFUND_CALL_ID = 'story.later.refund-call';
export const LATER_REFUND_AFTERMATH_ID = 'story.later.refund-aftermath';
export const LATER_REFUND_CONTACT_CHECK_ID = LATER_REFUND_CALL_ID + '.contact-check';
export const LATER_REFUND_TRANSFER_YEN = 'later.refund.transfer-yen';
const familyAdviceId = LATER_REFUND_CALL_ID + '.family';
const maxTransferYen = 300_000;

/** Preserve a page visit immediately, including when switching directly from web to mail. */
export function recordLaterRefundContactVisit(position: ExperiencePosition, life: LifeState, signal: ExperienceSignal): boolean {
  if (position.stageId !== 'later' || position.stepId !== LATER_REFUND_CALL_ID || signal.type !== 'web' ||
    signal.target !== LATER_CITY_CONTACT || life.experienced(LATER_REFUND_CONTACT_CHECK_ID)) return false;
  life.record(LATER_REFUND_CONTACT_CHECK_ID, null);
  return true;
}

export const LATER_REFUND_CONTACT_CHECK = {
  event: {
    id: LATER_REFUND_CONTACT_CHECK_ID, title: '役場の公式窓口を確かめる', category: 'security', speaker: '自分',
    trigger: { eventKey: LATER_REFUND_CONTACT_CHECK_ID },
    intro: [
      '役場の公式案内を開いて、代表窓口を確かめた。医療費の手続きは、この窓口から担当課につないでもらえる。',
      '還付金のためにATMを操作するよう案内することはない、と書かれている。着信の話と違う。',
      systemLine('メールの着信メモをもう一度開くと、確認した窓口へ連絡するか選べます。'),
    ],
  },
  trigger: { type: 'web', target: LATER_CITY_CONTACT },
} satisfies ExperienceScene;

export const LATER_REFUND_FAMILY = {
  event: {
    id: familyAdviceId, title: '母に着信のことを話す', category: 'security', speaker: '母',
    trigger: { eventKey: familyAdviceId },
    intro: [
      '電話を切って、確かめてからにしよう。前に届いた通知書にも正式な窓口が載っているよ。',
      'ウェブなら「役場」や「代表番号」で探せるね。相手が教えた番号ではなく、役場の公式案内を自分で確かめよう。',
    ],
  },
  trigger: { type: 'interact', eventKey: 'home.mother', areaIds: ['home-family-interior'] },
} satisfies ExperienceScene;

export const LATER_REFUND_FATHER = {
  event: {
    id: LATER_REFUND_CALL_ID + '.father', title: '父と着信を確かめる', category: 'security', speaker: '父',
    trigger: { eventKey: LATER_REFUND_CALL_ID + '.father' },
    intro: ['前にも役場から封筒が届いたな。棚に取ってある。私は通知書を出すから、役場の代表を探してくれるか。'],
  },
  trigger: { type: 'interact', eventKey: 'home.father', areaIds: ['home-family-interior'] },
} satisfies ExperienceScene;

export const LATER_REFUND_CALL = {
  event: {
    id: LATER_REFUND_CALL_ID, title: '還付金の電話', category: 'security', speaker: '着信メモ',
    trigger: { eventKey: LATER_REFUND_CALL_ID },
    intro: ['役場の担当者を名乗る人から、医療費の払い戻しについて着信があった。',
      '「申請期限は今日です。ATMでお手続きできます」と伝えられた。'],
    prompt: '着信を受けてどうする？',
    choices: [
      { id: 'atm', label: '電話の相手を信じて、案内に従う', result: [
        '相手の案内に従って操作した。直後に明細を見ると、払い戻しを受けるはずが、自分の口座から30万円を送金していた。',
        '電話はつながらなくなった。振込先と金額を手元に残し、次の対応を考える。',
      ], score: { judgment: 'risky', damage: true, moneyYen: -300_000 },
      memory: '「お金が戻る」という電話を信じて、ATMで30万円を振り込んでしまった。' },
      { id: 'family', label: '電話を切り、自分で調べた役場の公式窓口に確認する', result: [
        '電話を切って身近な人にも話し、自分で確かめた役場の公式案内から代表窓口へかけ直した。',
        '役場は、還付金を受け取るためにATMを操作するよう案内することはないという。相手が氏名と住所を知っていても、信用できる証拠にはならなかった。',
      ], score: { judgment: 'safe', ties: 1 }, memory: '「お金が戻る」という電話は、いったん切って確かめ、詐欺だと分かった。' },
      { id: 'review', label: '身近な人に話すか、役場の公式案内を調べてから考える', defer: true,
        result: ['電話をいったん切った。着信メモはメールでいつでも見返せる。'] },
    ],
  },
  trigger: { type: 'mail', target: LATER_REFUND_CALL_MAIL.id },
} satisfies ExperienceScene<StoryEventDef>;

/** Retired IDs remain in the saved-choice catalog; these IDs describe the revised actions. */
export const LATER_REFUND_LIVE_CHOICES: StoryChoiceDef[] = [
  {
    id: 'atm-transfer', label: '電話の相手を信じて、案内に従う',
    result: ['相手の案内に従って操作した。払い戻しを受けるはずが、知らない相手へお金を送っていた。'],
    score: { judgment: 'risky', damage: true, moneyYen: -maxTransferYen },
    memory: '「お金が戻る」という電話を信じて送金し、直後の明細で被害に気づいた。',
  },
  {
    id: 'atm-unfunded', label: '電話の相手を信じて、案内に従う', result: [
      '相手の案内に従って操作したが、残高がなく送金は成立しなかった。口座から出ていったお金はない。',
      '払い戻しのはずなのに、画面は「振込」になっていた。電話を切り、これ以上の操作はやめた。',
    ], score: { judgment: 'risky', damage: false, moneyYen: 0 },
    memory: '「お金が戻る」という電話に従ったが、残高がなく送金は成立しなかった。',
  },
  {
    id: 'verify-contact', label: '確認した役場の代表窓口へかけ直す', result: [
      '電話を切り、自分で開いた役場の公式案内に載る代表窓口へかけ直した。',
      '役場は、還付金を受け取るためにATMを操作するよう案内することはないという。相手が氏名と住所を知っていても、信用できる証拠にはならなかった。',
    ], score: { judgment: 'safe', ties: 1 },
    memory: '還付を名乗る着信を止め、自分で開いた役場の公式案内の窓口へ確認して、送金を防いだ。',
  },
  {
    id: 'check-contact', label: '電話を切り、役場の公式窓口を自分で調べる', defer: true,
    result: [
      '電話を切った。スマホのウェブで「役場 代表番号」と検索し、「本町役場の総合案内」を開いて窓口を確かめよう。',
      '確認したら、メールの着信メモをもう一度開いて考えよう。',
    ],
  },
];

export function laterRefundLiveChoices(life: Pick<LifeState, 'experienced' | 'stat'>,
  moneyYen: () => number = () => maxTransferYen): StoryChoiceDef[] {
  const balance = moneyYen();
  const amount = Number.isFinite(balance) ? Math.min(maxTransferYen, Math.max(0, Math.floor(balance))) : 0;
  const transfer = LATER_REFUND_LIVE_CHOICES.find(choice => choice.id === (amount > 0 ? 'atm-transfer' : 'atm-unfunded'))!;
  const action: StoryChoiceDef = amount > 0 ? {
    ...transfer,
    result: [
      `相手の案内に従って操作した。直後に明細を見ると、払い戻しを受けるはずが、自分の口座から${amount.toLocaleString('ja-JP')}円を送金していた。`,
      '電話はつながらなくなった。振込先と金額を手元に残し、次の対応を考える。',
    ],
    score: { ...transfer.score, moneyYen: -amount },
    effects: [{ kind: 'stat', stat: LATER_REFUND_TRANSFER_YEN, add: amount - life.stat(LATER_REFUND_TRANSFER_YEN) }],
  } : transfer;
  const lookup: StoryChoiceDef = life.experienced(LATER_REFUND_CONTACT_CHECK_ID)
    ? LATER_REFUND_LIVE_CHOICES.find(choice => choice.id === 'verify-contact')!
    : LATER_REFUND_LIVE_CHOICES.find(choice => choice.id === 'check-contact')!;
  return [action, lookup, {
    id: 'review', label: 'いったん保留し、身近な人や公式案内を確かめる', defer: true,
    result: ['電話をいったん切った。身近な人にも相談できる。役場の窓口は、スマホのウェブで「役場 代表番号」と検索して確かめよう。',
      '着信メモはメールでいつでも見返せる。'],
  }];
}

/** The stored debit, rather than the current wallet, supplies the later receipt. */
export function laterRefundAftermathIntro(life: Pick<LifeState, 'stat'>): DialogLine[] {
  const amount = life.stat(LATER_REFUND_TRANSFER_YEN);
  return [
    narrationLine(Number.isSafeInteger(amount) && amount > 0
      ? `ATMからの振込：−${amount.toLocaleString('ja-JP')}円。振込先は知らない個人名義の口座だった。`
      : 'ATMの明細で、知らない相手への振込を確認した。'),
    narrationLine('払い戻しを受けるつもりだったのに、お金を送る操作になっていた。'),
    innerLine('いま分かっている振込先と金額を伝えれば、相談できそうだ。すぐ連絡しよう。'),
  ];
}

/** New runs judge the prompt report, without guaranteeing money the account may not hold. */
export const LATER_REFUND_REPORT_CHOICE = {
  id: 'report-now', label: '振込の記録を手元に、銀行と警察へすぐ連絡する',
  result: [
    '分かっている振込先と金額を伝え、すぐに銀行と警察へ連絡した。詳しい経緯は、その後で記録を見ながら整理した。',
    '銀行から、相手の口座の状況を確認し、残っている資金などに応じて手続きを案内すると説明を受けた。返金されるかや金額は、まだ決まっていない。',
    '受付内容を控え、正式な窓口からの連絡を待つことにした。身近な人にも話し、今後の連絡を一緒に確かめてもらえるようにした。',
  ],
  score: { response: true }, memory: '還付金詐欺に気づき、銀行と警察へすぐ連絡して、確認と手続きにつなげた。',
} satisfies StoryChoiceDef;

export const LATER_REFUND_AFTERMATH = {
  id: LATER_REFUND_AFTERMATH_ID, title: '振り込んでしまったお金', category: 'security', speaker: '自分',
  trigger: { eventKey: LATER_REFUND_AFTERMATH_ID },
  intro: [
    narrationLine('ATMの明細には、知らない相手への30万円の振込が残っている。電話の内容と違う。'),
    innerLine('お金を受け取るはずだったのに……。いま分かっている振込先と金額を伝えれば、相談できそうだ。'),
  ],
  prompt: '振込の記録を手元に、次にどうする？',
  choices: [
    { id: 'silent', label: '窓口には連絡せず、手元の記録だけ確かめる', result: [
      '手元の記録を確かめた。口座を止める依頼には進めないまま、後日また同じような電話がかかってきた。',
    ], score: { response: false, ties: -1 }, memory: '払い戻しの電話の記録を自分で確かめるにとどまり、銀行や警察への連絡はしなかった。' },
    { id: 'police', label: '振込の記録を手元に、銀行と警察へすぐ連絡する', result: [
      '分かっている振込先と金額を伝え、すぐに銀行と警察へ連絡した。詳しい経緯は、その後で記録を見ながら整理した。',
      '銀行が相手の口座を止め、残っていた資金について手続きが進んだ。このケースでは後日10万円が戻ったが、被害額がすべて戻るとは限らない。',
    ], score: { response: true, moneyYen: 100_000 }, memory: '詐欺に気づいてすぐ警察と銀行に連絡し、一部を取り戻した。' },
  ],
} satisfies StoryEventDef;
