import { narrationLine, systemLine } from '../../events/dialog';
import { LATER_GAME_INITIAL_TOTAL_YEN } from '../../data/later-game';
import type { InteractionDef } from '../../core/types';
import type { LifeEffect } from '../../events/life-events';
import type { StoryChoiceDef, StoryEventDef } from '../score';
import type { ExperienceScene } from './scene';

export const LATER_CHILD_GAME_ID = 'story.later.child-game';
export const LATER_NEPHEW_GAME_ID = 'story.later.nephew-game';
export const LATER_GAME_LOCATIONS = [
  { id: 'home-family-interior', x: 10, y: 6 },
  { id: 'neighbor-home-interior', x: 7, y: 5 },
] as const;

const familyEventKey = 'story.later.game-family';
const familyTrigger = { type: 'interact', eventKey: familyEventKey, areaIds: LATER_GAME_LOCATIONS.map(area => area.id) } as const;
const approval: LifeEffect = { kind: 'flag', flag: 'later.device.approval-on' };

export function laterGameActor(location: (typeof LATER_GAME_LOCATIONS)[number], isChild: boolean): InteractionDef {
  return {
    id: 'later-game-family', kind: 'npc', name: isChild ? '子ども' : '姉',
    sprite: isChild ? 'classmate' : 'mother', eventKey: familyEventKey,
    x: location.x, y: location.y, facing: 'down', solid: true,
    lines: ['一緒に購入履歴を確かめよう。'],
  };
}

export const LATER_CHILD_GAME = {
  event: {
    id: LATER_CHILD_GAME_ID, title: '子どものゲーム課金', category: 'security', speaker: '子ども',
    trigger: { eventKey: LATER_CHILD_GAME_ID },
    intro: [
      narrationLine('アオイと家庭を築いてから年月が過ぎ、子どもも家のスマホでゲームをする年齢になった。ある日、覚えのない購入通知が届いた。'),
      '無料で始められたから、追加のステージやアイテムも同じだと思って買っちゃった。お金がかかっていたんだね。',
      systemLine('スマホのウェブで「購入履歴」を検索すると、購入内容を確認できます。端末の購入設定も確認しましょう。'),
    ],
    prompt: '購入ごとの保護者の承認は「オフ」。どうする？',
    choices: [
      { id: 'scold', label: '承認はオフのまま、ゲームを休む', result: [
        '課金の仕組みや使い方を話し合わず、端末を預かってゲームを休んでもらった。しばらくして、子どもは友達の家でこっそり遊ぶようになった。',
      ], score: { judgment: 'normal', ties: -1, moneyYen: -30_000 }, memory: '子どもの課金を叱って取り上げたが、話し合えなかった。' },
      { id: 'rules', label: '購入前の保護者の承認をオンにする', result: [
        '自分のアカウントからログアウトし、子ども用のアカウントを保護者が管理するようにした。購入前の承認もオンにした。',
        '子どもと予算と遊ぶ時間を話し合い、これまでの購入を運営に相談した。このケースでは一部を返してもらえた。',
      ], effects: [approval], score: { judgment: 'safe', ties: 1, moneyYen: -15_000 }, memory: '子どもの課金は、一緒にルールを決めて設定で防いだ。' },
      { id: 'review', label: '購入履歴を見てから戻る', defer: true, result: ['設定はそのままにした。確認できたらまた話そう。'] },
    ],
  },
  trigger: familyTrigger,
} satisfies ExperienceScene<StoryEventDef>;

export const LATER_NEPHEW_GAME = {
  event: {
    id: LATER_NEPHEW_GAME_ID, title: '甥のゲーム課金', category: 'security', speaker: '姉',
    trigger: { eventKey: LATER_NEPHEW_GAME_ID },
    intro: [
      narrationLine('実家を出て別の町で暮らす姉の子どもも大きくなり、使わなくなったスマホを譲った。しばらくして、姉から購入通知について相談が来た。'),
      'うちの子が、前にもらった端末でゲームをしていたら、購入の通知が来たの。ちょっと一緒に見てくれる？',
      'あなたのカードが、あの端末に登録されたままみたい。',
      systemLine('スマホのウェブで「購入履歴」を検索すると、購入内容を確認できます。'),
    ],
    prompt: '登録カードは「あり」。購入ごとの保護者の承認は「オフ」。どうする？',
    choices: [
      { id: 'pay', label: 'カードは登録したまま、次から連絡してもらう', result: [
        '次に買う前は声をかけてね、と話した。設定を変えないまま端末を使い続け、翌月も追加購入ができてしまった。',
        `今回の${LATER_GAME_INITIAL_TOTAL_YEN.toLocaleString('ja-JP')}円に、翌月も同じ額が加わり、支払いは合計${(LATER_GAME_INITIAL_TOTAL_YEN * 2).toLocaleString('ja-JP')}円になった。`,
      ], score: { judgment: 'normal', moneyYen: -60_000 }, memory: '甥の課金を払って済ませ、設定を見直さなかった。' },
      { id: 'settings', label: 'カードの登録を外し、購入前の承認をオンにする', result: [
        '自分のカードとアカウントを端末から外し、子ども用のアカウントを姉が保護者として管理する設定にした。',
        '購入前の承認をオンにした。甥と姉の三人で購入履歴を見ながら、必要なときはまず相談することを決めた。',
      ], effects: [approval, { kind: 'flag', flag: 'later.device.card-removed' }],
      score: { judgment: 'safe', ties: 1, moneyYen: -30_000 }, memory: '甥の課金をきっかけに、カードを外して設定を見直した。' },
      { id: 'review', label: '購入履歴を見てから戻る', defer: true, result: ['設定はそのままにした。確認できたらまた話そう。'] },
    ],
  },
  trigger: familyTrigger,
} satisfies ExperienceScene<StoryEventDef>;

/** New decisions count the charge already found, separately from the response to it. */
export const LATER_CHILD_GAME_LIVE_CHOICES: StoryChoiceDef[] = LATER_CHILD_GAME.event.choices.map(choice => {
  if (choice.id === 'review') return choice;
  if (choice.id === 'scold') return {
    ...choice, id: 'pause-device', result: [
      '端末を預かり、いったんゲームを休んでもらった。これまでの購入分は支払うことになった。',
      '購入の承認はオフのまま残っている。端末を返す前に、課金の仕組みと購入設定を一緒に確かめる必要がある。',
    ], score: { ...choice.score, damage: true, response: false },
    memory: '子どもの課金が分かりゲームを休みにしたが、購入設定の見直しは見送った。',
  };
  return { ...choice, id: 'configure-approval', score: { ...choice.score, damage: true, response: true },
    memory: '子どもの購入が分かり、保護者の承認設定を見直して運営に相談した。' };
});

export const LATER_NEPHEW_GAME_LIVE_CHOICES: StoryChoiceDef[] = LATER_NEPHEW_GAME.event.choices.map(choice => {
  if (choice.id === 'review') return choice;
  return { ...choice, id: choice.id === 'pay' ? 'leave-card' : 'remove-card',
    score: { ...choice.score, damage: true, response: choice.id === 'settings' } };
});
