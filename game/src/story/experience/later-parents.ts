import type { InteractionDef } from '../../core/types';
import { characterLine, innerLine, narrationLine } from '../../events/dialog';
import type { LifeEffect } from '../../events/life-events';
import type { StoryChoiceDef, StoryEventDef } from '../score';
import type { ExperienceScene } from './scene';

const mother = 'family.mother';
const home = 'home-family-interior';
export const LATER_PARENTS_ID = 'story.later.parents';
const greetingId = LATER_PARENTS_ID + '.greeting';
export const LATER_PARENTS_GREETING_ID = greetingId;
const restId = LATER_PARENTS_ID + '.rest';
const town = 'town-main';
const motherTrigger = { type: 'interact', eventKey: 'home.mother', areaIds: [home] } as const;

export const LATER_PARENTS_GREETING = {
  event: {
    id: greetingId, title: '母のところへ', category: 'daily', speaker: '母', trigger: { eventKey: greetingId },
    intro: [
      narrationLine('久しぶりに実家へ帰ってきた。居間で、母が出迎えてくれた。'),
      '来てくれたのね。足が弱ってきて、八百屋で買い物するのが少し大変になったの。',
      'りんごか、薬局のマスクがあれば助かるわ。よかったら、一緒に買い物に行ってくれない？ゆっくり歩くから、ついてきてね。',
    ],
  },
  trigger: motherTrigger,
} satisfies ExperienceScene;

export const LATER_PARENTS_FATHER = {
  event: {
    id: LATER_PARENTS_ID + '.father', title: '父と手分けを考える', category: 'daily', speaker: '父',
    trigger: { eventKey: LATER_PARENTS_ID + '.father' },
    intro: ['買い物は私もできる。仕事を辞めてから時間が増えたしな。',
      '重い荷物は分けて届けよう。お母さんが続けたいことも、先に聞いておこうか。'],
  },
  trigger: { type: 'interact', eventKey: 'home.father', areaIds: [home] },
} satisfies ExperienceScene;

type Gift = { itemId: string; label: string; x: number; y: number; thanks: string };
const gifts: readonly Gift[] = [
  { itemId: 'apple', label: '母にりんごを渡す', x: 12, y: 5, thanks: 'りんご、ありがとう。小さい頃は、私が切ったのを一緒に食べていたね。' },
  { itemId: 'mask', label: '母にマスクを渡す', x: 14, y: 5, thanks: 'マスク、助かるわ。買い物に出るときに使わせてもらうね。' },
];
const giftFlag = 'later.parents.gift';

const homeGifts = gifts.map(gift => {
  const id = LATER_PARENTS_ID + '.give-' + gift.itemId;
  const interaction: InteractionDef = {
    id, name: gift.label, kind: 'object', eventKey: id + '.interaction',
    x: gift.x, y: gift.y, solid: false, lines: [gift.label],
  };
  const scene = {
    event: {
      id, title: gift.label, category: 'daily', speaker: '母', trigger: { eventKey: id },
      when: [{ kind: 'experienced', eventId: greetingId }, { kind: 'flag', flag: giftFlag, value: false }],
      intro: [gift.thanks],
      effects: [{ kind: 'flag', flag: giftFlag }, {
        kind: 'relationship', personId: mother, gain: 'small', reason: '母に頼まれた買い物を届けた',
      }],
    },
    trigger: { type: 'interact', areaIds: [home], eventKey: interaction.eventKey },
    handoff: { kind: 'give', itemId: gift.itemId, unavailable: ['まだ持っていないみたいね。一緒に八百屋か薬局へ行って、買ってきてくれる？'] },
  } satisfies ExperienceScene;
  return { areaId: home, interaction, scene };
});

const restKey = LATER_PARENTS_ID + '.rest.interaction';
const restBench: InteractionDef = {
  id: LATER_PARENTS_ID + '.rest-bench', name: 'ベンチ', kind: 'object', eventKey: restKey,
  x: 51, y: 50, w: 2, h: 1, solid: false, lines: ['広場のベンチだ。'],
};
const restScene = {
  event: {
    id: restId, title: '帰り道のひと休み', category: 'daily', speaker: '母', trigger: { eventKey: restId },
    when: [{ kind: 'experienced', eventId: greetingId }, { kind: 'experienced', eventId: restId, value: false }],
    intro: [
      narrationLine('母の歩く速さに合わせて町を歩くうちに、母が何度か足を止めていることに気づいた。'),
      characterLine('少し休ませてね。昔はこの道も、もっと早く歩けたのにね。階段や荷物が、近ごろは堪えるの。'),
      characterLine('でも、自分の目で選んで買い物に出るのは、続けたいな。ゆっくりなら、まだ大丈夫よ。'),
      innerLine('母の歩く速さと、荷物を持つ手を見ていると、足腰が弱ってきたことが分かる。母は、自分で買い物に出ることを大事にしている。'),
    ],
  },
  trigger: { type: 'interact', areaIds: [town], eventKey: restKey },
} satisfies ExperienceScene;

export const LATER_PARENTS_GIFTS = [
  ...homeGifts,
  { areaId: town, interaction: restBench, scene: restScene },
];

const care: LifeEffect[] = [
  { kind: 'ability', ability: 'living', gain: 'small', reason: '母ができることと、手伝いがいることを一緒に整理した' },
  { kind: 'relationship', personId: mother, gain: 'medium', reason: '母の希望を聞き、暮らし方を一緒に決めた',
    memory: { id: 'later.care-plan', label: '母とこれからの暮らし方を話した' } },
];

/** Planning support does not silently move anyone or charge a fixed care-service fee. */
export const LATER_PARENT_SUPPORT_CHOICE = {
  id: 'share-support', label: '父と家事や買い物を分担し、手伝う日を決める',
  result: [
    '母が自分で続けたいことを聞き、父と買い物や重い荷物の運搬を分担した。仕事の予定と合わせ、無理なく手伝える日を決めた。',
    '困ったときの連絡先を見える場所に置いた。暮らしてみて負担が増えたら、地域の窓口にも相談することにした。',
  ], effects: care, score: { ties: 1, growth: 1 }, memory: '父と手伝う日や家事を分担し、母の暮らしを支えた。',
} satisfies StoryChoiceDef;

export const LATER_PARENT_COMMUNITY_CHOICE = {
  id: 'community-support', label: '母と地域の相談窓口へ行き、家族と支援を組み合わせる',
  result: [
    '母と地域の相談窓口へ行き、買い物や家事で困っていること、本人が続けたいことを伝えた。利用できる支援と費用を一緒に確認した。',
    '相談と必要な手続きを経て、買い物などを手伝ってもらう日を決めた。家族でできることも分担し、定期的に暮らし方を見直すことにした。',
  ], effects: care, score: { ties: 1, growth: 1 }, memory: '母の希望を地域の相談窓口に伝え、家族と地域の支援を組み合わせた。',
} satisfies StoryChoiceDef;

/**
 * 新しい流れの結末。買い物の帰りに母本人の希望を聞いたあとの、家族のこれからを受け止める一場面。
 * 選択問題ではなく、会話の続きとして1つだけ示す。評価・保存には既存の share-support と同じ ID・得点・効果を使う。
 */
export const LATER_PARENT_VISIT_CHOICE = {
  ...LATER_PARENT_SUPPORT_CHOICE,
  label: '母と父の話を聞いて、お茶を飲み終える',
  result: [
    '母が続けたいことを、父と一緒に最後まで聞いた。重い物の日は家族が手を貸し、必要になったら窓口にも相談することを、母のペースで話し合った。',
    '帰る前に、次に来る日を母と決めた。',
  ],
} satisfies StoryChoiceDef;

/** 話の途中でいったん席に残る。結果は記録せず、もう一度話しかければ続きから会話に戻る。 */
export const LATER_PARENT_STAY_CHOICE = {
  id: 'stay-talking', label: 'もう少し、お茶を飲みながら話す', defer: true,
  result: ['母のいれたお茶を飲みながら、もう少し話を続けることにした。'],
} satisfies StoryChoiceDef;

export const LATER_PARENT_LIVE_CHOICES = [LATER_PARENT_SUPPORT_CHOICE, LATER_PARENT_COMMUNITY_CHOICE];

export const LATER_PARENTS = {
  event: {
    id: LATER_PARENTS_ID, title: '母と暮らし方を考える', category: 'daily', speaker: '母',
    trigger: { eventKey: LATER_PARENTS_ID },
    when: [{ kind: 'experienced', eventId: greetingId }, { kind: 'experienced', eventId: restId }, { kind: 'flag', flag: giftFlag, value: true }],
    intro: [
      narrationLine('買った物を持って実家に帰り、居間で母と父とお茶を飲んだ。'),
      characterLine('今日は付き合ってくれてありがとう。休み休みなら、まだ自分で行けると分かったよ。'),
      characterLine('今の家にも思い出があるし、できることは自分で続けたいの。難しい日だけ、手を借りられると心強いね。'),
      characterLine('平日の昼は私が動けるから、重い物の日は声をかけてくれ。', '父'),
      characterLine('地域の窓口の人に頼む日が来たら、そのときは母さんと一緒に決めよう。', '父'),
    ],
    prompt: '母の話を聞いて、どうする？',
    // together / service は旧セーブの評価のために残す。画面に出す選択は later-life.ts の liveFields が LATER_PARENT_VISIT_CHOICE に置き換える。
    choices: [
      { id: 'together', label: '一緒に暮らして、家のことを分担する', result: [
        '母と家の使い方を相談した。買い物は自分、得意な料理は母ができる日に引き受けることにした。',
      ], effects: care, payUpToBalance: true, score: { ties: 2, moneyYen: -100_000 }, memory: '年老いた母と一緒に暮らした。' },
      { id: 'service', label: '地域の窓口に相談し、今の家での暮らしを続ける', result: [
        '母と地域の窓口に相談し、出かけるのが難しい日はヘルパーさんに来てもらうことにした。',
        '週末は顔を見に行き、母の好きなお茶を一緒に飲むことにした。',
      ], effects: care, payUpToBalance: true, score: { ties: 1, moneyYen: -300_000 }, memory: '介護サービスを使いながら、週末は母に会いに行った。' },
    ],
  },
  trigger: motherTrigger,
} satisfies ExperienceScene<StoryEventDef>;
