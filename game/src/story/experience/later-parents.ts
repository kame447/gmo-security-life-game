import type { InteractionDef } from '../../core/types';
import type { LifeEffect } from '../../events/life-events';
import type { StoryChoiceDef, StoryEventDef } from '../score';
import type { ExperienceScene } from './scene';

const mother = 'family.mother';
const home = 'home-family-interior';
export const LATER_PARENTS_ID = 'story.later.parents';
const greetingId = LATER_PARENTS_ID + '.greeting';
const motherTrigger = { type: 'interact', eventKey: 'home.mother', areaIds: [home] } as const;

export const LATER_PARENTS_GREETING = {
  event: {
    id: greetingId, title: '母のところへ', category: 'daily', speaker: '母', trigger: { eventKey: greetingId },
    intro: [
      '来てくれたのね。足が弱ってきて、八百屋で買い物するのが少し大変になったの。',
      'りんごか、薬局のマスクがあれば助かるわ。今はゆっくり、これからの暮らしについても話したいな。',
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

export const LATER_PARENTS_GIFTS = gifts.map(gift => {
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
    handoff: { kind: 'give', itemId: gift.itemId, unavailable: ['急がなくていいよ。ここでこれからの話もしよう。'] },
  } satisfies ExperienceScene;
  return { areaId: home, interaction, scene };
});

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

export const LATER_PARENT_LIVE_CHOICES = [LATER_PARENT_SUPPORT_CHOICE, LATER_PARENT_COMMUNITY_CHOICE];

export const LATER_PARENTS = {
  event: {
    id: LATER_PARENTS_ID, title: '母と暮らし方を考える', category: 'daily', speaker: '母',
    trigger: { eventKey: LATER_PARENTS_ID }, when: [{ kind: 'experienced', eventId: greetingId }],
    intro: [
      '今の家にも思い出があるし、できることは自分で続けたいよ。',
      '買い物に行けない日や、夜に困ったときだけ手を借りられると心強いね。',
    ],
    prompt: '母と、これからどう暮らす？',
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
