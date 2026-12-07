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
  intro: [narrationLine('新しい担当への配属初日。2階のオフィスで、これから一緒に働く先輩に挨拶した。'),
    'このチームでは、取引先の注文を確認して、見積書や納品の予定をまとめる仕事をしているよ。',
    '今日は机と資料の場所、相談する相手を確かめよう。最初の案件は私と一緒に進めるからね。'],
  prompt: '新しい仕事をどう覚える？',
  choices: [
    { id: 'ask', label: '先輩に実際の仕事の流れを聞く', result: ['注文票で品目と数量を確かめ、見積書を作り、担当者どうしで確認してから送る。先輩と一つの例を見ながら流れを追った。',
      '仕事で困ったら先輩へ、給与の手続きは人事へ、PCの不具合は情報システムへ相談するとメモした。'],
      score: { ties: 1, growth: 1 },
      effects: [{ kind: 'relationship', personId: mentor, gain: 'small', reason: '新しい担当の仕事を先輩と進めた' }] },
    { id: 'self', label: '手順書を読んでから、分からない点を聞く', result: ['注文票から見積書を作る手順を読み、確認を頼む相手や送付先について先輩に聞いた。',
      '仕事の相談は先輩へ、給与は人事へ、PCは情報システムへ。手順書の連絡先にも付箋をつけた。'],
      score: { growth: 1 } },
  ],
} satisfies StoryEventDef;

/** 同じ時期に配属された同期。話しかけると、終業後に駅前の居酒屋へ移る。 */
export const WORK_WELCOME_GUIDE = {
  id: 'work-welcome-guide', kind: 'npc', name: '同期', sprite: 'office-worker-2',
  x: 12, y: 9, facing: 'up', solid: true, eventKey: 'story.work.welcome-guide',
  lines: ['配属初日、お疲れさま！ 今日は新しいメンバーの歓迎会だよ。仕事が終わったら、駅前の居酒屋に行こう。'],
} satisfies InteractionDef;

/** 居酒屋の座敷で待っている配属同期。話しかけると歓迎会が始まる。 */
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
    id: 'story.work.welcome', title: '部署の歓迎会', category: 'daily', speaker: '同期',
    trigger: { eventKey: 'story.work.welcome' },
    intro: [narrationLine('配属初日の仕事を終え、同じ時期にこの部署へ配属された同期と、駅前の居酒屋に集まった。昼間に教わった先輩も、部署の仲間もいる。'),
      '改めて、これからよろしくね。よかったら、好きなことを一つ教えて！'],
    prompt: '仲間にどんな挨拶をする？',
    choices: [
      { id: 'speech', label: '趣味の話で場を盛り上げる', result: ['意外な趣味が受けて、先輩と話が弾んだ。'], score: { ties: 2 }, memory: '歓迎会で、職場の人たちと打ち解けた。' },
      { id: 'short', label: '短く挨拶し、隣の人と話す', result: ['挨拶を終えると、隣の同僚が通勤の話を振ってくれた。自分のペースで少しずつ話せた。'], score: { ties: 1 } },
    ],
  },
  trigger: { type: 'interact', eventKey: WORK_WELCOME_ACTOR.eventKey, areaIds: ['neighbor-izakaya-interior'] },
} satisfies ExperienceScene<StoryEventDef>;

export const WORK_MISTAKE = {
  event: {
    id: mistakeId, title: '配属2か月・見積書の訂正', category: 'daily', speaker: '職場の先輩',
    trigger: { eventKey: mistakeId },
    intro: [
      narrationLine('配属から2か月。最初の案件を終え、別の取引先の見積もりもチームで担当するようになった。'),
      '今回チームで送った見積書に「24箱」と書いてあるね。注文票は「42箱」。取引先は明日の発注に、この見積書を使う予定だよ。',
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
    intro: [narrationLine('担当した案件の報告会を終えて、会議室の片付けをしていた。'),
      'テーブルの下に落ちていたんだね。「会議資料」と書いたラベルがついている。',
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
      'つないだ直後、端末の動きがおかしくなった。作業を止めて情報システムへ連絡し、担当者の指示で端末をネットワークから切り離した。',
      'USBには意図しない処理を起こす仕掛けがあり、社内のほかの端末にも影響が出ていた。担当者に拾った場所と接続した時刻を伝え、調査に協力した。',
      '復旧後、チームで外部機器と落とし物の扱いを確認した。業務は代わりの端末で再開した。',
    ], score: { judgment: 'risky', damage: true }, memory: '会議資料と書かれたUSBメモリの持ち主を探そうと接続して、会社にウイルスを広げてしまった。' },
    { id: 'report', label: '見つけた場所を伝え、情報システムの担当者へ渡す', result: [
      '会議室のテーブルの下で拾ったことを伝え、担当者に預けた。',
      '数日後、担当者からUSBに仕掛けが見つかったと連絡があった。会社のPCには接続せずに済んだ。',
      'チームでも落とし物は情報システムへ預ける手順を確認し、次の案件の準備を進めた。',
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
  lines: ['来てくれてありがとう。仕事の条件について、気になっていることを話そう。'],
} satisfies InteractionDef;

export function workCareerGreeting(life: Pick<LifeState, 'relationship'>): string {
  return life.relationship(senior).memories.some(memory => memory.id === 'post-school.career-notes')
    ? '一緒に書いた進路のメモ、今も見返すことがあるよ。あのとき大事だと言っていたこと、今はどう？'
    : '今日はありがとう。続けたい仕事や、これから取り組んでみたいことを聞かせて。';
}

export const WORK_JOB_FATHER = {
  event: {
    id: WORK_JOB_OFFER_ID + '.father', title: '父と仕事の条件を並べる', category: 'daily', speaker: '父',
    trigger: { eventKey: WORK_JOB_OFFER_ID + '.father' },
    intro: ['転職の話か。私も仕事を選ぶときは、通勤、続けたい仕事、一緒に働く人を並べて考えたよ。大事にしたい条件は人によって違うからね。',
      '先輩に会ったら、忙しい日の仕事がどう進むかも聞いてみるといい。'],
  },
  trigger: { type: 'interact', eventKey: 'home.father', areaIds: ['home-family-interior'] },
} satisfies ExperienceScene;

export const WORK_JOB_OFFER = {
  event: {
    id: WORK_JOB_OFFER_ID, title: '配属5年・次の職場を選ぶ', category: 'daily', speaker: '進路の先輩',
    trigger: { eventKey: WORK_JOB_OFFER_ID },
    intro: [
      narrationLine('今の担当になって5年。今後の仕事を考え、紹介された会社と面談を重ねた。採用担当から内定と勤務条件の書面が届き、返事をする前に先輩に会った。'),
      'うちの会社は同じビルの3階だよ。新しい取引先の担当になるので、初めの3か月は上司と一緒に仕事を覚えてもらう。',
      '給与や勤務時間、入社時の支度金は条件書のとおり。今の会社で続けたい仕事とも比べて、気になるところは採用担当に確かめてから決めよう。',
    ],
    prompt: '今の仕事と新しい誘いを、どう考える？',
    choices: [
      { id: 'move', label: '条件を確認して内定を受け、新しい仕事へ進む', result: [
        '採用担当に勤務条件と入社日を確認して内定を受けた。今の会社の上司に伝え、担当案件と後輩への引き継ぎの期間を決めた。',
        '引き継ぎを終え、約束した入社日に3階の新しい会社へ。新しい上司から入館証と仕事の案内を受け取った。',
        '条件書に記載された入社時の支度金30万円が振り込まれた（+300,000円）。',
      ],
        score: { growth: 2, moneyYen: 300_000 }, memory: '思い切って転職し、新しい仕事に挑戦した。' },
      { id: 'stay', label: '内定を辞退し、今の会社で仲間との仕事を続ける', result: [
        '今の会社で続けたい仕事を整理し、採用担当に内定を辞退する返事をした。先輩も選択を尊重してくれた。',
        '翌週、2階の職場で上司と今後の担当を相談した。これまでの仲間と、後輩の育成も続けていくことにした。',
      ],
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
