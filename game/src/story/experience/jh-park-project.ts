import { characterLine } from '../../events/dialog';
import type { LifeEffect } from '../../events/life-events';
import type { StoryStage } from '../config';
import type { StoryChoiceDef, StoryEventDef } from '../score';
import type { ExperienceRegistration, RegisteredExperienceScene } from './registry';

export const JH_PARK_NOTEBOOK_ID = 'story.optional.jh.park-notebook';
export const JH_PARK_PROJECT_ID = 'story.optional.jh.park-project';
export const JH_PARK_CATCH_ID = 'catch';
export const HS_PARK_MAP_ID = 'story.optional.hs.park-map';
export const HS_PARK_GUIDE_ID = 'story.optional.hs.park-guide';
/** キャッチボールを選んだ人向けの同じ準備。選択肢 ID と効果は HS_PARK_GUIDE_ID と同じ。 */
export const HS_PARK_GUIDE_CATCH_ID = 'story.optional.hs.park-guide-catch';

const memory = (id: string, label: string): LifeEffect => ({
  kind: 'relationship', personId: 'town.park.friend', gain: 'small',
  reason: label, memory: { id, label },
});
const later: StoryChoiceDef = {
  id: 'later', label: '今日はまた今度', defer: true,
  result: ['うん、また時間があるときにやろう！'],
};

/** 以前は「ノートを見せる」で始めていた。旧セーブの履歴を読めるよう定義だけ残し、新しくは入口に出さない。 */
const notebook: StoryEventDef = {
  id: JH_PARK_NOTEBOOK_ID, title: 'ハルにノートを見せる', category: 'daily',
  trigger: { eventKey: JH_PARK_NOTEBOOK_ID }, speaker: 'ハル',
  intro: ['入学の準備で買ったノートだね。公園で遊ぶ計画に使えそう！', '何をして遊ぶか考えたくなったら、もう一度声をかけてね。'],
};

/** 旧セーブが記録した選択。新しくは出さず、振り返りと評価のためにだけ残す。 */
const legacyChoices: StoryChoiceDef[] = [
  {
    id: 'map', label: 'ノートに公園の地図を描く',
    result: ['選んだ目印を見比べて、ノートに描いた。', characterLine('これなら初めて来る友達にも分かるね！')],
    effects: [
      { kind: 'ability', ability: 'creativity', gain: 'small', reason: '公園の目印を地図にまとめた' },
      memory('jh.park.map', 'ハルと公園の地図を描いた'),
    ],
    score: { growth: 1 }, memory: '中学で、ハルと公園の地図をノートに描いた。',
  },
  {
    id: 'organize', label: 'みんなが遊べる順番を相談する',
    result: ['ハルと、走る遊びが好きな子もゆっくり遊びたい子も参加できる順番を考えた。', characterLine('みんなに声をかけるのが楽しみだね！')],
    effects: [
      { kind: 'ability', ability: 'communication', gain: 'small', reason: '友達の希望を聞いて遊ぶ順番を考えた' },
      memory('jh.park.organize', 'ハルとみんなで遊ぶ順番を考えた'),
    ],
    score: { ties: 1 }, memory: '中学で、ハルとみんなが遊べる順番を考えた。',
  },
];

const park: StoryEventDef = {
  id: JH_PARK_PROJECT_ID, title: 'ハルと公園でキャッチボール', category: 'daily',
  trigger: { eventKey: JH_PARK_PROJECT_ID }, speaker: 'ハル',
  intro: [
    'あ、来てくれたんだ！ 家からボールを持ってきたよ。',
    '天気もいいし、広いところでキャッチボールしない？',
  ],
  prompt: 'ハルとボールを投げ合う？',
  choices: [
    {
      id: JH_PARK_CATCH_ID, label: 'キャッチボールをする',
      result: [
        'ハルと向かい合って、何度かボールを投げ合った。', characterLine('ナイスボール！ 体を動かすと気持ちいいね。'),
        '少し息が上がって、ベンチで並んで休んだ。', characterLine('この前の雨で、川沿いの道が水たまりだらけだったよね。'),
        '空が夕方の色になってきた。', characterLine('そろそろ帰ろうか。また遊ぼうね！'), 'ハルと手を振って別れた。',
      ],
      effects: [
        { kind: 'ability', ability: 'fitness', gain: 'small', reason: '公園でハルとキャッチボールをした' },
        memory('jh.park.catch', 'ハルとキャッチボールをした'),
      ],
      score: { ties: 1 }, memory: '中学で、公園でハルとキャッチボールをして、帰りに話した。',
    },
    later,
    // 旧セーブの記録と高校の続き（条件）が参照する。新しい操作画面には出さない。
    ...legacyChoices,
  ],
};

const map: StoryEventDef = {
  id: HS_PARK_MAP_ID, title: '本屋で町の案内を考える', category: 'daily',
  trigger: { eventKey: HS_PARK_MAP_ID }, speaker: '本を探す友達',
  when: [{ kind: 'chose', eventId: JH_PARK_PROJECT_ID, choiceId: 'map' }],
  intro: [
    '中学のころ、公園の地図を描いていたんだって？ そのノート、見せて。',
    '町の案内本には、目印を大きく描いた地図と、歩きやすい道を詳しく書いた地図があるね。',
  ],
  prompt: '自分ならどんな案内を作る？',
  choices: [
    {
      id: 'landmarks', label: '目印を大きく描く',
      result: ['駅や建物の形が伝わる案内をノートに描いた。', '初めて来る人に分かりやすいか、友達に見てもらった。'],
      effects: [{ kind: 'ability', ability: 'creativity', gain: 'small', reason: '町の目印を分かりやすく描いた' }],
      score: { growth: 1 }, memory: '高校で、中学の公園の地図を思い出して町の案内を作った。',
    },
    {
      id: 'walkable', label: '歩きやすい道を友達と考える',
      result: ['途中で休める場所や、通りやすい道を友達と見比べた。', '相手の歩く速さや事情によって、便利な道が違うことに気づいた。'],
      effects: [{ kind: 'ability', ability: 'living', gain: 'small', reason: '休憩場所と歩きやすい道を比べた' }],
      score: { ties: 1 }, memory: '高校で、友達と誰でも歩きやすい町の案内を考えた。',
    },
    later,
  ],
};

const guideBase: Pick<StoryEventDef, 'category' | 'speaker' | 'prompt' | 'choices'> = {
  category: 'daily', speaker: 'ハル',
  prompt: 'どうやって新入生を迎える？',
  choices: [
    {
      id: 'pair', label: '新入生と先輩が話せる組を考える',
      result: ['興味が近い人どうしで話せるように組を考えた。', characterLine('ひとりで来た子も入りやすくなりそうだね。')],
      effects: [{ kind: 'ability', ability: 'communication', gain: 'small', reason: '新入生が話しやすい組を考えた' }],
      score: { ties: 1 }, memory: '高校で、ハルと新入生が話しやすい組を考えた。',
    },
    {
      id: 'setup', label: '活動場所と道具の準備を分担する',
      result: ['ノートに必要な道具を書き、準備する場所と担当を整理した。', characterLine('当日は落ち着いて迎えられそうだ。')],
      effects: [{ kind: 'ability', ability: 'living', gain: 'small', reason: '活動場所と道具の分担を整理した' }],
      score: { growth: 1 }, memory: '高校で、ハルと新入生を迎える道具と場所を準備した。',
    },
    later,
  ],
};

const guide: StoryEventDef = {
  ...guideBase, id: HS_PARK_GUIDE_ID, title: 'ハルと新入生を迎える準備',
  trigger: { eventKey: HS_PARK_GUIDE_ID },
  when: [{ kind: 'chose', eventId: JH_PARK_PROJECT_ID, choiceId: 'organize' }],
  intro: [
    '中学の公園で、みんなが参加できる遊びを考えたよね。今度は新入生が来るんだ。',
    'あのノートを見ながら、はじめて来る人が安心して活動できるように準備しよう。',
  ],
};

/** キャッチボールを選んだ人向け。ノートには触れない。 */
const guideCatch: StoryEventDef = {
  ...guideBase, id: HS_PARK_GUIDE_CATCH_ID, title: 'ハルと新入生を迎える準備',
  trigger: { eventKey: HS_PARK_GUIDE_CATCH_ID },
  when: [{ kind: 'chose', eventId: JH_PARK_PROJECT_ID, choiceId: JH_PARK_CATCH_ID }],
  intro: [
    '中学のころ、公園でよくキャッチボールしたよね。今度は新入生が来るんだ。',
    'はじめて来る人が安心して活動できるように、一緒に準備しよう。',
  ],
};

export function parkProjectRegistration(stages: readonly StoryStage[]): ExperienceRegistration {
  const at = (stageId: string) => ({
    stageId,
    stepIds: stages.find(stage => stage.id === stageId)?.steps.map(step => step.eventId) ?? [],
  });
  const scene = (event: StoryEventDef, stageId: string, eventKey: string,
    areaIds: readonly string[]): RegisteredExperienceScene => ({
    mode: 'preparation', at: at(stageId),
    scene: { event, trigger: { type: 'interact', eventKey, areaIds } },
  });
  return {
    events: [notebook, park, map, guide, guideCatch],
    scenes: [
      scene(park, 'junior-high', 'park.friend', ['town-main']),
      scene(map, 'high-school', 'optional.bookstore.friend', ['shop-bookstore-interior', 'neighbor-shop-bookstore-interior']),
      scene(guide, 'high-school', 'school.high.club', ['high-school-gym-interior']),
      scene(guideCatch, 'high-school', 'school.high.club', ['high-school-gym-interior']),
    ],
  };
}
