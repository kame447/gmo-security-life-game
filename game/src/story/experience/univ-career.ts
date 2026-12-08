import { UNIVERSITY_LOCATIONS } from '../../world/university-campus';
import { UNIV_JOBS, UNIV_RECRUITMENT_ADDRESS, UNIV_RECRUITMENT_QUERY } from '../../data/univ-career-web';
import { characterLine, narrationLine } from '../../events/dialog';
import type { LifeCondition } from '../../events/life-events';
import type { LifeCheckDef, LifeGrowthEffect } from '../../life/types';
import type { StoryChoiceDef, StoryEventDef } from '../score';
import type { ExperienceScene } from './scene';

export type PostSchoolRoute = 'university' | 'vocational' | 'employment';

export const UNIV_CAREER = {
  footprint: 'story.univ.footprint',
  apply: 'story.univ.job-hunt',
  briefing: 'story.univ.job-hunt.briefing',
  notes: 'story.univ.job-hunt.notes',
  consult: 'story.univ.job-hunt.consult',
  rehearsal: 'story.univ.job-hunt.rehearsal',
  review: 'story.univ.job-hunt.review',
  retry: 'story.univ.job-hunt.retry',
  alternative: 'story.univ.job-hunt.alternative',
  check: 'univ.job-hunt.offer',
  unsuccessful: 'unfilled',
  senior: 'school.university.senior',
  teacher: 'school.university.teacher',
  memory: 'post-school.career-notes',
} as const;

/** Only new applications enter the interview flow; completed applications in older saves stay completed. */
export const univSelectionStartedFlag = (attempt: 1 | 2): string => `univ.career.selection.${attempt}.started`;
export const univSelectionResultFlag = (attempt: 1 | 2): string => `univ.career.selection.${attempt}.result-seen`;

function briefed(): LifeCondition {
  return { kind: 'experienced', eventId: UNIV_CAREER.briefing };
}

const compared = 'univ.career.compared';
const prepared = 'univ.career.prepared';
const reviewed = 'univ.career.reviewed';
const notesReceived: LifeGrowthEffect = {
  kind: 'relationship', personId: UNIV_CAREER.senior, gain: 'small',
  memory: { id: UNIV_CAREER.memory, label: '進路を考えたときのメモ' },
  reason: '進路の先輩と、日々の働き方を話した',
};
const practiceMemory = 'post-school.rehearsal';
const failed = (attempt: number): LifeCondition =>
  ({ kind: 'check-route', checkId: UNIV_CAREER.check, attempt, routeId: UNIV_CAREER.unsuccessful, succeeded: false });

/** One visit marker per employer. Only browsing two distinct employers counts as a comparison. */
export const UNIV_CAREER_WEB_VISITS = UNIV_JOBS.map(job => ({
  address: job.address,
  flag: `univ.career.visited.${job.id}`,
}));

export function hasComparedEmployers(life: { flag(id: string): boolean }): boolean {
  return UNIV_CAREER_WEB_VISITS.filter(({ flag }) => life.flag(flag)).length >= 2;
}

export const UNIV_COMPARISON_EFFECT = { kind: 'flag', flag: compared } as const;
export const UNIV_CAREER_VENUE = {
  areaId: UNIVERSITY_LOCATIONS.career.areaId,
  eventKey: 'univ.career.senior',
  name: '進路の先輩',
} as const;
export const UNIV_APPLICATION_KEY = 'univ.career.application';
export const UNIV_JOB_NOTES_KEY = 'univ.career.notes';
const senior = { type: 'interact' as const, eventKey: UNIV_CAREER_VENUE.eventKey, areaIds: [UNIV_CAREER_VENUE.areaId] };
const application = { ...senior, eventKey: UNIV_APPLICATION_KEY };
const teacher = { type: 'interact' as const, eventKey: 'school.university.teacher', areaIds: ['university-interior'] };

function event(def: Omit<StoryEventDef, 'trigger' | 'category'>): StoryEventDef {
  return { ...def, trigger: { eventKey: def.id }, category: 'daily' };
}

export const UNIV_CAREER_MAIL = {
  id: 'story.univ.career-open-day',
  from: '隣町しごと案内', fromAddress: 'desk@jobs.tonarimachi.example',
  subject: '隣町の合同説明会のお知らせ',
  body: '大学1階103キャリア支援室で合同説明会を開きます。在学生も、働き方を見直したい方も参加できます。求人票をご覧のうえ、キャリア支援室の先輩へ声をかけてください。',
  links: [{ label: '合同説明会の求人', href: UNIV_RECRUITMENT_ADDRESS }],
};

const openingByRoute: Record<PostSchoolRoute, string> = {
  university: '授業やゼミ、アルバイトを重ねて、卒業後の仕事を考える時期になったね。今日は会社の人に、普段どんな仕事をしているのか聞いてみよう。',
  vocational: '実習を重ねて、卒業後の仕事を考える時期になったね。案内マップみたいに「使う人のことを考える」のは仕事でも同じだよ。会社の人にも、そこを聞いてみるといい。',
  employment: '働き始めて覚えたことを、次にどう使いたい？ 今の職場で続ける話も、ほかの職場の話も、ここで聞けるよ。',
};

export function univFootprint(route: PostSchoolRoute): StoryEventDef {
  const employed = route === 'employment';
  return {
    id: UNIV_CAREER.footprint, title: '公開された昔の写真', category: 'security',
    trigger: { eventKey: UNIV_CAREER.footprint }, speaker: employed ? '職場の先輩' : '進路の先輩',
    intro: [
      narrationLine(employed ? '職場での休憩中、先輩からSNSに残っている写真のことを聞かれた。'
        : '卒業後の仕事を考え始め、合同説明会に先立ってキャリア支援室で相談した。話題になったのは、公開中のSNSだった。'),
      'あなたの高校時代の写真を見かけたよ。修学旅行かな。寝顔まで載っていたけど、公開したままで大丈夫？',
      narrationLine('あのとき、友達に消してもらわなかった写真だ。名前で検索すると、今でも出てくる。'),
    ],
    prompt: 'どうする？',
    choices: [
      { id: 'leave', label: '自分が載せた写真ではないと説明する',
        result: ['自分が載せた写真ではないと先輩に説明したが、公開中の写真は残したままだった。',
          '写真は、自分と面識のない人にも検索で見つかる状態が続いた。'],
        score: { response: false, damage: true, growth: -1 }, memory: '公開中の昔の写真を指摘されたが、そのまま残した。' },
      { id: 'delete', label: '掲載した友達と連絡を取り、公開中の写真を整理する',
        result: ['久しぶりに友達に連絡して消してもらった。検索結果の削除も申し込んだ。',
          '「あのときはごめん」と言われ、また仲良くなった。'],
        score: { response: true, damage: true, ties: 1 }, memory: '指摘された昔の写真を、友達に頼んで消してもらった。' },
    ],
  };
}

export function univCareerBriefing(route: PostSchoolRoute): ExperienceScene {
  return {
    trigger: senior,
    event: event({
      id: UNIV_CAREER.briefing, title: '隣町の合同説明会', speaker: '進路の先輩',
      intro: [
        openingByRoute[route],
        `会場の求人は、スマホのウェブで「${UNIV_RECRUITMENT_QUERY}」と検索できる。研修の内容と、働く時間を比べてみよう。`,
        '求人票を読んだら、気になったことを書き留めてみよう。ノートならここで渡せるよ。',
      ],
      effects: [notesReceived],
    }),
  };
}

export const UNIV_CAREER_NOTES: ExperienceScene = {
  trigger: { ...senior, eventKey: UNIV_JOB_NOTES_KEY },
  handoff: { kind: 'receive', itemId: 'notebook', unavailable: ['バッグがいっぱいみたいだね。求人票はスマホからも読めるよ。'] },
  event: event({
    id: UNIV_CAREER.notes, title: '比較メモを受け取る', speaker: '進路の先輩', when: [briefed()],
    intro: ['はい、説明会用のノート。募集ごとに「一日の仕事」と「最初に教わること」を一行ずつ書けるよ。'],
  }),
};

export const UNIV_CAREER_CONSULTATION: ExperienceScene = {
  trigger: teacher,
  handoff: { kind: 'show', itemId: 'notebook', unavailable: ['手元のノートを一緒に見ながら話そう。キャリア支援室で借りられるよ。'] },
  event: event({
    id: UNIV_CAREER.consult, title: '比較メモを先生に見せる', speaker: '指導の先生', when: [briefed()],
    intro: [
      narrationLine('調べた内容をまとめたノートを、先生に見せた。'),
      '同じ「研修あり」でも、一緒に現場へ行くところと、練習をしてから仕事に入るところがあるね。',
      '「最初に困ったとき、誰に聞けますか」と面接で聞けそうだね。求人票の一行を、具体的な質問に直せたよ。',
    ],
    effects: [
      { kind: 'ability', ability: 'study', gain: 'small', reason: '求人票から具体的な質問を作った' },
      { kind: 'flag', flag: prepared },
    ],
  }),
};

export const UNIV_CAREER_REHEARSAL: ExperienceScene = {
  trigger: senior,
  event: event({
    id: UNIV_CAREER.rehearsal, title: '先輩と短い模擬面接', speaker: '進路の先輩', when: [briefed()],
    intro: ['「人と何かを進めるとき、どんな工夫をしましたか」。最初のひと言を一緒に考えてみよう。'],
    prompt: '何から話す？',
    choices: [
      {
        id: 'example', label: '相手が困っていたことから話す',
        result: [characterLine('相手のことが最初に分かると、次に何をしたのか聞きたくなる。自分がしたことも一つ足してみて。')],
        effects: [
          { kind: 'ability', ability: 'communication', gain: 'small', reason: '経験を相手に伝わる順に話した' },
          {
            kind: 'relationship', personId: UNIV_CAREER.senior, gain: 'small',
            memory: { id: practiceMemory, label: '二人で模擬面接をした' }, reason: '先輩と面接を練習した',
          },
        ],
      },
      {
        id: 'order', label: '自分が最初にとった行動から話す',
        result: [characterLine('行動から話すと場面が浮かぶね。その前に何に気づいたかを足すと、考え方も伝わるよ。')],
        effects: [
          { kind: 'ability', ability: 'communication', gain: 'small', reason: '経験を行動と理由に分けて話した' },
          {
            kind: 'relationship', personId: UNIV_CAREER.senior, gain: 'small',
            memory: { id: practiceMemory, label: '二人で模擬面接をした' }, reason: '先輩と面接を練習した',
          },
        ],
      },
    ],
  }),
};

function jobChoices(attempt: 1 | 2, route: PostSchoolRoute = 'university'): StoryChoiceDef[] {
  const interviewRoom = route === 'vocational' ? '隣町専門学校のキャリア支援室' : '大学1階103キャリア支援室';
  return UNIV_JOBS.map(job => {
    const check: LifeCheckDef = {
      id: UNIV_CAREER.check, attempt,
      base: 'standard', abilities: job.abilities,
      help: [
        { personId: UNIV_CAREER.senior, label: '先輩との模擬面接', memoryId: practiceMemory },
      ],
      preparation: [
        ...(attempt === 2 ? [{ flag: reviewed, label: '応募内容の見直し', bonus: 'large' as const }] : []),
        { flag: compared, label: '複数の求人を比較', bonus: 'small' },
        { flag: prepared, label: '先生と質問を整理', bonus: 'small' },
      ],
      success: job.route,
      failure: {
        id: UNIV_CAREER.unsuccessful, label: '次の進路を考える',
        result: [
          `${job.employer}から選考結果が届いた。今回は採用の連絡ではなかった。`,
          attempt === 1 ? '進路の先輩に話せば、次の募集回と地域の合同募集を聞ける。' : '進路の先輩が、地域の合同募集で研修から始める道を案内してくれる。',
        ],
      },
      reveal: 'later',
    };
    return {
      id: `apply-${job.id}`, label: `${job.employer}に応募する`,
      result: [`${job.employer}に応募した。後日の面接は、${interviewRoom}の面談席で行うことになった。`,
        '面接の日に、部屋の奥にいる採用担当者へ声をかけよう。'], check,
      effects: [{ kind: 'flag', flag: univSelectionStartedFlag(attempt) }],
      memory: `${job.employer}の仕事を知り、応募した。`,
    };
  });
}

// The foundation interprets defer as closing the choice without recording an outcome.
const goPrepare: StoryChoiceDef = {
  id: 'prepare', label: '応募せず準備に戻る',
  result: ['まだ応募はしていない。準備してから、ここでまた話せる。'], defer: true,
};

const stay: StoryChoiceDef = {
  id: 'stay', label: '今の職場で次の担当に進む',
  result: ['いま一緒に働いている人に、自分のやりたい仕事を話した。次は引継ぎだけでなく、使う人への聞き取りも担当することになった。'],
  memory: '考えたうえで、今の職場で次の担当に進んだ。',
};

export function univJobApplication(route: PostSchoolRoute): ExperienceScene {
  const employed = route === 'employment';
  return {
    trigger: application,
    event: event({
      id: UNIV_CAREER.apply, speaker: '進路の先輩', when: [briefed()],
      title: employed ? 'これからの働き方' : '就職活動',
      intro: ['気になる求人は見つかった？ 仕事内容や研修の内容を比べて、どこに応募するか考えてみよう。'],
      prompt: employed ? '次はどこで働く？' : 'どの募集に応募する？',
      choices: [...jobChoices(1, route), ...(employed ? [stay] : []), goPrepare],
    }),
  };
}

export const UNIV_CAREER_REVIEW: ExperienceScene = {
  trigger: senior,
  event: event({
    id: UNIV_CAREER.review, title: '次の募集の相談', speaker: '進路の先輩', when: [failed(1)],
    intro: ['合同募集なら研修から始められるよ。次の募集回で応募するなら、求人票を見直して、面接で伝える話を一つまとめよう。'],
    prompt: 'どちらに進む？',
    choices: [
      {
        id: 'retry', label: '話す経験を見直し、次回の募集で応募する',
        result: ['先輩とメモを読み直し、聞かれたことに具体例で答える練習をした。次の募集回の案内を受け取った。'],
        effects: [{ kind: 'flag', flag: reviewed }],
        memory: '不採用のあと、先輩と応募内容を見直した。',
      },
      {
        id: 'regional', label: '地域の合同募集から研修に進む',
        result: ['地域の合同募集で仕事内容を聞いた。窓口で案内を教わりながら、最初の仕事を始めることになった。'],
        memory: '地域の合同募集で研修から仕事を始めた。',
      },
    ],
  }),
};

export const UNIV_CAREER_RETRY: ExperienceScene = {
  trigger: senior,
  event: event({
    id: UNIV_CAREER.retry, title: '次回の募集に応募する', speaker: '進路の先輩',
    when: [failed(1), { kind: 'flag', flag: reviewed }],
    intro: ['次の募集回が始まったよ。前にまとめ直した話で申し込める。合同募集を選ぶこともできるよ。'],
    prompt: 'どの道に進む？',
    choices: [...jobChoices(2), {
      id: 'regional', label: '地域の合同募集から研修に進む',
      result: ['合同募集で仕事内容を聞き、受付と案内を教わる研修の日程を決めた。'],
      memory: '地域の合同募集で働き始めることにした。',
    }],
  }),
};

export function univCareerRetry(route: PostSchoolRoute): ExperienceScene {
  if (route === 'university') return UNIV_CAREER_RETRY;
  const { event: base } = UNIV_CAREER_RETRY;
  if (route === 'vocational') return {
    ...UNIV_CAREER_RETRY,
    event: { ...base, choices: [...jobChoices(2, route), ...(base.choices ?? []).filter(choice => choice.id === 'regional')] },
  };
  return {
    ...UNIV_CAREER_RETRY,
    event: {
      ...base,
      intro: ['次の募集回が始まったよ。前にまとめ直した話で申し込める。今の職場を続けることも、合同募集に進むこともできるよ。'],
      choices: [...base.choices ?? [], stay],
    },
  };
}

export function univCareerAlternative(route: PostSchoolRoute): ExperienceScene {
  return {
    trigger: senior,
    event: event({
      id: UNIV_CAREER.alternative, title: '次に働く場所を決める', speaker: '進路の先輩', when: [failed(2)],
      intro: ['今回の募集はここまで。合同募集では、働き始める前に現場を見て、研修の内容を聞けるよ。'],
      prompt: 'どう進む？',
      choices: [
        {
          id: 'regional', label: '地域の合同募集から研修に進む',
          result: ['仕事を見せてもらい、研修の担当者と最初の一日を相談した。'],
          memory: '地域の合同募集で、研修から仕事を始めた。',
        },
        route === 'employment' ? stay : {
          id: 'placement', label: '仕事を見学してから研修に進む',
          result: ['先輩が紹介してくれた見学会で、受付と点検の仕事を見た。働く時間も聞いて、研修先を決められた。'],
          memory: '仕事を見学して、自分が始めたい研修を選んだ。',
        },
      ],
    }),
  };
}

export function univCareerReview(route: PostSchoolRoute): ExperienceScene {
  if (route !== 'employment') return UNIV_CAREER_REVIEW;
  const { event: base } = UNIV_CAREER_REVIEW;
  return { ...UNIV_CAREER_REVIEW, event: { ...base, choices: [...base.choices ?? [], stay] } };
}

/** Read already-committed records to decide the post-application scene. */
export function nextUnivCareerEvent(life: { meets(when?: readonly LifeCondition[]): boolean; experienced(id: string): boolean }): string | undefined {
  if (([1, 2] as const).some(attempt => life.meets([
    { kind: 'flag', flag: univSelectionStartedFlag(attempt) },
    { kind: 'flag', flag: univSelectionResultFlag(attempt), value: false },
  ]))) return undefined;
  if (life.meets([failed(2)]) && !life.experienced(UNIV_CAREER.alternative)) return UNIV_CAREER.alternative;
  if (life.meets([failed(1)]) && !life.experienced(UNIV_CAREER.review)) return UNIV_CAREER.review;
  if (life.meets([failed(1), { kind: 'flag', flag: reviewed }]) && !life.experienced(UNIV_CAREER.retry)) {
    return UNIV_CAREER.retry;
  }
  return undefined;
}
