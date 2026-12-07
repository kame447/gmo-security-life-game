import type { LifeEffect } from '../../events/life-events';
import type { LifeState } from '../../events/life-state';
import type { LifeCheckDef } from '../../life';
import type { StoryChoiceDef, StoryEventDef } from '../score';

export const HS_TEACHER = 'school.high-school.teacher';
export const HS_AOI = 'school.junior-high.classmate';
export const HS_HARU = 'town.park.friend';
export const HS_CAREER_CHECK = 'story.hs.career';
export const HS_CAREER_REVIEW = 'story.hs.career-review';
export const HS_CAREER_PREPARE_AGAIN = 'story.hs.career-prepare-again';
export const HS_CAREER_RETRY = 'story.hs.career-retry';
export const HS_CAREER_ALTERNATE = 'story.hs.career-alternate';
export const HS_PREPARATION = {
  book: 'hs.prepared.book',
  group: 'hs.prepared.group',
  retry: 'hs.prepared.second-round',
} as const;

const ROUTE_LABELS = { university: '大学', vocational: '専門学校', employment: '就職' } as const;
export type HighSchoolRoute = keyof typeof ROUTE_LABELS;
const ROUTES = ['university', 'vocational', 'employment'] as const;
const routeFlag = (route: HighSchoolRoute) => `hs.route.${route}`;

/** Saves from before the career scene already followed the university route. */
export function highSchoolRoute(life: Pick<LifeState, 'flag'>): HighSchoolRoute {
  return ROUTES.find(route => life.flag(routeFlag(route))) ?? 'university';
}

function setRoute(route: HighSchoolRoute): LifeEffect[] {
  return ROUTES.map(other => ({ kind: 'flag', flag: routeFlag(other), value: other === route }));
}

interface Application {
  id: string;
  label: string;
  route: HighSchoolRoute;
  experience: string;
  abilities: NonNullable<LifeCheckDef['abilities']>;
}

const APPLICATIONS: readonly Application[] = [
  { id: 'apply-info', label: '大学・情報', route: 'university',
    experience: '授業の課題で、データを集めて身近なサービスの仕組みを考える。',
    abilities: [{ ability: 'study', weight: 'main' }, { ability: 'creativity', weight: 'supporting' }] },
  { id: 'apply-econ', label: '大学・経済', route: 'university',
    experience: '地域のお店を調べ、お金や仕事の動きを読み解く。',
    abilities: [{ ability: 'study', weight: 'main' }, { ability: 'living', weight: 'supporting' }] },
  { id: 'apply-edu', label: '大学・教育', route: 'university',
    experience: '地域の学習会に参加し、人に伝わる授業を考える。',
    abilities: [{ ability: 'study', weight: 'main' }, { ability: 'communication', weight: 'supporting' }] },
  { id: 'vocational', label: '専門学校・制作', route: 'vocational',
    experience: '実習で依頼を聞き、仲間と制作物を仕上げる。',
    abilities: [{ ability: 'creativity', weight: 'main' }, { ability: 'communication', weight: 'supporting' }] },
  { id: 'employment', label: '就職・地域の店で働く', route: 'employment',
    experience: '先輩と接客や売り場の段取りを覚え、仕事として続ける。',
    abilities: [{ ability: 'communication', weight: 'main' }, { ability: 'living', weight: 'supporting' }] },
];

function applicationChoice(application: Application, attempt: 1 | 2): StoryChoiceDef {
  const { id, label, route, experience, abilities } = application;
  const basePreparation: NonNullable<LifeCheckDef['preparation']> = route === 'university'
    ? [{ flag: HS_PREPARATION.book, label: '参考書で復習', bonus: 'small' },
      { flag: HS_PREPARATION.group, label: 'アオイとの勉強会', bonus: 'small' }]
    : [{ flag: HS_PREPARATION.group, label: 'アオイと話し方を練習', bonus: 'small' }];
  return {
    id, label: `${label}｜${experience}`,
    result: [`${label}への${attempt === 1 ? '応募' : '二次募集への応募'}を出した。`],
    memory: `高校の進路面談で「${label}」を希望した。`,
    check: {
      id: HS_CAREER_CHECK, attempt, base: 'standard', abilities,
      help: [{ personId: HS_TEACHER, label: '担任と準備した内容', memoryId: 'hs.career.consultation' }],
      preparation: [...basePreparation, ...(attempt === 2
        ? [{ flag: HS_PREPARATION.retry, label: '二次募集に向けた見直し', bonus: 'large' } as const] : [])],
      success: {
        id: route, label: ROUTE_LABELS[route], effects: setRoute(route),
        result: [route === 'employment' ? '採用の連絡が来た。春から働き始める日が決まった。' : '合格の連絡が来た。春から通う日が決まった。', experience],
      },
      failure: {
        id: 'pending', label: '次の候補を相談する',
        result: [route === 'employment' ? '今回は採用に至らなかった。' : '今回は合格に届かなかった。',
          attempt === 1 ? '担任「次の募集を見てみよう。別の道も一緒に考えられるよ」'
            : '担任「今から始められる道を三つ用意したよ。どこに行ってみたい？」'],
      },
    },
  };
}

const teacherEvent = (id: string, def: Omit<StoryEventDef, 'id' | 'category' | 'trigger' | 'speaker'>): StoryEventDef =>
  ({ ...def, id, category: 'daily', trigger: { eventKey: id }, speaker: '高校の担任' });

const prepareLater: StoryChoiceDef = {
  id: 'prepare-later', label: '準備に戻る', defer: true,
  result: ['応募する前に、もう少し考えることにした。'],
};

export const HS_CAREER = teacherEvent(HS_CAREER_CHECK, {
  title: '卒業後の進路を決める',
  intro: ['そろそろ卒業後の進路を決める時期だね。大学や専門学校に進むことも、就職することもできるよ。興味のあることから一緒に考えよう。'],
  prompt: 'どこへ応募する？',
  choices: [...APPLICATIONS.map(application => applicationChoice(application, 1)), prepareLater],
});

export const HS_CAREER_RECOVERY = [
  teacherEvent(HS_CAREER_REVIEW, {
    title: '進路を相談し直す',
    when: [{ kind: 'check-route', checkId: HS_CAREER_CHECK, routeId: 'pending', succeeded: false }],
    intro: ['二次募集の枠もあるよ。いま行ける道と見比べて、今日できる準備を決めようか。'],
    prompt: '次はどうする？',
    choices: [
      { id: 'second-round', label: '準備し直して二次募集に応募する', result: ['前に出した内容と募集要項を机に並べた。'] },
      { id: 'alternate', label: '今から進める別の道を相談する', result: ['担任と、春から始められる候補を見ていくことにした。'] },
    ],
  }),
  teacherEvent(HS_CAREER_PREPARE_AGAIN, {
    title: '二次募集に向けた見直し',
    when: [{ kind: 'chose', eventId: HS_CAREER_REVIEW, choiceId: 'second-round' }],
    intro: ['前回伝えきれなかったことを一つ、応募に足してみよう。ここに原稿と練習用のメモがあるよ。'],
    prompt: '何を練習する？',
    choices: [
      { id: 'draft', label: '志望理由を具体的な経験で書き直す', result: ['授業や家の用事で、自分から工夫したことを書き足した。'],
        effects: [{ kind: 'flag', flag: HS_PREPARATION.retry }, { kind: 'ability', ability: 'study', gain: 'small', reason: '志望理由を書き直した' }] },
      { id: 'practice', label: '担任を相手に面接の練習をする', result: ['緊張して早口になるところを、いったん止めて言い直した。'],
        effects: [{ kind: 'flag', flag: HS_PREPARATION.retry }, { kind: 'ability', ability: 'communication', gain: 'small', reason: '担任と面接練習をした' }] },
    ],
  }),
  teacherEvent(HS_CAREER_RETRY, {
    title: '二次募集に応募する',
    when: [
      { kind: 'check-route', checkId: HS_CAREER_CHECK, attempt: 1, routeId: 'pending', succeeded: false },
      { kind: 'flag', flag: HS_PREPARATION.retry },
    ],
    intro: ['見直した応募書類がそろった。前回と同じ分野にも、別の候補にも出せるよ。'],
    prompt: '二次募集はどこに応募する？',
    choices: [...APPLICATIONS.map(application => applicationChoice(application, 2)), prepareLater],
  }),
  teacherEvent(HS_CAREER_ALTERNATE, {
    title: '春から始める道を決める',
    when: [{ kind: 'check-route', checkId: HS_CAREER_CHECK, routeId: 'pending', succeeded: false }],
    intro: ['まだ春から進める学校や職場があるよ。それぞれの内容を見て、興味のあるところを選ぼう。'],
    prompt: 'どの道を選ぶ？',
    choices: [
      { id: 'university', label: '大学の地域連携コースへ進む', result: ['地域の課題を調べるコースに進むことにした。'],
        effects: setRoute('university'), memory: '大学の地域連携コースに進んだ。' },
      { id: 'vocational', label: '別の専門学校で制作を学ぶ', result: ['実習の多いコースで、仲間と作品を作ることにした。'],
        effects: setRoute('vocational'), memory: '専門学校で制作を始めた。' },
      { id: 'employment', label: '別の職場で働き始める', result: ['新人の研修に参加して、働きながら仕事を覚えることにした。'],
        effects: setRoute('employment'), memory: '研修のある職場で働き始めた。' },
    ],
  }),
] as const;

/** Called after the initial interview and after every recovery choice, including a restored session. */
export function nextHighSchoolCareerEvent(life: Pick<LifeState, 'flag' | 'checkResult' | 'experienced' | 'chose'>): string | undefined {
  if (ROUTES.some(route => life.flag(routeFlag(route)))) return;
  const initial = life.checkResult(HS_CAREER_CHECK);
  if (!initial || initial.succeeded) return;
  if (!life.experienced(HS_CAREER_REVIEW)) return HS_CAREER_REVIEW;
  if (life.chose(HS_CAREER_REVIEW, 'alternate')) return HS_CAREER_ALTERNATE;
  if (!life.experienced(HS_CAREER_PREPARE_AGAIN)) return HS_CAREER_PREPARE_AGAIN;
  if (!life.checkResult(HS_CAREER_CHECK, 2)) return HS_CAREER_RETRY;
  return HS_CAREER_ALTERNATE;
}
