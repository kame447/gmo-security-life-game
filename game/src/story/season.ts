import type { Season } from '../render/season';

/**
 * 物語の進み具合から決める季節（2026-12-08 のテストプレイの指摘：季節によって木の色を変える）。
 * 季節が分かる出来事（入学・修学旅行・文化祭・受験など）を目印にし、次の目印までは同じ季節が続く。
 * 物語の始め（入学式の2週間前）は春。
 */
const MARKS: Readonly<Record<string, Season>> = {
  // 中学
  'story.jh.entrance': 'spring', 'story.jh.first-account': 'summer', 'story.jh.os-update': 'autumn',
  'story.jh.admissions.school-life': 'autumn', 'story.jh.admissions.ticket': 'winter',
  // 高校
  'story.hs.arrival.academic.meet': 'spring', 'story.hs.arrival.technical.meet': 'spring', 'story.hs.arrival.applied.meet': 'spring',
  'story.hs.part-time': 'summer', 'story.hs.sns-invite': 'summer',
  'story.hs.club-badminton': 'spring', 'story.hs.club-table-tennis': 'spring', 'story.hs.club-photography': 'spring',
  'story.hs.club-light-music': 'spring', 'story.hs.club-sports': 'spring', 'story.hs.club-culture': 'spring',
  'story.hs.free-time': 'spring', 'story.hs.club-art': 'spring', 'story.hs.club-music': 'spring',
  'story.hs.trip-plan': 'summer', 'story.hs.leak-notice': 'autumn', 'story.hs.festival': 'autumn',
  'story.hs.career-survey': 'spring', 'story.hs.study': 'summer', 'story.hs.career': 'autumn', 'story.hs.career-exam': 'winter',
  // 大学・専門学校・就職
  'story.univ.living': 'spring', 'story.univ.part-time.hiring': 'summer', 'story.univ.captcha': 'autumn',
  'story.univ.phishing': 'winter', 'story.univ.footprint': 'spring', 'story.univ.job-hunt': 'summer', 'story.univ.thesis': 'winter',
  // 社会人
  'story.work.first-day': 'spring', 'story.work.first-assignment': 'summer', 'story.work.mistake': 'autumn',
  'story.work.project': 'winter', 'story.work.account-takeover': 'spring', 'story.work.partner': 'summer',
  'story.work.newlife': 'spring', 'story.work.invoice': 'summer', 'story.work.career-review': 'autumn',
  'story.work.job-offer': 'winter', 'story.work.next-team': 'spring',
  // 中年・老後
  'story.later.promotion': 'spring', 'story.later.training': 'summer', 'story.later.home': 'autumn',
  'story.later.parents': 'winter', 'story.later.retire': 'spring', 'story.later.refund-call': 'summer',
  'story.later.reunion': 'autumn', 'story.later.partner-time': 'spring',
};

interface SeasonStory {
  readonly phase: string;
  readonly stage: { readonly steps: readonly { readonly eventId: string }[] };
  readonly currentStep?: { readonly eventId: string };
}

export function storySeason(story: SeasonStory | undefined): Season {
  if (!story || story.phase === 'meet-mother' || story.phase === 'errands' || story.phase === 'return-home') return 'spring';
  const steps = story.stage.steps, current = story.currentStep?.eventId;
  const index = current ? steps.findIndex(step => step.eventId === current) : steps.length - 1;
  for (let i = index < 0 ? steps.length - 1 : index; i >= 0; i--) {
    const mark = MARKS[steps[i].eventId];
    if (mark) return mark;
  }
  return 'spring';
}
