import type { LifeState } from '../../events/life-state';
import { characterLine, narrationLine } from '../../events/dialog';
import type { LifeEffect } from '../../events/life-events';
import type { AbilityId, PersonId } from '../../life';
import type { StoryEventDef } from '../score';
import { HS_AOI, HS_HARU } from './hs-career';

export const HS_FESTIVAL_ID = 'story.hs.festival';
export const HS_FESTIVAL_MATERIALS_ID = 'story.hs.festival-materials';
export const HS_CHORES_ID = 'story.optional.hs.chores';
export const HS_TRIP_ID = 'story.hs.trip';
export const HS_CLUB_SPORTS_ID = 'story.hs.club-sports';
export const HS_CLUB_CULTURE_ID = 'story.hs.club-culture';
export const HS_PART_TIME_ID = 'story.hs.part-time';
export const HS_PART_TIME_MANAGER_ID = 'story.hs.part-time.manager';
/** 店内に置くお客さん（初シフトの間だけ）。 */
export const HS_PART_TIME_CUSTOMER_KEY = 'story.hs.part-time.customer';
/** 初シフトの給与（円）。ひと月後の給料日にまとめて受け取る。 */
export const HS_PART_TIME_WAGE_YEN = 30_000;
export const HS_FESTIVAL_PLAN_CHOICES = ['cafe-plan', 'play-plan'] as const;

const ability = (name: AbilityId, reason: string): LifeEffect => ({ kind: 'ability', ability: name, gain: 'small', reason });
const together = (personId: PersonId, id: string, label: string): LifeEffect =>
  ({ kind: 'relationship', personId, gain: 'small', reason: label, memory: { id, label } });

const daily = (id: string, def: Omit<StoryEventDef, 'id' | 'category' | 'trigger'>): StoryEventDef =>
  ({ ...def, id, category: 'daily', trigger: { eventKey: id } });

export const HS_FESTIVAL = daily(HS_FESTIVAL_ID, {
  title: 'クラスの文化祭', speaker: 'アオイ',
  intro: ['クラスの出し物を決めるよ。喫茶店ならメニュー、劇なら小道具を一緒に作るところから始めたい。'],
  prompt: '何を提案する？',
  choices: [
    { id: 'cafe', label: '喫茶店。メニューをみんなで作る', result: [characterLine('甘いのとしょっぱいの、どっちも入れようか。紙とペンを用意するね。')],
      effects: [ability('living', '文化祭のメニューを考えた')], score: { ties: 1 }, memory: '文化祭で、クラスの喫茶店を大盛況にした。' },
    { id: 'play', label: '劇。小道具をみんなで作る', result: [characterLine('遠くからでも何か分かる道具がほしいね。紙とペンを用意するよ。')],
      effects: [ability('creativity', '文化祭の舞台を考えた')], score: { growth: 1, ties: 1 } },
    { id: 'cafe-plan', label: '喫茶店。メニューと注文の流れを考える',
      result: [characterLine('まずは入口の案内と注文票を用意しよう。お客さんが来たら、番号で注文を確かめる係が必要だね。')],
      effects: [ability('living', '文化祭のメニューを考えた')], score: { ties: 1 },
      memory: '文化祭の企画で、クラス喫茶店を提案して準備を始めた。' },
    { id: 'play-plan', label: '劇。小道具と場面転換を考える',
      result: [characterLine('入口の案内と、場面ごとの合図を用意しよう。袖で小道具を渡す係も相談したいね。')],
      effects: [ability('creativity', '文化祭の舞台を考えた')], score: { growth: 1, ties: 1 },
      memory: '文化祭の企画で、クラス劇を提案して準備を始めた。' },
  ],
});

/** Preview only: both designs and all material routes remain available at every ability level. */
export function festivalBoardPlan(life: Pick<LifeState, 'chose' | 'ability'>) {
  const title = highSchoolFestivalPlan(life) === 'cafe' ? 'クラス喫茶店'
    : highSchoolFestivalPlan(life) === 'play' ? 'クラス劇' : '文化祭の出し物';
  return { title, prepared: life.ability('creativity') >= 3 };
}

export function highSchoolFestivalPlan(life: Pick<LifeState, 'chose'>): 'cafe' | 'play' | undefined {
  if (life.chose(HS_FESTIVAL_ID, 'cafe') || life.chose(HS_FESTIVAL_ID, 'cafe-plan')) return 'cafe';
  if (life.chose(HS_FESTIVAL_ID, 'play') || life.chose(HS_FESTIVAL_ID, 'play-plan')) return 'play';
  return undefined;
}

export const HS_FESTIVAL_MATERIALS = daily(HS_FESTIVAL_MATERIALS_ID, {
  title: '文化祭の案内板を作る', speaker: 'アオイ',
  intro: ['案内板の下書きを作ろう。入口からでも文字が読めるかな？ 持ってきたノートでも、教室に残っている紙でも作れるよ。'],
  prompt: '何に下書きする？',
  choices: [
    { id: 'notebook', label: '持ってきたノートで下書きする', result: ['ページを開いて形を描き、離れて見た子の意見で文字を大きくした。', '下書きをもとに案内板を仕上げた。当日は入口に立てることにした。'],
      effects: [ability('creativity', '下書きを読みやすく整えた'), together(HS_AOI, 'hs.festival.with-aoi', '文化祭でアオイと下書きを仕上げた')], score: { growth: 1, ties: 1 } },
    { id: 'stock', label: '教室にある紙を使って下書きする', result: ['アオイと大きめの紙を選んだ。余った紙も他の班に渡せた。', '下書きをもとに案内板を仕上げた。当日は入口に立てることにした。'],
      effects: [ability('living', '教室の材料を分け合った'), together(HS_AOI, 'hs.festival.with-aoi', '文化祭でアオイと下書きを仕上げた')], score: { growth: 1, ties: 1 } },
  ],
});

export const HS_DAILY_EVENTS = [
  HS_FESTIVAL, HS_FESTIVAL_MATERIALS,
  daily(HS_TRIP_ID, {
    title: '修学旅行', speaker: 'ハル',
    intro: ['おはよう。しおりと荷物は持った？ みんな駅にそろったね。出発前に、班の回り方を最後に確認しよう。'],
    prompt: '自由時間はどう回る？',
    choices: [
      { id: 'plan', label: 'しおりの地図と時刻表に沿って回る', result: [
        characterLine('駅までの道を先に確認できて助かったよ。おやつ休憩もできたね！'),
        characterLine('旅館でみんなと夜まで話したのも楽しかったね。'),
        characterLine('これで修学旅行も終わりだね。また学校で会おう。'),
      ],
        effects: [ability('living', 'ハルと旅行の順路を考えた'), together(HS_HARU, 'hs.trip.with-haru', '修学旅行でハルと地図を見た')], score: { growth: 1, ties: 1 },
        memory: '修学旅行で班の計画を立て、みんなを案内した。' },
      { id: 'follow', label: '集合時刻を守り、班の希望に合わせて回る', result: [
        characterLine('みんなが行きたい所を回れてよかった。お菓子もおいしかったね！'),
        characterLine('旅館でみんなと夜まで話したのも楽しかったね。'),
        characterLine('これで修学旅行も終わりだね。また学校で会おう。'),
      ],
        effects: [ability('communication', '班の希望をまとめた'), together(HS_HARU, 'hs.trip.with-haru', '修学旅行でハルと自由時間を過ごした')], score: { ties: 1 } },
    ],
  }),
  daily(HS_CLUB_SPORTS_ID, {
    title: '運動部の大会', speaker: 'ハル',
    intro: ['大会まで練習できるのはあと何回か。放課後、今いちばん気になるところを一緒に見よう。'],
    prompt: 'どこを練習する？',
    choices: [
      { id: 'practice', label: '会場での動き方を何度か通してみる', result: ['一度通して迷う場所に気づき、ハルと合図を決めた。', '本番では最後まで声をかけ合い、チームは地区大会を勝ち抜いた。'],
        effects: [ability('fitness', 'ハルと大会の練習をした'), together(HS_HARU, 'hs.club.sports', 'ハルと大会の合図を決めた')], score: { growth: 1, ties: 1 },
        memory: '高校の大会で、仲間と地区大会を勝ち抜いた。' },
      { id: 'balance', label: '短い練習のあと、テストの勉強をする', result: ['試合の動きを短く確認した。ハルが時間を計ってくれて、勉強にも間に合った。'],
        effects: [ability('study', '練習時間と勉強時間を分けた'), together(HS_HARU, 'hs.club.sports', 'ハルと練習時間を工夫した')], score: { growth: 1 } },
    ],
  }),
  daily(HS_CLUB_CULTURE_ID, {
    title: '部活の展示', speaker: 'アオイ',
    intro: ['部の展示の候補、二つあるんだ。見に来た子にも少し触ってもらえると楽しそう。'],
    prompt: 'どちらを用意する？',
    choices: [
      { id: 'game', label: '作ったゲームを触ってもらう', result: ['アオイに遊んでもらい、初めてでも迷わないよう説明の順を直した。当日は遊びたい人の行列ができた。'],
        effects: [ability('creativity', '部のゲームを遊びやすくした'), together(HS_AOI, 'hs.club.culture', 'アオイと部の展示を準備した')], score: { growth: 1, ties: 1 },
        memory: '文化祭で、仲間と作ったゲームに行列ができた。' },
      { id: 'paper', label: '町の昔と今を見比べる展示を作る', result: ['アオイと今の写真を並べた。公園の近所のおばあさんが、昔の写真を持って来てくれた。'],
        effects: [ability('communication', '町の昔の様子を聞いた'), together(HS_AOI, 'hs.club.culture', 'アオイと部の展示を準備した'),
          together('town.neighborhood.grandma', 'hs.club.town-album', '部の展示で町の古い写真を見せてもらった')], score: { ties: 1 } },
    ],
  }),
  // 初シフトはマップで体験する：店長に声をかけ、レジに立ち、お客さんと話して終える。値札の照合や選択はしない。
  daily(HS_PART_TIME_MANAGER_ID, {
    title: '初めてのシフト（店長の説明）', speaker: '店長',
    intro: ['今日が最初のシフトだね。よろしく。', 'お客さんが来たら、「いらっしゃいませ」と言って商品を受け取り、金額を伝えるだけで大丈夫。分からないことは、横にいる先輩に聞いてね。',
      'ほら、さっそくお客さんがレジに来たよ。レジの前に立って、話しかけてみて。'],
  }),
  daily(HS_PART_TIME_ID, {
    title: '初めてのアルバイト', speaker: 'お客さん',
    intro: [characterLine('すみません、これをお願いします。'),
      narrationLine('菓子パンを受け取り、レジを打って金額を伝えた。お釣りを渡すと、お客さんはにっこり笑った。'),
      characterLine('ありがとう。この店、学校の帰りに寄りやすくて助かります。'),
      narrationLine('「ありがとうございました」と見送ると、店長がうなずいた。初日のシフトはここで終わり。'),
      narrationLine('その後も学校に合わせてシフトを続けた。ひと月後の給料日、明細を確かめて30,000円を受け取った。')],
    effects: [ability('communication', '店長に教わってレジに立った')],
  }),
  daily(HS_CHORES_ID, {
    title: '週末の家の手伝い', speaker: '母',
    intro: ['庭と車が気になってね。もし時間があれば、私は庭をやるから車の掃除をお願いしてもいい？'],
    prompt: '週末はどう過ごす？',
    choices: [
      { id: 'help', label: '車の掃除を引き受ける（お小遣い3,000円）', result: ['バケツと布を用意して車を拭いた。終わってから、庭が片付いた母とひと休みした。', '母からお小遣いを受け取った。'],
        effects: [ability('living', '母と家の用事を分担した'), together('family.mother', 'hs.chores', '高校の週末、母と家の用事を分担した')], score: { moneyYen: 3_000 },
        memory: '高校の週末、家の手伝いでお小遣いをもらった。' },
      { id: 'skip', label: '今日は自分の予定を優先する', result: [characterLine('わかった。また時間が合ったときにね。')] },
    ],
  }),
] as const;
