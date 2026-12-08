import { UNIV_JOBS } from '../../data/univ-career-web';
import { characterLine, narrationLine } from '../../events/dialog';
import type { LifeCondition } from '../../events/life-events';
import { UNIVERSITY_LOCATIONS as U } from '../../world/university-campus';
import type { StoryStep } from '../config';
import type { StoryEventDef } from '../score';
import type { ExperienceRegistration } from './registry';
import { UNIV_CAREER, univSelectionResultFlag, univSelectionStartedFlag } from './univ-career';

type Attempt = 1 | 2;
type Job = (typeof UNIV_JOBS)[number];
const attempts: readonly Attempt[] = [1, 2];
const stageId = 'university';
const at = (...stepIds: string[]) => ({ stageId, stepIds });
const applied = (attempt: Attempt) => attempt === 1 ? UNIV_CAREER.apply : UNIV_CAREER.retry;
const started = (attempt: Attempt): LifeCondition => ({ kind: 'flag', flag: univSelectionStartedFlag(attempt) });

export const UNIV_INTERVIEW_KEY = 'univ.career.interviewer';
export const univInterviewId = (attempt: Attempt): string => `story.univ.job-hunt.selection.interview.${attempt}`;
export const univSelectionResultId = (attempt: Attempt, job: Job['id'], succeeded: boolean): string =>
  `story.univ.job-hunt.selection.result.${attempt}.${job}.${succeeded ? 'offer' : 'declined'}`;

function interview(attempt: Attempt): StoryEventDef {
  const id = univInterviewId(attempt);
  return {
    id, title: attempt === 1 ? '応募先の面接' : '次の募集回の面接', category: 'daily', trigger: { eventKey: id },
    speaker: '採用担当者', when: [started(attempt), { kind: 'experienced', eventId: applied(attempt) }],
    intro: [
      narrationLine(attempt === 1 ? '応募から数日後。案内された面接の日に、キャリア支援室の面談席へ来た。'
        : '次の募集回の面接の日。先輩と見直したメモを持って、キャリア支援室へ来た。'),
      '応募書類を読みました。これまで、周りの人と一緒に何かを進めたときのことを聞かせてください。',
    ],
    prompt: 'どんな経験を話す？',
    choices: [
      {
        id: 'experience', label: '相手の困りごとを聞き、やり方を工夫した経験',
        result: [narrationLine('相手の話を聞いてから、自分が何を変えたのか、具体的な場面を挙げて話した。'),
          characterLine('工夫した理由がよく分かりました。では、一日の仕事の流れも説明しますね。'),
          narrationLine('仕事内容と勤務の予定を確かめ、面接を終えた。選考結果は後日メールで届く。')],
        memory: '就職の面接で、相手の困りごとを聞いて工夫した経験を話した。',
      },
      {
        id: 'teamwork', label: '作業を分担し、次の人が困らないようにした経験',
        result: [narrationLine('一緒に作業した人と役割を分け、次の人に伝えるために残したメモのことを話した。'),
          characterLine('周りの人に引き継ぐときの考え方が伝わりました。入社後の研修についても説明しますね。'),
          narrationLine('研修で誰に相談できるかを確かめ、面接を終えた。選考結果は後日メールで届く。')],
        memory: '就職の面接で、周りの人と作業を分担して引き継いだ経験を話した。',
      },
    ],
  };
}

const interviews = attempts.map(attempt => ({ attempt, event: interview(attempt) }));
const results = attempts.flatMap(attempt => UNIV_JOBS.flatMap(job => [true, false].map(succeeded => {
  const id = univSelectionResultId(attempt, job.id, succeeded);
  const outcome = succeeded ? [...job.route.result] : [
    `${job.employer}から選考結果が届いた。今回は採用の連絡ではなかった。`,
    attempt === 1 ? '進路の先輩に話せば、次の募集回と地域の合同募集を聞ける。'
      : '進路の先輩が、地域の合同募集で研修から始める道を案内してくれる。',
  ];
  const when: LifeCondition[] = [
    started(attempt), { kind: 'experienced', eventId: univInterviewId(attempt) },
    { kind: 'chose', eventId: applied(attempt), choiceId: `apply-${job.id}` },
    { kind: 'check-route', checkId: UNIV_CAREER.check, attempt, routeId: succeeded ? job.id : UNIV_CAREER.unsuccessful, succeeded },
  ];
  const event: StoryEventDef = {
    id, title: '選考結果を確認する', category: 'daily', trigger: { eventKey: id }, speaker: '自分', when,
    intro: [narrationLine('面接から数日後、応募先から届いた結果のメールを開いた。'), ...outcome.map(narrationLine)],
    effects: [{ kind: 'flag', flag: univSelectionResultFlag(attempt) }],
  };
  return {
    attempt, event,
    mail: {
      id, from: `${job.employer} 採用担当`, fromAddress: `recruit@${new URL(job.address).hostname}`,
      subject: `${attempt === 2 ? '次回募集 ' : ''}選考結果のお知らせ`,
      body: `先日は面接にお越しいただき、ありがとうございました。\n\n${succeeded
        ? '選考の結果、採用内定をお知らせします。入社に向けた手続きと研修の日程は、担当から改めてご案内します。'
        : '選考の結果、今回は採用を見送らせていただくことになりました。ご応募いただき、ありがとうございました。'}`,
      at: { ...at(id), when },
    },
  };
})));

export function univSelectionSteps(attempt: Attempt): StoryStep[] {
  return [
    { eventId: univInterviewId(attempt), trigger: { kind: 'place', place: {
      name: '大学1階 103キャリア支援室の面談席', facilityId: 'university', areaIds: [U.career.areaId],
    } } },
    ...results.filter(result => result.attempt === attempt).map(({ event }): StoryStep =>
      ({ eventId: event.id, trigger: { kind: 'anywhere', afterSeconds: 0 } })),
  ];
}

export const UNIV_SELECTION_STEP_IDS: ReadonlySet<string> = new Set(attempts.flatMap(univSelectionSteps).map(step => step.eventId));
export const UNIV_SELECTION_HINTS: Readonly<Record<string, string>> = Object.fromEntries([
  ...interviews.map(({ event }) => [event.id, '面接の日。大学1階 103キャリア支援室の採用担当者に話しかけよう']),
  ...results.map(({ event, mail }) => [event.id, `面接から数日後。スマホの「メール」で、${mail.from}からの「${mail.subject}」を開こう`]),
]);

export const UNIV_SELECTION = {
  events: [...interviews.map(({ event }) => event), ...results.map(({ event }) => event)],
  steps: attempts.flatMap(univSelectionSteps),
  scenes: [
    ...interviews.map(({ event }) => ({
      mode: 'required' as const, at: at(event.id), scene: {
        event, trigger: { type: 'interact' as const, eventKey: UNIV_INTERVIEW_KEY, areaIds: [U.career.areaId] },
      },
    })),
    ...results.map(({ event, mail }) => ({
      mode: 'required' as const, at: at(event.id), scene: { event, trigger: { type: 'mail' as const, target: mail.id } },
    })),
  ],
  mail: results.map(({ mail }) => mail),
  placements: [{
    at: at(...interviews.map(({ event }) => event.id)), areaId: U.career.areaId,
    interaction: {
      id: UNIV_INTERVIEW_KEY, eventKey: UNIV_INTERVIEW_KEY, kind: 'npc', sprite: 'office-worker-2',
      name: '採用担当者', x: U.career.x, y: U.career.y, facing: 'down', solid: true,
      lines: ['面接に来た方ですね。こちらへどうぞ。'],
    },
  }],
} satisfies ExperienceRegistration;
