/**
 * 幼少期の仮サンプル（イベント基盤の動作確認用）と、公園のハルとの過ごし方の老後版。採用・数値は未決定。
 * SEC-001〜015 の採用を決めるものではない。docs/events/ の候補とも別扱い。
 *
 * stat 'friendship'（交友）は仮の名前で、値の範囲や使い道は未決定。
 */
import { characterLine, narrationLine } from '../dialog';
import type { LifeEventDef } from '../life-events';

/** 中学の入学式。これより前を子どものころとして扱う。 */
const JUNIOR_HIGH_ENTRANCE = 'story.jh.entrance';
/**
 * 社会人の終わりごろ（入社5年目の転職の誘い）。これを終えた後（中年・老後）は、年相応の過ごし方にする。
 * 旧版のストーリー（STORY_EVENTS）にもある出来事を使い、どちらの起動でも定義の検証を通す。
 */
const LATE_WORK_EVENT = 'story.work.job-offer';

export const CHILDHOOD_SAMPLE_EVENTS: readonly LifeEventDef[] = [
  {
    id: 'sample.park-play',
    title: '公園で何をして遊ぶ？',
    category: 'daily',
    trigger: { eventKey: 'park.friend' },
    // 鬼ごっこや砂場は子どものころだけ。大人になってから出ないようにする（2026-12-08 の試遊の指摘）。
    when: [{ kind: 'experienced', eventId: JUNIOR_HIGH_ENTRANCE, value: false }],
    intro: ['あ、来た来た！ 一緒に遊ぼう！'],
    prompt: '何をして遊ぶ？',
    choices: [
      {
        id: 'tag', label: '鬼ごっこ',
        // 地の文はハルの台詞にせず、話者「結果」で出す。
        result: [characterLine('待て待て〜！'), narrationLine('たくさん走って、くたくたになった。'),
          narrationLine('友達ともっと仲良くなれた気がする。')],
        effects: [
          { kind: 'stat', stat: 'friendship', add: 1 },
          { kind: 'ability', ability: 'fitness', gain: 'small', reason: 'ハルと鬼ごっこ' },
          { kind: 'relationship', personId: 'town.park.friend', gain: 'small',
            memory: { id: 'park.tag', label: '公園で鬼ごっこ' }, reason: 'ハルと鬼ごっこ' },
        ],
      },
      {
        id: 'sandbox', label: '砂場でお城作り',
        result: [narrationLine('二人で大きなお城を作った。'), characterLine('明日も続きをしようね！')],
        effects: [
          { kind: 'stat', stat: 'friendship', add: 1 },
          { kind: 'ability', ability: 'creativity', gain: 'small', reason: 'ハルと砂のお城作り' },
          { kind: 'relationship', personId: 'town.park.friend', gain: 'small',
            memory: { id: 'park.sandcastle', label: '砂場でお城作り' }, reason: 'ハルと砂のお城作り' },
        ],
      },
      {
        id: 'go-home', label: '今日は帰る',
        result: [characterLine('そっか、また今度ね！'), narrationLine('友達は少し残念そうだった。')],
      },
    ],
  },
  {
    id: 'sample.tablet-ad',
    title: 'タブレットの「おめでとう！」',
    category: 'security',
    trigger: { eventKey: 'home.tablet' },
    intro: [
      'タブレットで動画を見ていたら、画面が切り替わった。',
      '「おめでとう！ あなたが100万人目！ ここをタップしてプレゼントをもらおう！」',
    ],
    prompt: 'どうする？',
    choices: [
      {
        id: 'ask-parent', label: 'お母さんに聞く',
        result: ['「これは人をだまそうとする広告かもしれないね。」', '「教えてくれてありがとう。」'],
        effects: [{ kind: 'flag', flag: 'asked-adult-about-ad' }],
      },
      {
        id: 'tap', label: 'タップしてみる',
        result: ['「名前と住所を入れてね」と出てきた。', 'なんだか怖くなって、画面を閉じた。'],
        effects: [{ kind: 'flag', flag: 'tapped-suspicious-ad' }],
      },
      {
        id: 'close', label: '閉じて動画を見る',
        result: ['広告を閉じて、動画の続きを見た。'],
      },
    ],
  },
  // 過去の選択で台詞が変わる例（選択肢なしの追いかけ会話）。
  {
    id: 'sample.tablet-ad-followup-tapped',
    title: 'お母さんとの話（タップした）',
    category: 'security',
    trigger: { eventKey: 'home.mother' },
    when: [{ kind: 'chose', eventId: 'sample.tablet-ad', choiceId: 'tap' }],
    intro: [
      'さっきタブレットで何かあった？',
      '「名前や住所を入れて」と出たら、入れる前に教えてね。',
      '教えてくれたら、一緒に確かめるからね。',
    ],
  },
  {
    id: 'sample.tablet-ad-followup-asked',
    title: 'お母さんとの話（聞いた）',
    category: 'security',
    trigger: { eventKey: 'home.mother' },
    when: [{ kind: 'chose', eventId: 'sample.tablet-ad', choiceId: 'ask-parent' }],
    intro: ['さっきは聞いてくれて助かったよ。', '変だなと思ったら、またいつでも聞いてね。'],
  },
  {
    // 中年・老後に公園でハルと会ったときの過ごし方（2026-12-08 の試遊の指摘：年を取ってから砂遊びや鬼ごっこは不自然）。
    id: 'sample.park-play.later',
    title: '公園でハルと何をする？',
    category: 'daily',
    trigger: { eventKey: 'park.friend' },
    when: [{ kind: 'experienced', eventId: LATE_WORK_EVENT }],
    intro: ['おっ、来たね。せっかくだし、少し体を動かしていかない？'],
    prompt: '何をして過ごす？',
    choices: [
      {
        id: 'putter-golf', label: 'パターゴルフ',
        result: [narrationLine('芝生のコースで、ハルと交代でボールを打った。'), characterLine('今のはうまく入ったね！ 次は負けないよ。'),
          narrationLine('ほどよく体を動かして、気持ちのいい汗をかいた。')],
        effects: [
          { kind: 'stat', stat: 'friendship', add: 1 },
          { kind: 'ability', ability: 'fitness', gain: 'small', reason: 'ハルとパターゴルフ' },
          { kind: 'relationship', personId: 'town.park.friend', gain: 'small',
            memory: { id: 'park.putter-golf', label: '公園でパターゴルフ' }, reason: 'ハルとパターゴルフ' },
        ],
      },
      {
        id: 'bench-talk', label: 'ベンチで昔の話をする',
        result: [narrationLine('ベンチに並んで座り、子どものころにこの公園で遊んだ話をした。'),
          characterLine('あのころは、日が暮れるまで走り回ってたよね。'), narrationLine('懐かしい話に、気持ちがほっと和らいだ。')],
        effects: [
          { kind: 'stat', stat: 'friendship', add: 1 },
          { kind: 'ability', ability: 'communication', gain: 'small', reason: 'ハルと昔の話をした' },
          { kind: 'relationship', personId: 'town.park.friend', gain: 'small',
            memory: { id: 'park.old-days', label: '公園のベンチで昔話' }, reason: 'ハルと昔の話をした' },
        ],
      },
      {
        id: 'go-home', label: '今日は帰る',
        result: [characterLine('そっか、また今度ね。'), narrationLine('ハルは手を振って見送ってくれた。')],
      },
    ],
  },
];
