import type { InteractionDef } from '../../core/types';
import { characterLine, narrationLine } from '../../events/dialog';
import type { LifeEffect } from '../../events/life-events';
import type { LifeState } from '../../events/life-state';
import type { StoryChoiceDef, StoryEventDef } from '../score';
import type { ExperienceScene } from './scene';

const aoi = 'school.junior-high.classmate';
const cafe = 'neighbor-shop-cafe-interior';
export const WORK_PARTNER_ID = 'story.work.partner';
const greetingId = WORK_PARTNER_ID + '.greeting';
const plansId = WORK_PARTNER_ID + '.plans';

export const WORK_PARTNER_ACTOR = {
  // 通路に立たせず、南西のテーブルの空いた椅子に座らせる（試遊の指摘：席に座らない・見当たらない）。
  id: 'work-partner-aoi', kind: 'npc', name: 'アオイ', sprite: 'aoi-seated',
  x: 5, y: 8, facing: 'left', solid: true, eventKey: 'story.work.aoi',
  lines: ['こっちの席だよ。予定を並べてみよう。'],
} satisfies InteractionDef;

export function workPartnerGreeting(life: Pick<LifeState, 'chose'>, savedChoices: Readonly<Record<string, string>>): string {
  if (life.chose('story.jh.gift', 'book') || savedChoices['story.jh.gift'] === 'book') {
    return '中学の誕生日にもらった本、去年読み返したんだ。今度は私のおすすめも持ってくるね。';
  }
  if (life.chose('story.jh.gift', 'card') || savedChoices['story.jh.gift'] === 'card') {
    return '中学の誕生日にくれたカード、まだ机の引き出しにあるよ。開くとあの頃のことを思い出すんだ。';
  }
  return '今日は時間を作ってくれてありがとう。これからの話もしてみたいな。';
}

export const WORK_PARTNER_GREETING = {
  event: {
    id: greetingId, title: 'アオイと待ち合わせ', category: 'daily', speaker: 'アオイ',
    trigger: { eventKey: greetingId },
    intro: [
      narrationLine('今のチームに配属されて3年。以前から付き合っているアオイとは、仕事や休日の予定を合わせながら会い続けてきた。'),
      'こっちの席が空いてたよ。仕事や休みの予定、一緒に見てみない？',
    ],
  },
  trigger: { type: 'interact', eventKey: WORK_PARTNER_ACTOR.eventKey, areaIds: [cafe] },
} satisfies ExperienceScene;

export const WORK_PARTNER_PLANS = {
  event: {
    id: plansId, title: '二人の予定を見比べる', category: 'daily', speaker: 'アオイ',
    trigger: { eventKey: plansId },
    when: [{ kind: 'experienced', eventId: greetingId }],
    intro: ['仕事の予定と、町の読書会の案内を持ってきた。あなたが続けたいことも教えて。'],
    prompt: 'テーブルに何を並べる？',
    choices: [
      { id: 'weekdays', label: 'お互いの一週間の予定を並べる', result: [
        characterLine('帰りが遅い日は先に夕ごはんを済ませよう。忙しい週も、木曜なら一緒に帰れそう。'),
        '見比べてみると、相手に合わせなくても、空いた時間が重なる日を見つけられた。',
      ] },
      { id: 'weekend', label: '休みの日に続けたいことを書き出す', result: [
        characterLine('私は日曜の読書会に通いたいな。あなたの一人で過ごしたい時間も大切にしよう。'),
        'お互いの予定を手帳に書き込み、読書会の帰りにこの店でお茶をすることにした。',
      ] },
    ],
  },
  trigger: { type: 'interact', eventKey: 'shopping.cafe.table-south-west', areaIds: [cafe] },
} satisfies ExperienceScene;

const agreed: LifeEffect[] = [
  { kind: 'ability', ability: 'communication', gain: 'small', reason: 'アオイとお互いの予定や希望を伝え合った' },
  { kind: 'relationship', personId: aoi, gain: 'medium', reason: 'アオイとこれからの暮らし方を相談した',
    memory: { id: 'work.cafe-promise', label: 'カフェでこれからのことを話した' } },
];

export const WORK_PARTNER = {
  event: {
    id: WORK_PARTNER_ID, title: 'カフェでの約束', category: 'daily', speaker: 'アオイ',
    trigger: { eventKey: WORK_PARTNER_ID }, when: [{ kind: 'experienced', eventId: plansId }],
    intro: [
      '会える時間を先に決めておくと、お互いにやりたいことを続けやすそうだね。',
      'これからのことも、二人で決めていきたいな。今はどんなふうに考えてる？',
      narrationLine('結婚の支度は、今の手持ちの範囲で上限30万円。家具の買い足しやお祝いの内容を予算に合わせ、まずは二人でできる準備から進める。'),
    ],
    prompt: 'これからの暮らしを、どう考えている？',
    showWallet: true,
    choices: [
      { id: 'marry', label: '結婚の準備を始める（支度は手持ちの範囲で上限30万円）', result: [
        characterLine('うん。今あるものも使いながら、二人の予算に合う準備をしよう。一緒に暮らしてからも、お互いの時間を大事にしたいね。'),
        '次に会う木曜に、住まいと生活費、必要な手続きを一緒に書き出して、結婚の準備を始めることにした。',
      ], effects: agreed, payUpToBalance: true, score: { ties: 2, moneyYen: -300_000 }, memory: '大切な人と家族になった。' },
      { id: 'career', label: '今の住まいと仕事を続けながら、交際を続ける', result: [
        characterLine('うん。今は別々に暮らしながら、これからも付き合っていこう。会う時間は二人で相談しようね。'),
        '次の木曜にこの席でまた会って、仕事や読書会の話をすることにした。',
      ], effects: agreed, score: { growth: 1 }, memory: '仕事と自分の時間を大切に生きることにした。' },
    ],
  },
  trigger: { type: 'interact', eventKey: WORK_PARTNER_ACTOR.eventKey, areaIds: [cafe] },
} satisfies ExperienceScene<StoryEventDef>;

/** Show and charge the same affordable preparation budget without changing the saved evaluation catalog. */
export function workPartnerBudgetChoices(event: StoryEventDef, moneyYen: number): StoryChoiceDef[] | undefined {
  const available = Number.isFinite(moneyYen) ? Math.max(0, Math.floor(moneyYen)) : 0;
  const budget = Math.min(300_000, available);
  return event.choices?.map(choice => choice.id !== 'marry' ? choice : {
    ...choice,
    label: `結婚の準備を始める（今回の支度 ${budget.toLocaleString('ja-JP')}円）`,
    result: [
      ...choice.result,
      narrationLine(budget === 0
        ? '今回は支出をせず、今ある物を使うことと、二人の予定や手続きの確認から始める。買い足しは家計に余裕ができてから考える。'
        : `今回の支度に使うのは${budget.toLocaleString('ja-JP')}円。その範囲で用意する物を決め、買い足しやお祝いを予算に合わせる。`),
    ],
    score: { ...choice.score, moneyYen: budget === 0 ? 0 : -budget },
  });
}
