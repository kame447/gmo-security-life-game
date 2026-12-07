import type { StoryChoiceDef, StoryEventDef } from '../score';
import { LATER_REFUND_CALL_MAIL } from '../../data/later-refund-call';
import { innerLine, narrationLine } from '../../events/dialog';
import type { ExperienceScene } from './scene';

export const LATER_REFUND_CALL_ID = 'story.later.refund-call';
export const LATER_REFUND_AFTERMATH_ID = 'story.later.refund-aftermath';
const familyAdviceId = LATER_REFUND_CALL_ID + '.family';

export const LATER_REFUND_FAMILY = {
  event: {
    id: familyAdviceId, title: '母に着信のことを話す', category: 'security', speaker: '母',
    trigger: { eventKey: familyAdviceId },
    intro: [
      '電話を切って、確かめてからにしよう。前に届いた通知書にも正式な窓口が載っているよ。',
      'ウェブなら「市役所」や「代表番号」で探せるね。相手が教えた番号ではなく、市の公式案内を自分で確かめよう。',
    ],
  },
  trigger: { type: 'interact', eventKey: 'home.mother', areaIds: ['home-family-interior'] },
} satisfies ExperienceScene;

export const LATER_REFUND_FATHER = {
  event: {
    id: LATER_REFUND_CALL_ID + '.father', title: '父と着信を確かめる', category: 'security', speaker: '父',
    trigger: { eventKey: LATER_REFUND_CALL_ID + '.father' },
    intro: ['前にも市から封筒が届いたな。棚に取ってある。私は通知書を出すから、市役所の代表を探してくれるか。'],
  },
  trigger: { type: 'interact', eventKey: 'home.father', areaIds: ['home-family-interior'] },
} satisfies ExperienceScene;

export const LATER_REFUND_CALL = {
  event: {
    id: LATER_REFUND_CALL_ID, title: '還付金の電話', category: 'security', speaker: '着信メモ',
    trigger: { eventKey: LATER_REFUND_CALL_ID },
    intro: ['市の担当者を名乗る人から、医療費の払い戻しについて着信があった。',
      '「申請期限は今日です。ATMでお手続きできます」と伝えられた。'],
    prompt: '着信を受けてどうする？',
    choices: [
      { id: 'atm', label: '電話の相手を信じて、案内に従う', result: [
        '相手の案内に従って操作した。直後に明細を見ると、払い戻しを受けるはずが、自分の口座から30万円を送金していた。',
        '電話はつながらなくなった。振込先と金額を手元に残し、次の対応を考える。',
      ], score: { judgment: 'risky', damage: true, moneyYen: -300_000 },
      memory: '「お金が戻る」という電話を信じて、ATMで30万円を振り込んでしまった。' },
      { id: 'family', label: '電話を切り、自分で調べた市の公式窓口に確認する', result: [
        '電話を切って身近な人にも話し、自分で確かめた市の公式案内から代表窓口へかけ直した。',
        '市は、還付金を受け取るためにATMを操作するよう案内することはないという。相手が氏名と住所を知っていても、信用できる証拠にはならなかった。',
      ], score: { judgment: 'safe', ties: 1 }, memory: '「お金が戻る」という電話は、いったん切って確かめ、詐欺だと分かった。' },
      { id: 'review', label: '身近な人に話すか、市の公式案内を調べてから考える', defer: true,
        result: ['電話をいったん切った。着信メモはメールでいつでも見返せる。'] },
    ],
  },
  trigger: { type: 'mail', target: LATER_REFUND_CALL_MAIL.id },
} satisfies ExperienceScene<StoryEventDef>;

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
