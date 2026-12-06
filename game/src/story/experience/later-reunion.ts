import type { LifeEffect } from '../../events/life-events';
import type { LifeState } from '../../events/life-state';
import type { StoryEventDef } from '../score';
import { JH_CLUB_ID, SPORTS_CLUB_CHOICES, CULTURE_CLUB_CHOICES } from './jh-club';
import type { ExperienceScene } from './scene';

const haru = 'town.park.friend';
const cafe = 'neighbor-shop-cafe-interior';
const reunionId = 'story.later.reunion';
const mapId = reunionId + '.map';

export const LATER_REUNION_MESSAGE = {
  threadId: 'friend', id: 'later-reunion-invitation',
  text: '来月、公園で集まるんだけど、案内の地図を見てくれない？ 隣町のカフェで久しぶりに会おう。',
} as const;

export function laterHaruGreeting(life: Pick<LifeState, 'chose'>, choices: Readonly<Record<string, string>>): string {
  const chose = (id: string, choice: string) => life.chose(id, choice) || choices[id] === choice;
  if (SPORTS_CLUB_CHOICES.some(id => chose(JH_CLUB_ID, id))) return '部活帰りに通った道、まだ覚えてる？ 練習が終わる頃に公園で待っていたっけ。';
  if (CULTURE_CLUB_CHOICES.some(id => chose(JH_CLUB_ID, id))) return '文化部の発表のとき、案内が上手で迷わず行けたよ。今日の地図も見てもらえる？';
  if (chose('story.jh.club', 'none')) return '放課後によくこの辺を歩いたよね。今度も、道を知っている人がいると心強いよ。';
  return '久しぶり！ 川沿いの公園、前に待ち合わせたのを思い出してた。';
}

export const LATER_REUNION_MAP = {
  event: {
    id: mapId, title: '公園までの案内をつくる', category: 'daily', speaker: 'ハル',
    trigger: { eventKey: mapId },
    intro: [
      '駅から公園までの案内を描いてきたよ。初めて来る人は、どの辺で迷うかな？',
      'あなたが前に話していた階段の少ない道も、帰りに一緒に見に行けるよ。',
    ],
    prompt: '地図に何を書き足す？',
    choices: [
      { id: 'river', label: '橋と川沿いの目印を書き足す', result: [
        '公園へ入る橋を地図に書き足した。ハルも駅から橋までの目印を思い出してくれた。',
        '「階段のない入口も近くにあるよ。帰りに、あなたとひと回りしよう」',
      ] },
      { id: 'bench', label: '歩く途中に休めるところを示す', result: [
        '日陰のベンチと休めるカフェを書き足した。ハルは坂を避けられる道を地図に描いてくれた。',
        '集まりの下見も二人で行くことにした。前から歩きやすい道を探していたので助かった。',
      ] },
    ],
  },
  trigger: { type: 'interact', eventKey: 'optional.cafe.friend', areaIds: [cafe] },
} satisfies ExperienceScene;

const sharedMap: LifeEffect[] = [{
  kind: 'relationship', personId: haru, gain: 'medium', reason: '公園への案内を手伝い、歩きやすい道を教えてもらった',
  memory: { id: 'later.haru-map', label: 'ハルと地域の集まりの地図を見直した' },
}];

export const LATER_REUNION = {
  id: reunionId, title: 'ハルとの再会', category: 'daily', speaker: 'ハル',
  trigger: { eventKey: reunionId }, when: [{ kind: 'experienced', eventId: mapId }],
  intro: ['また一緒に出かけられるの、楽しみだね。次の集まりの連絡、どうしようか？'],
  prompt: 'ハルと次の約束を決める',
  choices: [
    { id: 'talk', label: '待ち合わせ場所と時刻を手帳に書く', result: [
      '土曜の昼に駅前で会うことにして、ハルと手帳に書いた。',
      '別れ際に、ハルが階段の少ない道を教えてくれた。駅までその道を一緒に歩いた。',
    ], score: { ties: 1 }, effects: sharedMap },
    { id: 'phone', label: 'ハルとのトークで案内を共有する', result: [
      '地図と待ち合わせの予定を、ハルとのトークで見返せるようにした。',
      'ハルに教えてもらった帰り道を歩いてみた。坂がゆるくて、次もこの道を通れそうだ。',
    ], score: { ties: 1 }, effects: sharedMap },
  ],
} satisfies StoryEventDef;

export const LATER_REUNION_CONFIRMATION = {
  threadId: 'friend', id: 'later-reunion-confirmation',
  text: '案内の地図を一緒に直してくれてありがとう。土曜のお昼、駅前に集合。帰りは階段の少ない道を通ろう。',
} as const;
