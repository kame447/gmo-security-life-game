import type { InteractionDef } from '../../core/types';
import { WORK_FOUND_USB } from '../../data/work-usb';
import { innerLine, narrationLine, characterLine } from '../../events/dialog';
import type { LifeEventOutcome } from '../../events/director';
import type { LifeState } from '../../events/life-state';
import type { AssetResult, PlayerAssets } from '../../state/assets';
import type { StoryChoiceDef, StoryEventDef } from '../score';
import type { ExperienceScene } from './scene';

const office = 'office-interior';
const cafe = 'neighbor-shop-cafe-interior';
const mentor = 'work.office.mentor';
const senior = 'school.university.senior';
export const WORK_FIRST_DAY_ID = 'story.work.first-day';
const mistakeId = 'story.work.mistake';
export const WORK_USB_ID = 'story.work.usb';
const usbPickupId = WORK_USB_ID + '.pickup';
export const WORK_JOB_OFFER_ID = 'story.work.job-offer';

export const WORK_FIRST_DAY = {
  id: WORK_FIRST_DAY_ID, title: '新しい担当での初日', category: 'daily', speaker: '職場の先輩',
  trigger: { eventKey: WORK_FIRST_DAY_ID },
  intro: ['今日からこのチームで働くんだね。最初の仕事は、私が資料の場所を案内するよ。'],
  prompt: '新しい仕事をどう覚える？',
  choices: [
    { id: 'ask', label: '先輩に実際の仕事の流れを聞く', result: ['書類を受け取ってから確認するまで、先輩が実際の順を見せてくれた。'],
      score: { ties: 1, growth: 1 },
      effects: [{ kind: 'relationship', personId: mentor, gain: 'small', reason: '新しい担当の仕事を先輩と進めた' }] },
    { id: 'self', label: '手順書を読んでから、分からない点を聞く', result: ['手順書に付箋をつけておいたので、聞きたいことを一つずつ確かめられた。'],
      score: { growth: 1 } },
  ],
} satisfies StoryEventDef;

/** 会社で歓迎会に誘う同期。話しかけると、終業後に駅前の居酒屋へ移る。 */
export const WORK_WELCOME_GUIDE = {
  id: 'work-welcome-guide', kind: 'npc', name: '同期', sprite: 'office-worker-2',
  x: 12, y: 9, facing: 'up', solid: true, eventKey: 'story.work.welcome-guide',
  lines: ['お疲れさま！ 今日は新人の歓迎会だよ。駅前の居酒屋に行こう。'],
} satisfies InteractionDef;

/** 居酒屋の座敷で待っている同期。話しかけると歓迎会が始まる。 */
export const WORK_WELCOME_ACTOR = {
  id: 'work-welcome-colleague', kind: 'npc', name: '同期', sprite: 'office-worker-2',
  x: 7, y: 5, facing: 'down', solid: true, eventKey: 'story.work.welcome-colleague',
  lines: ['こっちこっち！ みんなそろったよ。'],
} satisfies InteractionDef;

/** 座敷にいる部署の人たち（背景）。 */
export const WORK_WELCOME_GUESTS: readonly InteractionDef[] = [
  { id: 'work-welcome-mentor', kind: 'npc', name: '職場の先輩', sprite: 'office-senior-seated', x: 4, y: 4, facing: 'down', solid: true,
    eventKey: 'work.welcome.mentor', lines: ['今日は気楽にね。乾杯の前に、一言だけお願いしようかな。'] },
  { id: 'work-welcome-manager', kind: 'npc', name: '部長', sprite: 'office-worker-seated', x: 10, y: 4, facing: 'down', solid: true,
    eventKey: 'work.welcome.manager', lines: ['ようこそ。分からないことは、遠慮なく聞いてくださいね。'] },
];

export const WORK_WELCOME = {
  event: {
    id: 'story.work.welcome', title: '歓迎会', category: 'daily', speaker: '同期',
    trigger: { eventKey: 'story.work.welcome' },
    intro: [narrationLine('駅前の居酒屋の座敷に、部署のみんながそろった。'), 'それじゃあ、新人さんから一言あいさつをお願いします！'],
    prompt: 'どうする？',
    choices: [
      { id: 'speech', label: '趣味の話で場を盛り上げる', result: ['意外な趣味が受けて、先輩と話が弾んだ。'], score: { ties: 2 }, memory: '歓迎会で、職場の人たちと打ち解けた。' },
      { id: 'short', label: '短くまとめる', result: ['落ち着いたあいさつで、まじめな新人だと思われた。'], score: { ties: 1 } },
    ],
  },
  trigger: { type: 'interact', eventKey: WORK_WELCOME_ACTOR.eventKey, areaIds: ['neighbor-izakaya-interior'] },
} satisfies ExperienceScene<StoryEventDef>;

export const WORK_MISTAKE = {
  event: {
    id: mistakeId, title: '仕事の失敗', category: 'daily', speaker: '職場の先輩',
    trigger: { eventKey: mistakeId },
    intro: [
      '送った見積書に「24箱」と書いてあるね。注文票は「42箱」。取引先は明日の発注に、うちの見積書を使う予定だよ。',
      '先方への連絡と、正しい見積書の用意がいるね。どこから手をつけようか？',
    ],
    prompt: '書類の誤りにどう対応する？',
    choices: [
      { id: 'report', label: '先輩と担当を分け、先方への連絡を先にする', result: [
        characterLine('私から先方に、見積書をいったん使わないよう連絡するね。注文票で数量を確認して、新しい見積書を作ってくれる？'),
        '42箱と梱包単位を突き合わせて、二人で訂正の連絡を送った。',
        characterLine('次も送る前に声をかけてね。急いでいるときこそ、一緒に確認しよう。'),
      ], score: { ties: 1, growth: 1 },
      effects: [
        { kind: 'ability', ability: 'communication', gain: 'small', reason: '急ぐ連絡と数字の確認を分担した' },
        { kind: 'relationship', personId: mentor, gain: 'small', reason: '先輩と一緒に誤りに対応した' },
      ] },
      { id: 'hide', label: '見積書を一人で作り直してから連絡する', result: [
        '新しい書類を作っている間に、取引先から数量の問い合わせが来た。',
        '先輩が取引先へすぐ折り返し、自分は注文票を持って先輩と数字を確認した。',
        characterLine('次は調べている途中でも、まず相談してね。連絡と確認は手分けできるから。'),
      ] },
    ],
  },
  trigger: { type: 'interact', eventKey: 'office.mentor', areaIds: [office] },
} satisfies ExperienceScene<StoryEventDef>;

export const WORK_USB_OBJECT = {
  id: 'work-meeting-usb', kind: 'object', name: '会議室のUSBメモリ',
  x: 18, y: 8, solid: false, eventKey: 'story.work.usb-object',
  lines: ['会議室のテーブルの下に、小さなUSBメモリが落ちている。'],
} satisfies InteractionDef;

export const WORK_USB_PICKUP = {
  event: {
    id: usbPickupId, title: '会議室の落とし物', category: 'security', speaker: '職場の先輩',
    trigger: { eventKey: usbPickupId },
    intro: ['会議室に落ちていたんだね。「会議資料」と書いたラベルがついている。',
      '拾った場所と時刻を覚えておいて。自分の机は手前に、情報システムの受付は奥にあるよ。'],
  },
  trigger: { type: 'interact', eventKey: WORK_USB_OBJECT.eventKey, areaIds: [office] },
  handoff: {
    kind: 'receive', itemId: WORK_FOUND_USB.id,
    unavailable: ['USBメモリはかばんに一つだけ入れられるよ。かばんの中を確かめてみて。'],
  },
} satisfies ExperienceScene;

export const WORK_USB_PC = {
  id: 'work-desk-pc', kind: 'object', name: '自席のPC',
  x: 12, y: 7, solid: false, eventKey: 'story.work.usb-pc',
  lines: ['いつも仕事で使っているPCだ。'],
} satisfies InteractionDef;

export const WORK_USB_SUPPORT = {
  id: 'work-information-systems', kind: 'npc', name: '情報システムの担当者', sprite: 'staff',
  x: 19, y: 3, facing: 'down', solid: true, eventKey: 'story.work.usb-support',
  lines: ['お預かりできます。見つけた場所と時刻を教えてください。'],
} satisfies InteractionDef;

export const WORK_USB = {
  id: WORK_USB_ID, title: '拾ったUSBメモリ', category: 'security', speaker: '職場の先輩',
  trigger: { eventKey: WORK_USB_ID }, when: [{ kind: 'experienced', eventId: usbPickupId }],
  intro: [innerLine('拾ったUSBメモリ、どうしよう。ここで確認するか、担当の人に相談しようか。')],
  prompt: '拾ったUSBメモリをどうする？',
  choices: [
    { id: 'plug', label: '自席のPCにつなぎ、持ち主の情報を探す', result: [
      'つないだ直後、端末の動きがおかしくなった。情報システムの担当者が対応に来た。',
      'あとで、USBに意図しない処理を起こす仕掛けが見つかった。社内ネットワークも調査することになった。',
    ], score: { judgment: 'risky', damage: true }, memory: '会議資料と書かれたUSBメモリの持ち主を探そうと接続して、会社にウイルスを広げてしまった。' },
    { id: 'report', label: '見つけた場所を伝え、情報システムの担当者へ渡す', result: [
      '会議室のテーブルの下で拾ったことを伝え、担当者に預けた。',
      '後日、担当者からUSBに仕掛けが見つかったと連絡があった。会社では落とし物として記録を残し、調査を進めた。',
    ], score: { judgment: 'safe' }, memory: '拾ったUSBメモリは開かずに届け、会社を守った。' },
    { id: 'back', label: 'USBメモリを持ったまま、考え直す', defer: true,
      result: ['USBメモリをかばんに戻した。'] },
  ],
} satisfies StoryEventDef;

export function workUsbHeld(assets: Pick<PlayerAssets, 'quantity'>): boolean {
  return assets.quantity(WORK_FOUND_USB.id) === 1;
}

/** Run after choosing and before saving. Declining a choice keeps the USB in the bag. */
export function finishWorkUsbHandoff(assets: Pick<PlayerAssets, 'removeItem'>,
  outcome: Pick<LifeEventOutcome, 'event' | 'choice' | 'deferred' | 'replayed'>): AssetResult | undefined {
  if (outcome.event.id !== WORK_USB_ID || outcome.deferred || outcome.replayed) return;
  if (outcome.choice.id === 'plug' || outcome.choice.id === 'report') return assets.removeItem(WORK_FOUND_USB.id, 1);
}

export const WORK_ENCOUNTER_SENIOR = {
  id: 'work-career-senior', kind: 'npc', name: '進路の先輩', sprite: 'office-worker-2',
  x: 11, y: 7, facing: 'left', solid: true, eventKey: 'story.work.career-senior',
  lines: ['久しぶり。新しい仕事の話で少し相談してもいい？'],
} satisfies InteractionDef;

export function workCareerGreeting(life: Pick<LifeState, 'relationship'>): string {
  return life.relationship(senior).memories.some(memory => memory.id === 'post-school.career-notes')
    ? '一緒に書いた進路のメモ、今も見返すことがあるよ。あのとき大事だと言っていたこと、今はどう？'
    : '前にこの町で仕事の話をしたよね。続けたい仕事や、今だからできそうなことを聞かせて。';
}

export const WORK_JOB_FATHER = {
  event: {
    id: WORK_JOB_OFFER_ID + '.father', title: '父と仕事の条件を並べる', category: 'daily', speaker: '父',
    trigger: { eventKey: WORK_JOB_OFFER_ID + '.father' },
    intro: ['転職の話か。私も定年の前に考えたよ。通勤、続けたい仕事、一緒に働く人。条件を並べると、自分が大事にしたいことが見えた。',
      '先輩に会ったら、忙しい日の仕事がどう進むかも聞いてみるといい。'],
  },
  trigger: { type: 'interact', eventKey: 'home.father', areaIds: ['home-family-interior'] },
} satisfies ExperienceScene;

export const WORK_JOB_OFFER = {
  event: {
    id: WORK_JOB_OFFER_ID, title: '転職の誘い', category: 'daily', speaker: '進路の先輩',
    trigger: { eventKey: WORK_JOB_OFFER_ID },
    intro: [
      '今のチームで一緒に働く人を探している。慣れるまでは大変だけど、新しい取引先の仕事に関われるよ。',
      '今の会社にも、続けたい仕事や一緒に働きたい人がいるだろう。少し話して考えよう。',
    ],
    prompt: '今の仕事と新しい誘いを、どう考える？',
    choices: [
      { id: 'move', label: '新しい会社で仕事の幅を広げる', result: ['先輩と引き継ぎの計画を作り、新しいチームで働き始めた（+300,000円）。'],
        score: { growth: 2, moneyYen: 300_000 }, memory: '思い切って転職し、新しい仕事に挑戦した。' },
      { id: 'stay', label: '今の会社で仲間との仕事を続ける', result: ['今の仕事で取り組みたいことを先輩に話せた。後日、続けたい仕事について職場の仲間とも相談した。'],
        score: { ties: 2 }, memory: '同じ会社で働き続け、後輩に頼られた。' },
    ],
  },
  trigger: { type: 'interact', eventKey: WORK_ENCOUNTER_SENIOR.eventKey, areaIds: [cafe] },
} satisfies ExperienceScene<StoryEventDef>;

const holdBankFraud = {
  id: 'leave', label: '取引の停止は待ち、家計の記録を先に照合する',
  result: ['照合している間に、さらに20万円が送られていた。合計の被害は40万円になった。'],
  score: { response: false, damage: true, moneyYen: -400_000 },
  memory: '大学で無料Wi-Fiから銀行にログインした結果、不正送金され、対応が遅れた。',
} satisfies StoryChoiceDef;

const reportBankFraud = {
  id: 'report', label: '取引の停止を依頼し、記録の確認も並行して進める',
  result: ['口座を止める手続きと状況確認を依頼し、警察にも届け出た。', 'このケースでは、差し引きの被害は10万円となった。'],
  score: { response: true, damage: true, moneyYen: -100_000 },
  memory: '大学で無料Wi-Fiから銀行にログインした結果、不正送金されたが、すぐ連絡して一部が戻った。',
} satisfies StoryChoiceDef;

const bankFraudUniversityChoices = [holdBankFraud, reportBankFraud];
const bankFraudPostSchoolChoices = [
  { ...holdBankFraud, id: 'leave-post-school',
    memory: '以前、カフェの無料Wi-Fiから銀行にログインしたあと、不正送金され、対応が遅れた。' },
  { ...reportBankFraud, id: 'report-post-school',
    memory: '以前、カフェの無料Wi-Fiから銀行にログインしたあと、不正送金されたが、すぐ連絡して一部が戻った。' },
];

/** This catalog retains every choice ID used by existing and new saves. */
export const WORK_BANK_FRAUD = {
  id: 'story.work.bank-fraud', title: '口座からの不正送金', category: 'security', speaker: '銀行',
  trigger: { eventKey: 'story.work.bank-fraud' },
  intro: [
    'お客さまの口座から、ネットバンキングで20万円が送金されています。お心当たりはありますか？',
    '以前、カフェの無料 Wi-Fi で銀行の画面を開いたときから、認証情報を変えていない。',
  ],
  prompt: 'どうする？',
  choices: [...bankFraudUniversityChoices, ...bankFraudPostSchoolChoices],
} satisfies StoryEventDef;

/** Pass highSchoolRoute(life). The legacy route uses the original labels, IDs and memories. */
export function activeWorkExperienceEvent(id: string, route: 'university' | 'vocational' | 'employment'): StoryEventDef | undefined {
  if (id !== WORK_BANK_FRAUD.id) return;
  return { ...WORK_BANK_FRAUD, choices: route === 'university' ? bankFraudUniversityChoices : bankFraudPostSchoolChoices };
}
