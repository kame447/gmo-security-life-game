import type { LifeCondition, LifeEffect } from '../../events/life-events';
import type { LifeState } from '../../events/life-state';
import type { LifeCheckDef } from '../../life';
import type { WebPage } from '../../phone/web/types';
import { HIGH_SCHOOL_LOCATIONS as H } from '../../world/school-layout';
import type { StoryPlace, StoryStep } from '../config';
import type { StoryChoiceDef, StoryEventDef } from '../score';
import { HS_CAREER, HS_CAREER_ALTERNATE, HS_CAREER_CHECK, HS_CAREER_PREPARE_AGAIN,
  HS_CAREER_RECOVERY, HS_CAREER_RETRY, HS_CAREER_REVIEW, nextHighSchoolCareerEvent } from './hs-career';
import type { ExperienceRegistration, RegisteredExperienceScene } from './registry';

export const HS_CAREER_SURVEY_ID = 'story.hs.career-survey';
export const HS_CAREER_EXAM_ID = 'story.hs.career-exam';
export const HS_CAREER_RETRY_EXAM_ID = 'story.hs.career-retry-exam';
export const HS_CAREER_GUIDE_ID = 'story.optional.hs.career-guide';
export const HS_CAREER_GUIDE_ADDRESS = 'https://minato-high.example/career';
export const HS_CAREER_SUBMITTED = { 1: 'hs.career.submitted.1', 2: 'hs.career.submitted.2' } as const;
export const HS_CAREER_ALTERNATE_SUBMITTED = 'hs.career.alternate.submitted';

const STAGE = 'high-school';
const ROUTES = ['university', 'vocational', 'employment'] as const;
const RESULT_ROUTES = [...ROUTES, 'pending'] as const;
const APPLICATION_IDS = ['apply-info', 'apply-econ', 'apply-edu', 'vocational', 'employment'] as const;
const attempts = [1, 2] as const;
type Attempt = typeof attempts[number];
type ResultRoute = typeof RESULT_ROUTES[number];
const resultId = (attempt: Attempt, route: ResultRoute) => 'story.hs.career-result.' + attempt + '.' + route;
const alternateResultId = (route: typeof ROUTES[number]) => 'story.hs.career-alternate-result.' + route;
export const HS_CAREER_ALTERNATE_RESULT_IDS = ROUTES.map(alternateResultId);
export const HS_CAREER_RESULT_IDS = [
  ...attempts.flatMap(attempt => RESULT_ROUTES.map(route => resultId(attempt, route))), ...HS_CAREER_ALTERNATE_RESULT_IDS,
];

export const HS_CAREER_ALTERNATIVES = [
  { route: 'university', choiceId: 'apply-university', name: '大学の地域連携コース',
    daily: '午前は基礎の授業。午後は地域のお店や暮らしを調べ、レポートをまとめる。',
    support: '担当教員に調査の進め方を相談できる。まずは短い調査と発表から始める。',
    firstDay: '春の説明会で、時間割と最初の調査テーマを確認する。' },
  { route: 'vocational', choiceId: 'apply-vocational', name: '専門学校の制作基礎コース',
    daily: '道具の使い方を実習で学び、小さな課題を作って説明する。',
    support: '作品がまだなくても基礎課題から始められる。制作中に講師へ相談できる。',
    firstDay: '春のガイダンスで、実習室と学校で使える道具を確認する。' },
  { route: 'employment', choiceId: 'apply-employment', name: '新人研修のある地域の店',
    daily: '最初は先輩と売り場や接客を覚え、慣れてから担当を受け持つ。',
    support: '初めの研修には先輩がつく。勤務時間と休日は入社前の説明で確認する。',
    firstDay: '春の初出勤で、店長に挨拶し、先輩と一日の段取りを確かめる。' },
] as const;
const submitted = (attempt: Attempt): LifeCondition => ({ kind: 'flag', flag: HS_CAREER_SUBMITTED[attempt] });
const failedFirst: LifeCondition = { kind: 'check-route', checkId: HS_CAREER_CHECK, attempt: 1, routeId: 'pending', succeeded: false };
const applicationId = (attempt: Attempt) => attempt === 1 ? HS_CAREER_CHECK : HS_CAREER_RETRY;
const examId = (attempt: Attempt) => attempt === 1 ? HS_CAREER_EXAM_ID : HS_CAREER_RETRY_EXAM_ID;

const CLASSROOM: StoryPlace = { name: '高校1階の教室', areaIds: [H.classroom.areaId], facilityId: 'high-school' };
const CAREER: StoryPlace = { name: '高校1階 特別教室棟・進路相談室', areaIds: [H.career.areaId], facilityId: 'high-school' };
const HOME: StoryPlace = { name: '自宅で結果を確認', areaIds: ['home-family-interior', 'home-family-2f'], facilityId: 'home-family' };

const define = (id: string, title: string, intro: string[], rest: Partial<StoryEventDef> = {}): StoryEventDef =>
  ({ id, title, category: 'daily', trigger: { eventKey: id }, speaker: '高校の担任', intro, ...rest });

function legacyApplication(attempt: Attempt): StoryEventDef {
  return attempt === 1 ? HS_CAREER : HS_CAREER_RECOVERY.find(event => event.id === HS_CAREER_RETRY)!;
}

/** The same preview and saved check ID are used at application and examination. Only the examination resolves it. */
export function highSchoolApplicationCheck(choiceId: string, attempt: Attempt = 1): LifeCheckDef | undefined {
  const check = legacyApplication(attempt).choices?.find(choice => choice.id === choiceId)?.check;
  if (!check) return;
  const { effects: successEffects, ...success } = check.success;
  const { effects: failureEffects, ...failure } = check.failure;
  void successEffects;
  void failureEffects;
  return { ...check, reveal: 'later', success, failure };
}

export const HS_CAREER_SURVEY = define(HS_CAREER_SURVEY_ID, '卒業後の希望を考える', [
  '3年生になったね。今日は卒業後に気になっている道を聞きたい。まだ決めていなくても大丈夫だよ。',
  '大学、専門学校、就職では、学ぶ内容や一日の過ごし方が違う。スマホで「みなと高校 進路案内」と調べても比べられるよ。',
  '希望を書いたら図書室のアオイと準備を相談してみよう。そのあと進路相談室で面談をするよ。参考書の購入や練習は、自分に必要なものを選んでね。',
], {
  prompt: '今、気になっている進路は？',
  choices: [
    { id: 'university', label: '大学で学びたい', result: ['大学に興味があると書いた。学ぶ分野を比べてから応募先を決めよう。'], memory: '高校3年生の希望調査で、大学で学びたいと考えた。' },
    { id: 'vocational', label: '専門学校で技術を身につけたい', result: ['専門学校に興味があると書いた。実習の内容を調べてみよう。'], memory: '高校3年生の希望調査で、専門学校の実習に興味を持った。' },
    { id: 'employment', label: '就職して働きたい', result: ['就職に興味があると書いた。仕事の内容や新人研修について聞いてみよう。'], memory: '高校3年生の希望調査で、就職して働くことを考えた。' },
    { id: 'undecided', label: 'まだ決まっていない', result: ['未定と書いた。調べたり話を聞いたりしながら、自分に合う道を考えよう。'], memory: '高校3年生の希望調査では、選択肢を比べてから決めることにした。' },
  ],
});

function application(attempt: Attempt): StoryEventDef {
  const original = legacyApplication(attempt);
  return {
    ...original,
    title: attempt === 1 ? '面談で応募先を決める' : '二次募集の応募先を決める',
    intro: attempt === 1
      ? ['希望調査のあと、気になることは見えてきたかな。大学、専門学校、就職の候補を比べてみよう。希望調査と違う道を選んでも大丈夫だよ。',
        '応募を決めたら書類を提出する。試験や面接の日程は、提出後に確認しよう。']
      : ['前回と同じ分野にも、別の候補にも応募できる。見直した書類を確認して、二次募集の応募先を決めよう。'],
    choices: original.choices!.map(choice => {
      if (choice.defer) return choice;
      const { check, ...preserved } = choice;
      void check;
      const name = choice.label.split('｜')[0];
      return { ...preserved,
        result: [name + 'への応募書類を提出した。', '試験・面接当日は、進路相談室の担任に声をかけてから会場へ向かおう。'],
        effects: [...(choice.effects ?? []), { kind: 'flag' as const, flag: HS_CAREER_SUBMITTED[attempt] }],
      };
    }),
  };
}

function examination(attempt: Attempt): StoryEventDef {
  return define(examId(attempt), attempt === 1 ? '試験・面接を受ける' : '二次募集の試験・面接', [
    '今日は応募先の試験・面接の日。進路相談室で日程を確認した。',
    '担任「持ち物と集合時刻は確認できたね。それでは、気をつけて行ってらっしゃい。」',
  ], {
    speaker: '自分',
    when: [submitted(attempt), ...(attempt === 2 ? [failedFirst] : [])],
    prompt: '準備ができたら会場へ向かおう',
    choices: [
      ...APPLICATION_IDS.map((id): StoryChoiceDef => {
        const source = legacyApplication(attempt).choices!.find(choice => choice.id === id)!;
        const activity = id === 'employment'
          ? '職場へ行き、面接を受ける'
          : id === 'vocational' ? '専門学校へ行き、説明課題と面接を受ける' : '大学へ行き、試験を受ける';
        const action = id === 'employment'
          ? '面接で、人と協力して仕事を覚える考えを伝えた。仕事について知りたい点を質問し、担当者の説明を聞いた。'
          : id === 'vocational' ? '会場で作った案内の説明メモを見せ、読み手に伝える順序と、その理由を説明した。'
            : '試験会場で資料を読み、回答とその根拠を確かめて答案を提出した。';
        return { id, label: source.label.split('｜')[0] + '：' + activity, check: highSchoolApplicationCheck(id, attempt),
          result: [action, '今日の試験・面接を終えた。自宅へ帰って、後日届く結果を確認しよう。'] };
      }),
      { id: 'prepare-later', label: '持ち物をもう一度確認する', defer: true, result: ['忘れ物がないか確かめてから、もう一度担任に声をかけよう。'] },
    ],
  });
}

function routeEffects(route: typeof ROUTES[number]): LifeEffect[] {
  return ROUTES.map(other => ({ kind: 'flag', flag: 'hs.route.' + other, value: route === other }));
}

function result(attempt: Attempt, route: ResultRoute): StoryEventDef {
  const id = resultId(attempt, route);
  const label = route === 'employment' ? '採用' : '合格';
  const intro = route === 'pending'
    ? ['応募先から結果が届いた。今回は希望した進路に決まらなかった。',
      attempt === 1 ? '担任から「次の募集や別の候補を一緒に見よう」と連絡があった。進路相談室で話そう。'
        : '担任から、春から進める別の学校や職場の案内が届いた。進路相談室で今後のことを決めよう。']
    : [label + 'の連絡が届いた！ 春から' + (route === 'employment' ? '働く職場' : route === 'vocational' ? '通う専門学校' : '通う大学') + 'が決まった。',
      '家族に結果を伝えた。担任にも報告して、高校生活の最後の時間を過ごそう。'];
  return define(id, attempt === 1 ? '応募先の結果を確認する' : '二次募集の結果を確認する', intro, {
    speaker: '自分',
    when: [submitted(attempt), { kind: 'check-route', checkId: HS_CAREER_CHECK, attempt, routeId: route, succeeded: route !== 'pending' }],
    ...(route !== 'pending' ? { effects: routeEffects(route) } : {}),
  });
}

const applications = attempts.map(application);
const exams = attempts.map(examination);
const alternateApplication = {
  ...HS_CAREER_RECOVERY.find(event => event.id === HS_CAREER_ALTERNATE)!,
  title: '別の候補を比べて申し込む',
  intro: ['担任が、追加の受け入れを行っている学校と職場に連絡してくれた。',
    'どの候補も、内容を確認して必要な申込書を出せば受け入れられると回答が来ている。学ぶ内容や毎日の過ごし方を比べよう。',
    '今日は申込まで。先方が書類を確認したら、後日自宅に受け入れの通知が届くよ。'],
  prompt: 'どの候補を詳しく見る？',
  choices: [
    ...HS_CAREER_RECOVERY.find(event => event.id === HS_CAREER_ALTERNATE)!.choices!,
    ...HS_CAREER_ALTERNATIVES.map(candidate => ({
      id: candidate.choiceId, label: candidate.name + 'へ申し込む',
      result: [candidate.name + 'の内容と受け入れ条件を確認し、担任と申込書を提出した。',
        '今日は自宅へ帰ろう。書類確認後の通知が届いたら、家で春からの予定を確かめる。'],
      effects: [{ kind: 'flag' as const, flag: HS_CAREER_ALTERNATE_SUBMITTED }],
      memory: candidate.name + 'について担任と相談し、内容を確認して申し込んだ。',
    })),
    { id: 'prepare-later', label: 'もう少し考える', defer: true as const,
      result: ['申込書はまだ出していない。気になる点を整理してから、もう一度担任に話そう。'] },
  ],
} satisfies StoryEventDef;
const alternateResults = HS_CAREER_ALTERNATIVES.map(candidate => define(alternateResultId(candidate.route), '受け入れの通知を確認する', [
  candidate.name + 'から、申込書の確認を終えて受け入れが決まったと通知が届いた。',
  candidate.firstDay, '家族に知らせ、担任にも報告した。これから高校生活の最後の時間を過ごそう。',
], {
  speaker: '自分',
  when: [{ kind: 'flag', flag: HS_CAREER_ALTERNATE_SUBMITTED },
    { kind: 'chose', eventId: HS_CAREER_ALTERNATE, choiceId: candidate.choiceId }],
  effects: routeEffects(candidate.route),
}));
const results = [...attempts.flatMap(attempt => RESULT_ROUTES.map(route => result(attempt, route))), ...alternateResults];
const recovery = HS_CAREER_RECOVERY.filter(event => event.id !== HS_CAREER_RETRY && event.id !== HS_CAREER_ALTERNATE);

const guide = define(HS_CAREER_GUIDE_ID, '卒業後の進路を調べる', [
  '大学の授業、専門学校の実習、仕事の研修を読み比べた。費用だけでなく、通う時間や一日の流れも確認した。',
  '気になった点をメモした。図書室のアオイや進路相談室の担任にも相談できる。',
], { speaker: '自分', effects: [{ kind: 'flag', flag: 'hs.career.guide-read' }] });

const guidePage: WebPage = {
  address: HS_CAREER_GUIDE_ADDRESS, title: 'みなと高校 進路案内', site: 'みなと高校',
  summary: '大学・専門学校・就職の一日、学ぶ内容、進路の準備を比べる。',
  keywords: ['みなと高校', '進路', '進路案内', '大学', '専門学校', '就職', '卒業後'],
  paragraphs: [
    '大学：情報、経済、教育などの分野を学ぶ。講義に加えて、課題や調査を自分で進める時間がある。',
    '専門学校：制作の実習を通して技術を身につける。課題の制作と、工夫した点を説明する練習を重ねる。',
    '就職：店での接客や売り場づくりを、先輩の指導や新人研修で覚える。仕事の内容、勤務時間、休みを確かめよう。',
    'どの進路でも、費用、通学・通勤時間、学習や仕事の内容を比較しよう。希望調査は応募ではない。未定のまま相談でき、面談で別の道を選んでもよい。',
    '準備は任意。高校2階特別教室棟の図書室で友達と勉強できる。参考書は隣町の本屋で購入できるが、買わずに準備してもよい。担任との面談は高校1階特別教室棟の進路相談室。',
  ],
  links: [],
};

export const HS_CAREER_FLOW_ORDER: readonly string[] = [
  HS_CAREER_CHECK, HS_CAREER_EXAM_ID, ...RESULT_ROUTES.map(route => resultId(1, route)),
  HS_CAREER_REVIEW, HS_CAREER_PREPARE_AGAIN, HS_CAREER_RETRY, HS_CAREER_RETRY_EXAM_ID,
  ...RESULT_ROUTES.map(route => resultId(2, route)), HS_CAREER_ALTERNATE, ...HS_CAREER_ALTERNATE_RESULT_IDS,
];
export const HS_CAREER_FLOW_SCHOOL_STEPS = HS_CAREER_FLOW_ORDER.filter(id => !HS_CAREER_RESULT_IDS.includes(id));
const events: StoryEventDef[] = [HS_CAREER_SURVEY, ...applications, ...exams, ...results, ...recovery, alternateApplication, guide];
const eventFor = (id: string) => events.find(event => event.id === id)!;

function required(event: StoryEventDef, eventKey: string, place: StoryPlace): RegisteredExperienceScene {
  return { mode: 'required', at: { stageId: STAGE, stepIds: [event.id] },
    scene: { event, trigger: { type: 'interact', eventKey, areaIds: place.areaIds } } };
}

const scenes: RegisteredExperienceScene[] = [
  required(HS_CAREER_SURVEY, 'school.high.teacher', CLASSROOM),
  ...HS_CAREER_FLOW_SCHOOL_STEPS.filter(id => id !== HS_CAREER_EXAM_ID && id !== HS_CAREER_RETRY_EXAM_ID)
    .map(id => {
      const entry = required(eventFor(id), 'school.high.teacher', CAREER);
      return id === HS_CAREER_ALTERNATE ? { ...entry,
        scene: { ...entry.scene, choiceIds: [...HS_CAREER_ALTERNATIVES.map(candidate => candidate.choiceId), 'prepare-later'] } } : entry;
    }),
  ...attempts.flatMap(attempt => APPLICATION_IDS.map(id => {
    const scene = required(eventFor(examId(attempt)), 'school.high.teacher', CAREER);
    return { ...scene, at: { ...scene.at, when: [{ kind: 'chose' as const, eventId: applicationId(attempt), choiceId: id }] },
      scene: { ...scene.scene, choiceIds: [id, 'prepare-later'] } };
  })),
  ...results.flatMap(event => [
    required(event, 'home.mother', { ...HOME, areaIds: ['home-family-interior'] }),
    required(event, 'home.desk', { ...HOME, areaIds: ['home-family-2f'] }),
    { mode: 'required' as const, at: { stageId: STAGE, stepIds: [event.id] },
      scene: { event, trigger: { type: 'mail' as const, target: event.id + '.notice' } } },
  ]),
  { mode: 'preparation', at: { stageId: STAGE,
      stepIds: [HS_CAREER_SURVEY_ID, 'story.hs.study', HS_CAREER_CHECK, HS_CAREER_RETRY] },
    scene: { event: guide, trigger: { type: 'web', target: HS_CAREER_GUIDE_ADDRESS } } },
];

export const HS_CAREER_FLOW = {
  events,
  steps: [HS_CAREER_SURVEY_ID, ...HS_CAREER_FLOW_ORDER].map((eventId): StoryStep => ({
    eventId, trigger: { kind: 'place', place: eventId === HS_CAREER_SURVEY_ID ? CLASSROOM
      : HS_CAREER_RESULT_IDS.includes(eventId) ? HOME : CAREER },
  })),
  scenes,
  webPages: [guidePage],
  mail: results.map(event => ({
    id: event.id + '.notice', from: '応募先 連絡窓口', fromAddress: 'result@career.example',
    subject: HS_CAREER_ALTERNATE_RESULT_IDS.includes(event.id) ? '追加の申込について受け入れの通知が届きました'
      : event.id.includes('.2.') ? '二次募集の選考結果が届きました' : '選考結果が届きました',
    body: HS_CAREER_ALTERNATE_RESULT_IDS.includes(event.id)
      ? '先日提出いただいた申込書の確認を終えました。受け入れの通知と春からの予定を確認してください。'
      : '先日受けた試験・面接の結果をお知らせします。落ち着いて結果を確認し、今後の予定を担任と相談してください。',
    at: { stageId: STAGE, stepIds: [event.id] },
  })),
} satisfies ExperienceRegistration;

type CareerState = Pick<LifeState, 'flag' | 'experienced' | 'chose' | 'checkResult'>;

/** Revision 6 once marked all future career steps done when migrating an old application.
 * Keep actual examinations/results, but let a later new application reach its unplayed steps. */
export function restoreHighSchoolCareerSteps(stepsDone: readonly string[], life: Pick<LifeState, 'experienced' | 'checkResult'>): string[] {
  return stepsDone.filter(id => {
    if (id === HS_CAREER_EXAM_ID) return life.checkResult(HS_CAREER_CHECK, 1) !== undefined;
    if (id === HS_CAREER_RETRY_EXAM_ID) return life.checkResult(HS_CAREER_CHECK, 2) !== undefined;
    if (HS_CAREER_RESULT_IDS.includes(id)) return life.experienced(id);
    return true;
  });
}

function resultSeen(life: CareerState, attempt: Attempt): boolean {
  return RESULT_ROUTES.some(route => life.experienced(resultId(attempt, route)));
}

/** Legacy applications already resolved their checks; they keep their route without adding a new examination. */
export function highSchoolCareerFlowApplies(id: string, life: CareerState): boolean | undefined {
  const examAttempt = id === HS_CAREER_EXAM_ID ? 1 : id === HS_CAREER_RETRY_EXAM_ID ? 2 : undefined;
  if (examAttempt) return life.flag(HS_CAREER_SUBMITTED[examAttempt]) && !life.checkResult(HS_CAREER_CHECK, examAttempt);
  if (HS_CAREER_ALTERNATE_RESULT_IDS.includes(id)) {
    const candidate = HS_CAREER_ALTERNATIVES.find(item => alternateResultId(item.route) === id)!;
    return life.flag(HS_CAREER_ALTERNATE_SUBMITTED) && life.chose(HS_CAREER_ALTERNATE, candidate.choiceId);
  }
  if (HS_CAREER_RESULT_IDS.includes(id)) {
    const event = eventFor(id);
    const route = event.when!.find(condition => condition.kind === 'check-route')!;
    if (route.kind !== 'check-route') return false;
    const attempt = route.attempt as Attempt;
    const check = life.checkResult(HS_CAREER_CHECK, attempt);
    return life.flag(HS_CAREER_SUBMITTED[attempt]) && check?.routeId === route.routeId;
  }
  if (!HS_CAREER_RECOVERY.some(event => event.id === id)) return;
  if (life.flag(HS_CAREER_SUBMITTED[1]) && !resultSeen(life, 1)) return false;
  if (life.flag(HS_CAREER_SUBMITTED[2]) && !resultSeen(life, 2)) return false;
  return nextHighSchoolCareerEvent(life) === id;
}

/** Read the saved application when dialogue opens, including applications made after the director was created. */
export function bindHighSchoolCareerFlow(events: readonly StoryEventDef[], life: Pick<LifeState, 'chose'>): StoryEventDef[] {
  return events.map(event => {
    const attempt = event.id === HS_CAREER_EXAM_ID || event.id.startsWith('story.hs.career-result.1.') ? 1
      : event.id === HS_CAREER_RETRY_EXAM_ID || event.id.startsWith('story.hs.career-result.2.') ? 2 : undefined;
    if (!attempt) return event;
    return { ...event, get intro() {
      const application = legacyApplication(attempt);
      const choice = application.choices?.find(item => life.chose(application.id, item.id));
      if (!choice) return event.intro;
      const name = choice.label.split('｜')[0];
      return [event.id.startsWith('story.hs.career-result.')
        ? name + 'の選考結果を開いた。' : name + 'の試験・面接の日を迎えた。', ...event.intro];
    } };
  });
}
