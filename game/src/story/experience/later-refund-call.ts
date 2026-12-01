import type { StoryEventDef } from '../score';
import { LATER_REFUND_CALL_MAIL } from '../../data/later-refund-call';
import type { ExperienceScene } from './scene';

export const LATER_REFUND_CALL_ID = 'story.later.refund-call';
export const LATER_REFUND_AFTERMATH_ID = 'story.later.refund-aftermath';
const familyAdviceId = LATER_REFUND_CALL_ID + '.family';

export const LATER_REFUND_FAMILY = {
  event: {
    id: familyAdviceId, title: '母に着信のことを話す', category: 'security', speaker: '母',
    trigger: { eventKey: familyAdviceId },
    intro: [
      '電話の内容を話してくれてありがとう。市役所の案内って、ウェブにもあったはずだよ。',
      '「市役所」や「代表番号」で探してみようか。前に届いた通知書にも正式な窓口が載っているよ。',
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
        '相手の案内に従った結果、自分の口座から30万円が送られていた。',
        'それから数日が過ぎた。',
      ], score: { judgment: 'risky', damage: true, moneyYen: -300_000 },
      memory: '「お金が戻る」という電話を信じて、ATMで30万円を振り込んでしまった。' },
      { id: 'family', label: 'いったん保留し、家族と正式な市の窓口に確認する', result: [
        '母に話し、ゲーム内の市の案内から代表窓口につないでもらった。',
        '担当課ではそのような案内は出していなかった。相手は氏名と住所を知っていたが、市の窓口とは別の連絡だった。',
      ], score: { judgment: 'safe', ties: 1 }, memory: '「お金が戻る」という電話は、いったん切って確かめ、詐欺だと分かった。' },
      { id: 'review', label: '家族に話すか、Webで窓口を探してから考える', defer: true,
        result: ['電話をいったん切った。着信メモはメールでいつでも見返せる。'] },
    ],
  },
  trigger: { type: 'mail', target: LATER_REFUND_CALL_MAIL.id },
} satisfies ExperienceScene<StoryEventDef>;

export const LATER_REFUND_AFTERMATH = {
  id: LATER_REFUND_AFTERMATH_ID, title: '振り込んでしまったお金', category: 'security', speaker: '母',
  trigger: { eventKey: LATER_REFUND_AFTERMATH_ID },
  intro: [
    'ニュースで、還付の電話に案内されて振り込んだ人の話を見たの。先日の電話のあとで、何か心配なことはある？',
    '手元に書き留めたことがあれば、一緒に整理しよう。相談するときにも役に立つと思うよ。',
  ],
  prompt: '振込の記録を手元に、次にどうする？',
  choices: [
    { id: 'silent', label: '窓口には連絡せず、手元の記録だけ確かめる', result: [
      '手元の記録を確かめた。口座を止める依頼には進めないまま、後日また同じような電話がかかってきた。',
    ], score: { response: false, ties: -1 }, memory: '払い戻しの電話の記録を自分で確かめるにとどまり、銀行や警察への連絡はしなかった。' },
    { id: 'police', label: '振込の記録を手元に、銀行と警察へ連絡する', result: [
      '母と手元の記録をまとめ、銀行と警察へ連絡した。相手の口座は止まり、このケースでは後日10万円が戻ってきた。',
    ], score: { response: true, moneyYen: 100_000 }, memory: '詐欺に気づいてすぐ警察と銀行に連絡し、一部を取り戻した。' },
  ],
} satisfies StoryEventDef;
