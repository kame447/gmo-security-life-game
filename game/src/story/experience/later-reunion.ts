import type { LifeEffect } from '../../events/life-events';
import type { LifeState } from '../../events/life-state';
import type { StoryEventDef } from '../score';
import { JH_CLUB_ID, SPORTS_CLUB_CHOICES, CULTURE_CLUB_CHOICES } from './jh-club';
import type { ExperienceScene } from './scene';

const haru = 'town.park.friend';
const cafe = 'neighbor-shop-cafe-interior';
const reunionId = 'story.later.reunion';
const mapId = reunionId + '.map';
/** Cafe shift answers (student shifts and the employed route's helping days). */
const CAFE_SHIFT_CHOICES = ['many', 'few', 'help-often', 'help-sometimes'];
const meetingTime = '来月最初の土曜の昼';

export const LATER_REUNION_MESSAGE = {
  threadId: 'friend', id: 'later-reunion-invitation',
  text: `${meetingTime}に公園で集まりがあるんだ。その案内の地図を見てほしいから、先に隣町のカフェで久しぶりに会えない？`,
} as const;

export function laterHaruGreeting(life: Pick<LifeState, 'chose'>, choices: Readonly<Record<string, string>>): string {
  const chose = (id: string, choice: string) => life.chose(id, choice) || choices[id] === choice;
  if (chose('story.later.week', 'photo')) return '送ってくれた町の写真、よかったよ。公園への案内にも、あんな目印があると初めての人に伝わりそう。';
  if (chose('story.later.week', 'walk')) return 'この前誘ってくれた散歩、一緒に行こう。公園の集まりに来る人にも、歩きやすい道を案内したいんだ。';
  if (CAFE_SHIFT_CHOICES.some(id => chose('story.univ.part-time', id))) return 'このカフェ、昔マスターを手伝っていたところだよね。久しぶりに来ると、少し懐かしくならない？';
  if (SPORTS_CLUB_CHOICES.some(id => chose(JH_CLUB_ID, id))) return '中学の頃は運動部だったよね。今でも体を動かすことはある？';
  if (CULTURE_CLUB_CHOICES.some(id => chose(JH_CLUB_ID, id))) return '中学の頃は文化部だったよね。今でも何か作ったりしてる？';
  if (chose('story.jh.club', 'none')) return '中学の頃は帰宅部だったよね。今はどんなふうに時間を過ごしてる？';
  return '久しぶり！ またこうして話せるなんてうれしいよ。';
}

export const LATER_REUNION_MAP = {
  event: {
    id: mapId, title: '公園までの案内をつくる', category: 'daily', speaker: 'ハル',
    trigger: { eventKey: mapId },
    intro: [
      '駅から公園までの案内を描いてきたよ。初めて来る人は、どの辺で迷うかな？',
      '階段の少ない道もあるから、帰りに一緒に見に行かない？',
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
      `${meetingTime}に駅前で会うことにして、ハルと手帳に書いた。`,
      'ハルが階段の少ない道を地図で教えてくれた。帰りはその道を一緒に歩こうと話した。',
    ], score: { ties: 1 }, effects: sharedMap },
    { id: 'phone', label: 'ハルとのトークで待ち合わせを確認する', result: [
      `${meetingTime}の待ち合わせと帰り道の相談を、ハルとのトークで見返せるようにした。`,
      '地図を見ながら、帰りはハルに教えてもらった階段の少ない道を通ろうと話した。',
    ], score: { ties: 1 }, effects: sharedMap },
  ],
} satisfies StoryEventDef;

export const LATER_REUNION_CONFIRMATION = {
  threadId: 'friend', id: 'later-reunion-confirmation',
  text: `案内の地図を一緒に直してくれてありがとう。${meetingTime}、駅前に集合。帰りは階段の少ない道を通ろう。`,
} as const;
