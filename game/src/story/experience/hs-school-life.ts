import type { StoryPlace, StoryStep } from '../config';
import type { StoryEventDef } from '../score';
import type { LifeEffect } from '../../events/life-events';
import type { AbilityId, PersonId } from '../../life';
import { HIGH_SCHOOL_LOCATIONS as H } from '../../world/school-layout';
import { createHighSchoolClassroom, createSchoolGym } from '../../world/school-campus';
import { HS_AOI } from './hs-career';
import { HS_CLUB_CULTURE_ID, HS_CLUB_SPORTS_ID, HS_PART_TIME_ID } from './hs-daily';
import { CULTURE_CLUB_CHOICES, SPORTS_CLUB_CHOICES } from './jh-club';
import type { ExperiencePlacement, ExperienceRegistration, RegisteredExperienceScene } from './registry';

export const HS_SCHOOL_LIFE = {
  lesson: 'story.hs.lesson',
  activity: 'story.hs.activity',
  freeTime: 'story.hs.free-time',
  art: 'story.hs.club-art',
  music: 'story.hs.club-music',
  tripPlan: 'story.hs.trip-plan',
  festivalDay: 'story.hs.festival-day',
} as const;

const daily = (id: string, def: Omit<StoryEventDef, 'id' | 'category' | 'trigger'>): StoryEventDef =>
  ({ ...def, id, category: 'daily', trigger: { eventKey: id } });
const ability = (name: AbilityId, reason: string): LifeEffect =>
  ({ kind: 'ability', ability: name, gain: 'small', reason });
const together = (personId: PersonId, id: string, label: string): LifeEffect =>
  ({ kind: 'relationship', personId, gain: 'small', reason: label, memory: { id, label } });

export const HS_LESSON = daily(HS_SCHOOL_LIFE.lesson, {
  title: '高校での初めての課題', speaker: '高校の担任',
  intro: ['入学から一週間。今日は、身近な買い物のデータから分かったことをまとめてみよう。',
    '数を比べたり、図にしたり、隣の人に説明したり。取り組みやすいところから始めてごらん。'],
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
    '中学校と同じ活動を続けても、新しいことを始めてもいいよ。アルバイトや、自分の時間を大切にする過ごし方もある。'],
  prompt: '高校では何をして過ごす？',
  choices: [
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

export const HS_TRIP_PLAN = daily(HS_SCHOOL_LIFE.tripPlan, {
  title: '修学旅行のしおり', speaker: 'ハル',
  intro: ['来週はいよいよ修学旅行だね。今回はアオイと僕も同じ班になったよ。',
    '自由時間の候補と、駅に戻る時刻をしおりに書いておこう。歩く順番も、みんなの希望も見ながら考えよう。',
    '出発は来週の朝、隣町の駅に集合だよ。集合場所を確かめたら、今日は準備して帰ろう。'],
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
  HS_CLUB_SPORTS_ID, HS_CLUB_CULTURE_ID, HS_PART_TIME_ID,
  HS_SCHOOL_LIFE.freeTime, HS_SCHOOL_LIFE.art, HS_SCHOOL_LIFE.music,
] as const;

const CLASSROOM = { name: '高校1階の教室', areaIds: [H.classroom.areaId], facilityId: 'high-school' } satisfies StoryPlace;
const ART_ROOM = { name: '高校3階 美術室', areaIds: [H.art.areaId], facilityId: 'high-school' } satisfies StoryPlace;
const MUSIC_ROOM = { name: '高校3階 音楽室', areaIds: [H.music.areaId], facilityId: 'high-school' } satisfies StoryPlace;
const EVENTS = [HS_LESSON, HS_AFTER_SCHOOL, HS_FREE_TIME, HS_ART, HS_MUSIC, HS_TRIP_PLAN, HS_FESTIVAL_DAY];

function eventPlace(id: string): StoryPlace {
  return id === HS_SCHOOL_LIFE.art ? ART_ROOM : id === HS_SCHOOL_LIFE.music ? MUSIC_ROOM : CLASSROOM;
}

function eventKey(id: string): string {
  return id === HS_SCHOOL_LIFE.lesson || id === HS_SCHOOL_LIFE.activity ? 'school.high.teacher'
    : id === HS_SCHOOL_LIFE.tripPlan ? 'school.high.club' : 'school.high.friend';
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

export const HS_SCHOOL_LIFE_REGISTRATION = {
  events: EVENTS,
  steps: EVENTS.map((event): StoryStep => ({ eventId: event.id,
    trigger: { kind: 'place', place: eventPlace(event.id) } })),
  scenes: EVENTS.map((event): RegisteredExperienceScene => ({
    scene: { event, trigger: { type: 'interact', eventKey: eventKey(event.id), areaIds: eventPlace(event.id).areaIds } },
    mode: 'required', at: { stageId: 'high-school', stepIds: [event.id] },
  })),
  placements: [
    ...movedActor('high-school-clubmate', true, [HS_SCHOOL_LIFE.tripPlan],
      { areaId: H.classroom.areaId, x: 18, y: 14 }),
    ...movedActor('high-school-classmate', false, [HS_SCHOOL_LIFE.art], H.art),
    ...movedActor('high-school-classmate', false, [HS_SCHOOL_LIFE.music], H.music),
  ],
} satisfies ExperienceRegistration;
