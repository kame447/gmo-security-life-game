import type { StoryPlace, StoryStep } from '../config';
import type { StoryChoiceDef, StoryEventDef } from '../score';
import type { LifeEffect } from '../../events/life-events';
import { characterLine, narrationLine, type DialogLine } from '../../events/dialog';
import type { AbilityId, PersonId } from '../../life';
import { HIGH_SCHOOL_LOCATIONS as H } from '../../world/school-layout';
import { createHighSchoolClassroom, createSchoolGym } from '../../world/school-campus';
import { HS_AOI, HS_HARU } from './hs-career';
import { HS_CLUB_CULTURE_ID, HS_CLUB_SPORTS_ID, HS_FESTIVAL_ID, HS_PART_TIME_ID } from './hs-daily';
import type { InteractionDef, ObjectDef } from '../../core/types';
import type { Facing } from '../../core/coords';
import { CULTURE_CLUB_CHOICES, SPORTS_CLUB_CHOICES } from './jh-club';
import type { ExperiencePlacement, ExperienceRegistration, RegisteredExperienceScene } from './registry';

export const HS_SCHOOL_LIFE = {
  lesson: 'story.hs.lesson',
  activity: 'story.hs.activity',
  freeTime: 'story.hs.free-time',
  badminton: 'story.hs.club-badminton',
  tableTennis: 'story.hs.club-table-tennis',
  photography: 'story.hs.club-photography',
  lightMusic: 'story.hs.club-light-music',
  art: 'story.hs.club-art',
  music: 'story.hs.club-music',
  tripPlan: 'story.hs.trip-plan',
  festivalDay: 'story.hs.festival-day',
} as const;

export const HS_SELECTABLE_ACTIVITY_IDS = [
  'badminton', 'table-tennis', 'photography', 'light-music', 'part-time', 'free',
] as const;

const daily = (id: string, def: Omit<StoryEventDef, 'id' | 'category' | 'trigger'>): StoryEventDef =>
  ({ ...def, id, category: 'daily', trigger: { eventKey: id } });
const ability = (name: AbilityId, reason: string): LifeEffect =>
  ({ kind: 'ability', ability: name, gain: 'small', reason });
const together = (personId: PersonId, id: string, label: string): LifeEffect =>
  ({ kind: 'relationship', personId, gain: 'small', reason: label, memory: { id, label } });

export const HS_LESSON = daily(HS_SCHOOL_LIFE.lesson, {
  title: '高校で初めての「情報」の授業', speaker: '高校の担任',
  // 授業の流れ（科目と目的→先生の説明→練習問題→操作・相談→授業の終わり）。問題は練習として最後に出す（2026-12-08 の利用者の指摘）。
  intro: ['はい、プリントをどうぞ。「情報」の授業では、データを読み取って、根拠を持って判断する練習をしていきます。',
    '今日は文化祭の模擬店を例にします。お店でまず目に入るのは売上。売上は「1個の売値×売れた個数」で求めます。',
    'でも、材料にもお金がかかります。手元に残るのは「売上−材料費」。売上が多い案が、多く残る案とは限りません。',
    'もう一つ。売れる個数は、始める前は予想です。予想を使うときは「予想どおり売れたら」と条件をつけて説明しましょう。',
    'では、実際に解いてみよう。プリントの二つの案を比べてください。一人で計算しても、隣の人と相談しても、図にしてもかまいません。'],
  prompt: 'どう取り組む？',
  choices: [
    { id: 'solve', label: '表の数を比べ、問題を順番に解く',
      result: ['表の単位を確かめ、分かったことを一つずつ書いた。答えの理由も説明できた。'],
      effects: [ability('study', '授業でデータを読み、根拠を確かめた')], score: { growth: 1 },
      memory: '高校の授業で、表の数字から根拠を見つける練習をした。' },
    { id: 'discuss', label: '隣の人と考え方を説明し合う',
      result: ['互いの説明を聞き、見落としていた数字に気づいた。分かりにくいところは言い直した。'],
      effects: [ability('communication', '授業で考え方を説明し合った')], score: { growth: 1, ties: 1 },
      memory: '高校の授業で、友達と考え方を説明し合った。' },
    { id: 'diagram', label: '図を描き、自分なりの見せ方を考える',
      result: ['数字を図に置き換えると、違いが見えやすくなった。気づいたことをクラスで紹介した。'],
      effects: [ability('creativity', '授業のデータを分かりやすい図にした')], score: { growth: 1 },
      memory: '高校の授業で、分かりやすい図の描き方を工夫した。' },
  ],
});

export const HS_AFTER_SCHOOL = daily(HS_SCHOOL_LIFE.activity, {
  title: '高校の放課後を決める', speaker: '高校の担任',
  intro: ['高校の生活にも少し慣れてきたかな。放課後はどんなことをしてみたい？',
    '今日は活動紹介の体験コーナーを見てから決めよう。アルバイトや、自分の時間を大切にする過ごし方も比べられるよ。'],
  prompt: '高校では何をして過ごす？',
  choices: [
    { id: 'badminton', label: 'バドミントン部に入る',
      result: ['返球の体験をして、高校のバドミントン部に入部届を出した。次の放課後から、体育館で部員たちと練習する。'],
      memory: '高校ではバドミントン部で仲間と練習することにした。' },
    { id: 'table-tennis', label: '卓球部に入る',
      result: ['返すコースの体験をして、高校の卓球部に入部届を出した。次の放課後から、体育館で部員たちと練習する。'],
      memory: '高校では卓球部で仲間と練習することにした。' },
    { id: 'photography', label: '写真部に入る',
      result: ['写真の切り取り方を試し、高校の写真部に入部届を出した。アオイには、作品ができたら見てもらう約束をした。'],
      memory: '高校では写真部で風景を撮り、展示することにした。' },
    { id: 'light-music', label: '軽音楽部に入る',
      result: ['音量のバランスを試し、高校の軽音楽部に入部届を出した。練習は部員たちと行い、アオイはライブを見に来てくれることになった。'],
      memory: '高校では軽音楽部でバンドの演奏に取り組むことにした。' },
    // Saved choices stay in the catalog; the scene offers only HS_SELECTABLE_ACTIVITY_IDS.
    { id: 'soccer', label: 'サッカー部に入る',
      result: ['高校のサッカー部に入部届を出した。ハルと練習の予定を確かめた。'],
      memory: '高校ではサッカー部で仲間と練習することにした。' },
    { id: 'basketball', label: 'バスケ部に入る',
      result: ['高校のバスケ部に入部届を出した。ハルと次の練習で会う約束をした。'],
      memory: '高校ではバスケ部で仲間と練習することにした。' },
    { id: 'drawing', label: '美術部に入る',
      result: ['高校の美術部に入部届を出した。アオイと描いてみたい景色を話した。'],
      memory: '高校では美術部で作品を作ることにした。' },
    { id: 'music', label: '吹奏楽部に入る',
      result: ['高校の吹奏楽部に入部届を出した。アオイと楽器や練習場所を確認した。'],
      memory: '高校では吹奏楽部で合奏に取り組むことにした。' },
    { id: 'part-time', label: 'アルバイトを始める',
      result: ['家族と学校に相談し、隣町のコンビニで働く予定を決めた。授業のある日は無理のない時間にする。'],
      memory: '高校では学校生活とアルバイトを両立することにした。' },
    { id: 'free', label: '勉強や友達との自由な時間を作る',
      result: ['部活や定期的な仕事には入らず、勉強や町での寄り道に時間を使うことにした。'],
      memory: '高校では放課後の予定を自分で決めて過ごした。' },
  ],
});

export const HS_FREE_TIME = daily(HS_SCHOOL_LIFE.freeTime, {
  title: '自分で決める放課後', speaker: 'アオイ',
  intro: ['もう2年生だね。今日は早めに終わったし、少し一緒に過ごさない？'],
  prompt: '今日はどう過ごす？',
  choices: [
    { id: 'study', label: '図書室で、気になっていたことを調べる',
      result: ['アオイと本を探し、分かったことをノートにまとめた。次の授業で聞いてみたいことも見つかった。'],
      effects: [ability('study', '放課後に自分の疑問を調べた'),
        together(HS_AOI, 'hs.free-time.study', '放課後にアオイと調べ物をした')], score: { growth: 1, ties: 1 },
      memory: '高校の放課後、アオイと自分たちの疑問を調べた。' },
    { id: 'walk', label: '帰り道を歩きながら、最近のことを話す',
      result: ['最近読んだ本や、町で見つけた店の話をした。アオイの好きなことを少し知ることができた。'],
      effects: [ability('communication', '友達の話を聞いて自分の近況も伝えた'),
        together(HS_AOI, 'hs.free-time.walk', '放課後にアオイと帰り道で話した')], score: { ties: 1 },
      memory: '高校の帰り道、アオイと近況や好きなものを話した。' },
  ],
});

export const HS_ART = daily(HS_SCHOOL_LIFE.art, {
  title: '美術部の作品展', speaker: 'アオイ',
  intro: ['作品展に出す絵がだいぶ形になってきたね。今日は仕上げ方を一緒に考えよう。'],
  prompt: '作品展に向けて何をする？',
  choices: [
    { id: 'paint', label: '少し離れて絵を見て、色や形を整える',
      result: ['アオイに見てもらい、目立たせたい部分の色を調整した。当日は立ち止まって絵を見てくれる人がいた。'],
      effects: [ability('creativity', '美術部で構図や色を整えた'),
        together(HS_AOI, 'hs.club.art', 'アオイと作品展を準備した')], score: { growth: 1, ties: 1 },
      memory: '高校の美術部で絵を仕上げ、作品展に出した。' },
    { id: 'display', label: '作品を並べ、見てもらいやすい展示を考える',
      result: ['絵の高さや順番を確かめ、説明を短く書き添えた。当日は来場者の感想も聞けた。'],
      effects: [ability('communication', '作品の意図を来場者に伝えた'),
        together(HS_AOI, 'hs.club.art', 'アオイと作品展を準備した')], score: { ties: 1 },
      memory: '高校の美術部で作品の展示を工夫し、来場者と話した。' },
  ],
});

export const HS_MUSIC = daily(HS_SCHOOL_LIFE.music, {
  title: '吹奏楽部の演奏会', speaker: 'アオイ',
  intro: ['演奏会まで、あと少しだね。音が重なるところを合わせてから、通して演奏してみよう。'],
  prompt: 'どこを意識して練習する？',
  choices: [
    { id: 'ensemble', label: '周りの音を聞き、入りと強弱を合わせる',
      result: ['アオイと合図を確かめ、同じ部分をもう一度演奏した。本番では曲の終わりまで音をつなげられた。'],
      effects: [ability('creativity', '合奏の音や強弱を工夫した'),
        together(HS_AOI, 'hs.club.music', 'アオイと演奏会を準備した')], score: { growth: 1, ties: 1 },
      memory: '高校の吹奏楽部で仲間と音を合わせ、演奏会に出た。' },
    { id: 'balance', label: '苦手な部分を短く練習してから勉強する',
      result: ['練習する箇所を絞り、合奏で入るタイミングを確かめた。帰宅後には課題を終えられた。'],
      effects: [ability('study', '合奏の練習と勉強の時間を分けた'),
        together(HS_AOI, 'hs.club.music', 'アオイと演奏会を準備した')], score: { growth: 1 },
      memory: '高校では吹奏楽部の練習と勉強を両立した。' },
  ],
});

const HS_BADMINTON_LEGACY = daily(HS_SCHOOL_LIFE.badminton, {
  title: 'バドミントン部の大会', speaker: 'ハル',
  intro: ['ダブルスの大会が近づいてきたね。シャトルを追うとき、二人の動きが重ならないように合わせてみよう。'],
  prompt: '大会に向けて何をする？',
  choices: [
    { id: 'practice', label: '声をかけ合い、シャトルを返す練習をする',
      result: ['どちらが打つか声をかけ、返したあとの立ち位置を確かめた。本番でもハルと支え合い、ラリーをつなげられた。'],
      effects: [ability('fitness', 'バドミントンでシャトルを追い、返球を練習した'),
        together(HS_HARU, 'hs.club.badminton', 'ハルとダブルスの動きを合わせた')], score: { growth: 1, ties: 1 },
      memory: '高校のバドミントン部で、ハルとダブルスの大会に出た。' },
    { id: 'balance', label: '苦手な返球を短く練習し、勉強の時間も作る',
      result: ['ハルと練習する場所と回数を決め、苦手な返球を確かめた。帰宅後は課題を終え、大会にも落ち着いて臨めた。'],
      effects: [ability('study', 'バドミントンの練習と勉強の時間を分けた'),
        together(HS_HARU, 'hs.club.badminton', 'ハルとダブルスの練習時間を工夫した')], score: { growth: 1 },
      memory: '高校ではバドミントン部の練習と勉強を両立した。' },
  ],
});

const HS_TABLE_TENNIS_LEGACY = daily(HS_SCHOOL_LIFE.tableTennis, {
  title: '卓球部の大会', speaker: 'ハル',
  intro: ['大会の前に、狙ったところへボールを返す練習をしよう。僕が相手をするから、少しずつコースを変えてみて。'],
  prompt: '大会に向けて何をする？',
  choices: [
    { id: 'practice', label: '台の左右を狙い、ラリーを続ける',
      result: ['ハルと交代しながら、狙うコースとラケットの向きを確かめた。本番では相手の動きを見て、落ち着いて返せた。'],
      effects: [ability('fitness', '卓球のラリーで体の動きと返球を練習した'),
        together(HS_HARU, 'hs.club.table-tennis', 'ハルと卓球の返球を練習した')], score: { growth: 1, ties: 1 },
      memory: '高校の卓球部で、仲間と練習を重ねて大会に出た。' },
    { id: 'balance', label: '苦手なコースを練習し、時間を決めて勉強する',
      result: ['返しにくいコースに絞って練習し、ハルと気づいたことをメモした。予定どおり勉強を終え、大会の日を迎えた。'],
      effects: [ability('study', '卓球の練習と勉強の予定を立てた'),
        together(HS_HARU, 'hs.club.table-tennis', 'ハルと卓球の練習時間を工夫した')], score: { growth: 1 },
      memory: '高校では卓球部の練習と勉強を両立した。' },
  ],
});

const HS_PHOTOGRAPHY_LEGACY = daily(HS_SCHOOL_LIFE.photography, {
  title: '写真部の展示', speaker: 'アオイ',
  intro: ['町の風景を撮った写真が集まったね。部活動室で並べて、展示でどんなふうに見てもらうか考えよう。'],
  prompt: '展示に向けて何をする？',
  choices: [
    { id: 'select', label: '光や構図を見比べ、展示する写真を選ぶ',
      result: ['同じ場所でも光や切り取り方で印象が変わった。アオイと写真を選び、展示では町の違う表情を伝えられた。'],
      effects: [ability('creativity', '写真の光や構図を見比べて作品を選んだ'),
        together(HS_AOI, 'hs.club.photography', 'アオイと写真部の展示を準備した')], score: { growth: 1, ties: 1 },
      memory: '高校の写真部で町の風景を撮り、作品を選んで展示した。' },
    { id: 'display', label: '写真の順番を考え、撮った場所の説明を添える',
      result: ['町を歩く順に写真を並べ、気づいたことを短く書いた。展示に来た人から、自分の知っている景色の話も聞けた。'],
      effects: [ability('communication', '写真の説明を工夫し、来場者の話を聞いた'),
        together(HS_AOI, 'hs.club.photography', 'アオイと写真部の展示を準備した')], score: { ties: 1 },
      memory: '高校の写真部で展示の順番や説明を工夫し、来場者と話した。' },
  ],
});

const HS_LIGHT_MUSIC_LEGACY = daily(HS_SCHOOL_LIFE.lightMusic, {
  title: '軽音楽部のライブ', speaker: 'アオイ',
  intro: ['ライブまであと少しだね。音楽室で通して演奏して、リズムと各パートの音量を確かめよう。'],
  prompt: 'どこを意識して練習する？',
  choices: [
    { id: 'ensemble', label: 'リズムをそろえ、歌や楽器の音量を調整する',
      result: ['互いの音を聞き、歌が聞こえやすい音量に整えた。ライブでは合図を交わし、バンドで一曲を演奏できた。'],
      effects: [ability('creativity', 'バンドのリズムと各パートの音量を工夫した'),
        together(HS_AOI, 'hs.club.light-music', 'アオイとバンドのライブを準備した')], score: { growth: 1, ties: 1 },
      memory: '高校の軽音楽部で仲間と曲を合わせ、ライブに出た。' },
    { id: 'balance', label: '難しい部分を合わせ、時間を決めて勉強する',
      result: ['ずれやすい部分に絞って練習し、次の予定をアオイと確認した。課題を終えてから、ライブ本番を迎えられた。'],
      effects: [ability('study', 'バンドの練習と勉強の予定を立てた'),
        together(HS_AOI, 'hs.club.light-music', 'アオイとバンドの練習時間を工夫した')], score: { growth: 1 },
      memory: '高校では軽音楽部の練習と勉強を両立した。' },
  ],
});

/** New choices describe the playable preparation and performance; saved choices keep their memories. */
function clubExperience(legacy: StoryEventDef, intro: DialogLine[], memories: readonly [string, string],
  companion: PersonId, companionMemory: string): StoryEventDef {
  const current = legacy.choices!.map((choice, index): StoryChoiceDef => ({
    ...choice, id: `prepare-${choice.id}`,
    result: ['練習で確かめたことを、本番の判断にも使ってみた。うまくいったところと、次に直したいところを部員たちと振り返った。', companionMemory],
    effects: [choice.effects![0], together(companion, `${legacy.id}.support`, companionMemory)],
    memory: memories[index],
  }));
  return { ...legacy, intro, choices: [...legacy.choices!, ...current] };
}

export const HS_BADMINTON = clubExperience(HS_BADMINTON_LEGACY,
  [narrationLine('大会前の放課後、ハルが練習を見に来てくれた。試合に出るのは、同じ部の仲間とのペアだ。'),
    characterLine('見ていて気づいたことなら伝えられるよ。今日は何を確かめる？')],
  ['高校のバドミントン部で返球を練習し、部の仲間と大会に出た。', '高校ではバドミントン部の練習と勉強の時間を分け、大会に臨んだ。'],
  HS_HARU, '応援に来たハルと、大会の動きを振り返った。');
export const HS_TABLE_TENNIS = clubExperience(HS_TABLE_TENNIS_LEGACY,
  [narrationLine('大会を前に、部員同士で返球の練習をする。ハルは練習と試合を見に来てくれた。'),
    characterLine('台のどこに返るか、見ておくね。練習と本番で試してみよう。')],
  ['高校の卓球部で返すコースを練習し、大会で試した。', '高校では卓球部の練習と勉強の予定を立て、大会に臨んだ。'],
  HS_HARU, '応援に来たハルに、返球の工夫を話した。');
export const HS_PHOTOGRAPHY = clubExperience(HS_PHOTOGRAPHY_LEGACY,
  [narrationLine('部活動で撮った町の写真から、展示する作品を選ぶ日だ。アオイには、初めて見る人として感想を頼んだ。'),
    characterLine('部のことは詳しくないけど、どこに目が向くかなら話せるよ。')],
  ['高校の写真部で構図を比べ、町の写真を展示した。', '高校の写真部で写真の順番や説明を工夫し、来場者の反応を確かめた。'],
  HS_AOI, '展示を見に来たアオイと、写真の伝わり方を話した。');
export const HS_LIGHT_MUSIC = clubExperience(HS_LIGHT_MUSIC_LEGACY,
  [narrationLine('部のバンドでライブに向けて練習する。アオイは客席側で音の聞こえ方を確かめてくれる。'),
    characterLine('ここからだと歌が少し埋もれるね。部の仲間と音量を合わせてみよう。')],
  ['高校の軽音楽部で音量を調整し、仲間とライブに出た。', '高校では軽音楽部の練習と勉強を両立し、ライブに臨んだ。'],
  HS_AOI, 'ライブを見に来たアオイに、客席からの聞こえ方を教えてもらった。');

export const HS_CURRENT_SCHOOL_CHOICES: Readonly<Record<string, readonly string[]>> = {
  [HS_SCHOOL_LIFE.badminton]: ['prepare-practice', 'prepare-balance'],
  [HS_SCHOOL_LIFE.tableTennis]: ['prepare-practice', 'prepare-balance'],
  [HS_SCHOOL_LIFE.photography]: ['prepare-select', 'prepare-display'],
  [HS_SCHOOL_LIFE.lightMusic]: ['prepare-ensemble', 'prepare-balance'],
};

export const HS_TRIP_PLAN = daily(HS_SCHOOL_LIFE.tripPlan, {
  title: '修学旅行のしおり', speaker: 'ハル',
  intro: ['来週はいよいよ修学旅行だね。班分けを見たら、アオイと僕も同じ班だったよ。',
    '自由時間に行きたい場所と、駅に戻る時刻をしおりに書いておこう。みんなの希望を聞きながら、回る順番も考えよう。',
    '出発の日の朝は、隣町の駅に集合だよ。しおりが書けたら、今日は帰って旅行の準備をしよう。'],
  prompt: '来週の自由行動はどう計画する？',
  choices: [
    { id: 'plan', label: '13時の集合から逆算し、資料館と展望公園を回る',
      result: ['10時に資料館、11時30分に展望公園、13時に駅に集合。班行動の予定をしおりに書いた。出発の日は、朝に隣町の駅へ集まる。'],
      memory: '修学旅行の前に、集合時刻から逆算した順路をしおりにまとめた。' },
    { id: 'follow', label: 'ハルが行きたい商店街と、アオイが行きたい川沿いを回る',
      result: ['10時に商店街、11時30分に川沿い、13時に駅に集合。二人の希望を聞いて、班行動の予定をしおりに書いた。出発の日は、朝に隣町の駅へ集まる。'],
      memory: '修学旅行の前に、班の希望と集合時刻をしおりにまとめた。' },
  ],
});

export const HS_FESTIVAL_DAY = daily(HS_SCHOOL_LIFE.festivalDay, {
  title: '文化祭の当番', speaker: 'アオイ',
  intro: ['文化祭の当日。みんなで作った案内板を入口に立てた。もうお客さんが来ているよ。',
    '私は入口にいるね。困ったことがあったら声をかけて。'],
  prompt: 'どう動く？',
  choices: [
    { id: 'role', label: '決めていた担当を受け持つ',
      result: ['準備した手順を確かめ、同じ担当の仲間と声をかけ合って動いた。最後の片付けまで一緒に終えた。',
        'クラスのみんなで記念写真を撮った。アオイと写真を見返すことにした。'],
      effects: [ability('living', '文化祭の担当を最後まで進めた'),
        together(HS_AOI, 'hs.festival.day', '文化祭をアオイとやり遂げた')], score: { growth: 1, ties: 1 },
      memory: '高校の文化祭で、クラスの出し物の担当をやり遂げた。' },
    { id: 'help', label: '混み合っているところを仲間と手伝う',
      result: ['手が足りないところを確かめ、担当の子と交代で動いた。出し物が終わると、みんなで片付けをした。',
        'クラスのみんなで記念写真を撮った。アオイと写真を見返すことにした。'],
      effects: [ability('communication', '文化祭で仲間と役割を調整した'),
        together(HS_AOI, 'hs.festival.day', '文化祭をアオイとやり遂げた')], score: { ties: 1 },
      memory: '高校の文化祭で、忙しい仲間と助け合って出し物を終えた。' },
  ],
});

/** New runs choose in high school; a missing high-school choice means a historical route. */
export function highSchoolActivityEvent(choices: Readonly<Record<string, string>>): string {
  const activity = choices[HS_SCHOOL_LIFE.activity];
  if (activity === 'badminton') return HS_SCHOOL_LIFE.badminton;
  if (activity === 'table-tennis') return HS_SCHOOL_LIFE.tableTennis;
  if (activity === 'photography') return HS_SCHOOL_LIFE.photography;
  if (activity === 'light-music') return HS_SCHOOL_LIFE.lightMusic;
  if (activity === 'soccer' || activity === 'basketball') return HS_CLUB_SPORTS_ID;
  if (activity === 'drawing') return HS_SCHOOL_LIFE.art;
  if (activity === 'music') return HS_SCHOOL_LIFE.music;
  if (activity === 'part-time') return HS_PART_TIME_ID;
  if (activity === 'free') return HS_SCHOOL_LIFE.freeTime;
  const previous = choices['story.jh.club'];
  if (SPORTS_CLUB_CHOICES.some(id => id === previous)) return HS_CLUB_SPORTS_ID;
  if (CULTURE_CLUB_CHOICES.some(id => id === previous)) return HS_CLUB_CULTURE_ID;
  return previous === 'none' ? HS_PART_TIME_ID : HS_SCHOOL_LIFE.freeTime;
}

export const HS_ACTIVITY_EVENT_IDS = [
  HS_SCHOOL_LIFE.badminton, HS_SCHOOL_LIFE.tableTennis, HS_SCHOOL_LIFE.photography, HS_SCHOOL_LIFE.lightMusic,
  HS_CLUB_SPORTS_ID, HS_CLUB_CULTURE_ID, HS_PART_TIME_ID,
  HS_SCHOOL_LIFE.freeTime, HS_SCHOOL_LIFE.art, HS_SCHOOL_LIFE.music,
] as const;

const CLASSROOM = { name: '高校1階の教室', areaIds: [H.classroom.areaId], facilityId: 'high-school' } satisfies StoryPlace;
const SPORTS_ROOM = { name: '高校の体育館', areaIds: [H.sports.areaId], facilityId: 'high-school' } satisfies StoryPlace;
const CLUB_ROOM = { name: '高校の部活動室', areaIds: [H.culture.areaId], facilityId: 'high-school' } satisfies StoryPlace;
const ART_ROOM = { name: '高校3階 美術室', areaIds: [H.art.areaId], facilityId: 'high-school' } satisfies StoryPlace;
const MUSIC_ROOM = { name: '高校3階 音楽室', areaIds: [H.music.areaId], facilityId: 'high-school' } satisfies StoryPlace;
/** 文化祭の当日の会場。2年1組の出し物を、隣の2年2組の教室を飾って開く（2026-12-08 のテストプレイの指摘）。 */
const FESTIVAL_AREA = 'high-school-classroom-2-2';
const FESTIVAL_ROOM = { name: '高校2階 2年2組（文化祭の会場）', areaIds: [FESTIVAL_AREA], facilityId: 'high-school' } satisfies StoryPlace;
const EVENTS = [HS_LESSON, HS_AFTER_SCHOOL, HS_FREE_TIME, HS_ART, HS_MUSIC,
  HS_BADMINTON, HS_TABLE_TENNIS, HS_PHOTOGRAPHY, HS_LIGHT_MUSIC, HS_TRIP_PLAN, HS_FESTIVAL_DAY];

function eventPlace(id: string): StoryPlace {
  switch (id) {
    case HS_SCHOOL_LIFE.badminton:
    case HS_SCHOOL_LIFE.tableTennis: return SPORTS_ROOM;
    case HS_SCHOOL_LIFE.photography: return CLUB_ROOM;
    case HS_SCHOOL_LIFE.art: return ART_ROOM;
    case HS_SCHOOL_LIFE.music:
    case HS_SCHOOL_LIFE.lightMusic: return MUSIC_ROOM;
    case HS_SCHOOL_LIFE.festivalDay: return FESTIVAL_ROOM;
    default: return CLASSROOM;
  }
}

function eventKey(id: string): string {
  if (id === HS_SCHOOL_LIFE.lesson || id === HS_SCHOOL_LIFE.activity) return 'school.high.teacher';
  if (id === HS_SCHOOL_LIFE.festivalDay) return FESTIVAL_KEY;
  return [HS_SCHOOL_LIFE.badminton, HS_SCHOOL_LIFE.tableTennis, HS_SCHOOL_LIFE.tripPlan].some(step => step === id)
    ? 'school.high.club' : 'school.high.friend';
}

function movedActor(id: string, fromGym: boolean, stepIds: readonly string[],
  target: { areaId: string; x: number; y: number }): ExperiencePlacement[] {
  const source = fromGym ? createSchoolGym('high-school', false) : createHighSchoolClassroom();
  const actor = source.interactions.find(item => item.id === id);
  if (!actor) throw new Error('Missing high-school actor: ' + id);
  const at = { stageId: 'high-school', stepIds };
  return [
    { at, areaId: source.id, removeInteractionIds: [id] },
    { at, areaId: target.areaId,
      interaction: { ...actor, ...target, sprite: actor.sprite?.replace('-seated', ''), facing: 'down' } },
  ];
}

const FESTIVAL_KEY = 'school.high.festival';

/**
 * 文化祭の当日だけ、会場の机・椅子と座っている生徒を片付け、旗やリボンで飾る。喫茶店か劇かで中を変える。
 * 入口でアオイが迎え、話しかけると当日の出来事が始まる。
 */
function festivalRoom(): ExperiencePlacement[] {
  const at = (choiceIds: readonly string[]) => choiceIds.map(choiceId => ({ stageId: 'high-school', stepIds: [HS_SCHOOL_LIFE.festivalDay],
    when: [{ kind: 'chose' as const, eventId: HS_FESTIVAL_ID, choiceId }] }));
  const always = { stageId: 'high-school', stepIds: [HS_SCHOOL_LIFE.festivalDay] };
  const pupils = Array.from({ length: 16 }, (_, i) => `${FESTIVAL_AREA}-pupil-${i}`);
  const obj = (id: string, kind: string, x: number, y: number, w: number, h: number, solid = true, extra: Partial<ObjectDef> = {}): ObjectDef =>
    ({ id: `festival-${id}`, kind, x, y, w, h, solid, layer: solid ? 'sorted' : 'decal', ...extra });
  // 見た目は教室の生徒と同じ決まり（id の -pupil-N）で作る。当日は会場の席の生徒を片付けるので、同じ番号の見た目を使う。
  const npc = (index: number, name: string, sprite: string, x: number, y: number, facing: Facing, line: string): InteractionDef =>
    ({ id: `${FESTIVAL_AREA}-festival-pupil-${index}`, kind: 'npc', name, sprite, x, y, facing, solid: true,
      eventKey: `festival.pupil.${index}`, lines: [line] });
  const common: ExperiencePlacement[] = [
    { at: always, areaId: FESTIVAL_AREA, removeInteractionIds: [...pupils, `${FESTIVAL_AREA}-speaker`], removeObjectKinds: ['sdesk', 'chair-wood'] },
    ...[[2, 0], [8, 0], [14, 0]].map(([x, y], i) => ({ at: always, areaId: FESTIVAL_AREA,
      object: obj(`ribbon-${i}`, 'school-celebration-ribbon', x, y + 1, 4, 1, false) })),
    { at: always, areaId: FESTIVAL_AREA, object: obj('flowers-door', 'school-flowers', 7, 15, 1, 1, true, { style: 'welcome' }) },
    { at: always, areaId: FESTIVAL_AREA, object: obj('flowers-rear', 'school-flowers', 16, 15, 1, 1, true, { style: 'welcome' }) },
    { at: always, areaId: FESTIVAL_AREA, interaction: { id: 'aoi', kind: 'npc', name: 'アオイ', sprite: 'aoi', x: 2, y: 12,
      facing: 'right', solid: true, eventKey: FESTIVAL_KEY, lines: ['いらっしゃいませ！ 文化祭、始まってるよ。'] } },
  ];
  const cafe = at(['cafe', 'cafe-plan']).flatMap(window => [
    { at: window, areaId: FESTIVAL_AREA, object: obj('cafe-counter', 'campus-refreshment-counter', 14, 3, 5, 1) },
    ...[[7, 6], [12, 6], [7, 10], [12, 10]].flatMap(([x, y], i) => [
      { at: window, areaId: FESTIVAL_AREA, object: obj(`cafe-table-${i}`, 'office-cafeteria-table', x, y, 2, 2) },
      { at: window, areaId: FESTIVAL_AREA, object: obj(`cafe-chair-${i}-w`, 'chair-wood', x - 1, y, 1, 1, true, { facing: 'right' }) },
      { at: window, areaId: FESTIVAL_AREA, object: obj(`cafe-chair-${i}-e`, 'chair-wood', x + 2, y, 1, 1, true, { facing: 'left' }) },
    ]),
    { at: window, areaId: FESTIVAL_AREA, interaction: npc(0, 'ほかのクラスの生徒', 'hs-student-girl', 10, 8, 'left', 'メニューがかわいいね。紅茶をお願いしようかな。') },
    { at: window, areaId: FESTIVAL_AREA, interaction: npc(1, 'ほかのクラスの生徒', 'hs-student', 10, 12, 'right', 'ここのクッキー、手作りなんだって！') },
    { at: window, areaId: FESTIVAL_AREA, interaction: npc(2, '同じクラスの生徒', 'hs-student-girl', 16, 4, 'down', 'ご注文はお決まりですか？ 番号札をどうぞ。') },
  ]);
  const play = at(['play', 'play-plan']).flatMap(window => [
    { at: window, areaId: FESTIVAL_AREA, object: obj('stage', 'school-stage', 4, 2, 14, 3, false, { facing: 'down' }) },
    { at: window, areaId: FESTIVAL_AREA, object: obj('curtain', 'school-stage-curtain', 4, 1, 14, 1, false, { facing: 'down' }) },
    ...[7, 9, 11].flatMap(y => [5, 8, 11, 14].map(x =>
      ({ at: window, areaId: FESTIVAL_AREA, object: obj(`seat-${x}-${y}`, 'chair-wood', x, y, 1, 1, true, { facing: 'up' }) }))),
    { at: window, areaId: FESTIVAL_AREA, interaction: npc(3, '同じクラスの生徒', 'hs-student', 10, 3, 'down', 'もうすぐ開演です！ 前の席からどうぞ。') },
    { at: window, areaId: FESTIVAL_AREA, interaction: npc(4, 'ほかのクラスの生徒', 'hs-student-girl', 16, 9, 'up', '劇、楽しみにしてきたんだ。') },
    { at: window, areaId: FESTIVAL_AREA, interaction: npc(5, 'ほかのクラスの生徒', 'hs-student', 16, 11, 'up', '小道具も手作りなんだって。すごいね。') },
  ]);
  return [...common, ...cafe, ...play];
}

export const HS_SCHOOL_LIFE_REGISTRATION = {
  events: EVENTS,
  steps: EVENTS.map((event): StoryStep => ({ eventId: event.id,
    trigger: { kind: 'place', place: eventPlace(event.id) } })),
  scenes: EVENTS.map((event): RegisteredExperienceScene => ({
    scene: { event, trigger: { type: 'interact', eventKey: eventKey(event.id), areaIds: eventPlace(event.id).areaIds },
      ...(event.id === HS_SCHOOL_LIFE.activity ? { choiceIds: HS_SELECTABLE_ACTIVITY_IDS }
        : HS_CURRENT_SCHOOL_CHOICES[event.id] ? { choiceIds: HS_CURRENT_SCHOOL_CHOICES[event.id] } : {}) },
    mode: 'required', at: { stageId: 'high-school', stepIds: [event.id] },
  })),
  placements: [
    ...movedActor('high-school-clubmate', true, [HS_SCHOOL_LIFE.tripPlan],
      { areaId: H.classroom.areaId, x: 18, y: 14 }),
    ...movedActor('high-school-classmate', false, [HS_SCHOOL_LIFE.art], H.art),
    ...movedActor('high-school-classmate', false, [HS_SCHOOL_LIFE.music, HS_SCHOOL_LIFE.lightMusic], H.music),
    ...movedActor('high-school-classmate', false, [HS_SCHOOL_LIFE.photography], H.culture),
    ...festivalRoom(),
  ],
} satisfies ExperienceRegistration;
