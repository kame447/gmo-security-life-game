import { expect, it } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { PlayerAssets } from '../src/state/assets';
import { StoryDirector, type StoryHost } from '../src/story/director';
import { storyExperienceEvents } from '../src/story/events';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { WORK_JOB_FATHER, WORK_JOB_OFFER } from '../src/story/experience/work-followups';
import { WORK_INVOICE, WORK_INVOICE_ACTOR } from '../src/story/experience/work-invoice';
import { WORK_PARTNER_ID } from '../src/story/experience/work-partner';
import { WORK_TIMELINE } from '../src/story/experience/work-timeline';
import { EXPERIENCE_STEP_LAYOUT, newStoryState } from '../src/story/state';

function resumeBefore(stageId: string, eventId: string, choices: Record<string, string> = {}) {
  const state = new LifeState();
  for (const [id, choice] of Object.entries(choices)) state.record(id, choice);
  const life = new LifeEventDirector(storyExperienceEvents(state), state);
  const stageIndex = STORY_EXPERIENCES.layout.stages.findIndex(stage => stage.id === stageId);
  const stage = STORY_EXPERIENCES.layout.stages[stageIndex];
  const index = stage.steps.findIndex(step => step.eventId === eventId);
  expect(index).toBeGreaterThanOrEqual(0);
  const story = StoryDirector.resume({
    ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout),
    phase: 'stage', stageIndex, choices,
    stepsDone: stage.steps.slice(0, index).map(step => step.eventId),
  }, life);
  let areaId = 'office-interior';
  const mails: string[] = [];
  const host: StoryHost = {
    experienceAssets: new PlayerAssets(), areaId: () => areaId,
    say: () => true, warp: () => false, setPhoneOwned: () => {}, changeMoney: () => true,
    addItem: () => false, money: () => 1_000_000, itemCount: () => 0, notice: () => {},
    deliverMail: id => { mails.push(id); },
  };
  story.attach(host);
  const talk = (area: string, eventKey: string, interactionId = eventKey) => {
    areaId = area;
    return story.onMapEvent({ type: 'interact', areaId, eventKey, interactionId });
  };
  return { life, story, mails, talk };
}

it('delivers the career invitation before the optional father consultation and only once', () => {
  const { life, story, mails, talk } = resumeBefore('work', WORK_INVOICE.event.id);
  story.tick(0, true);
  expect(mails).not.toContain('work-career-invitation');

  talk('office-interior', WORK_INVOICE_ACTOR.eventKey, WORK_INVOICE_ACTOR.id);
  talk('office-interior', WORK_INVOICE_ACTOR.eventKey, WORK_INVOICE_ACTOR.id);
  expect(life.pending?.event.id).toBe(WORK_INVOICE.event.id);
  const outcome = life.choose('call')!;
  story.onLifeOutcome(outcome);
  // The working-life timeline places a career review between the invoice and the offer. The invitation arrives with it.
  expect(story.currentStep?.eventId).toBe(WORK_TIMELINE.careerReview);
  story.tick(0, true);
  story.tick(0, true);
  expect(mails.filter(id => id === 'work-career-invitation')).toHaveLength(1);
  expect(life.state.experienced(WORK_JOB_FATHER.event.id)).toBe(false);
  talk('office-interior', 'office.mentor');
  expect(life.pending?.event.id).toBe(WORK_TIMELINE.careerReview);
  story.onLifeOutcome(life.choose('role')!);
  expect(story.currentStep?.eventId).toBe(WORK_JOB_OFFER.event.id);
  story.tick(0, true);
  story.tick(0, true);
  expect(mails.filter(id => id === 'work-career-invitation')).toHaveLength(1);

  expect(talk('home-family-interior', 'home.father')).toBeDefined();
  expect(life.state.experienced(WORK_JOB_FATHER.event.id)).toBe(true);
  expect(story.currentStep?.eventId).toBe(WORK_JOB_OFFER.event.id);
});

it('allows the career decision without requiring the invitation to be opened or the father to be consulted', () => {
  const { life, story, talk } = resumeBefore('work', WORK_JOB_OFFER.event.id);
  story.tick(0, true);
  talk('neighbor-shop-cafe-interior', 'story.work.career-senior');
  expect(life.pending?.event.id).toBe(WORK_JOB_OFFER.event.id);
  expect(life.pending?.event.choices?.map(choice => choice.id)).toEqual(['move', 'stay']);
  expect(life.state.experienced(WORK_JOB_FATHER.event.id)).toBe(false);
});

it.each([
  ['date', WORK_PARTNER_ID], ['friends', WORK_INVOICE.event.id],
])('keeps the earlier %s answer as the gate for the adult relationship conversation', (answer, next) => {
  const { story } = resumeBefore('work', WORK_PARTNER_ID, { 'story.univ.confession': answer });
  expect(story.currentStep?.eventId).toBe(next);
});

it.each([
  ['date', 'marry', 'story.later.child-game'],
  ['date', 'career', 'story.later.nephew-game'],
  ['friends', undefined, 'story.later.nephew-game'],
] as const)('keeps the family continuation for %s / %s', (answer, partner, expected) => {
  const choices: Record<string, string> = { 'story.univ.confession': answer };
  if (partner) choices[WORK_PARTNER_ID] = partner;
  const { story, life } = resumeBefore('later', 'story.later.child-game', choices);
  expect(story.currentStep?.eventId).toBe(expected);
  const dialogue = life.begin(expected, { areaId: 'home-family-interior' });
  expect(dialogue?.sources?.[0]?.voice).toBe('narration');
  expect(life.pending?.event.choices?.map(choice => choice.id)).toEqual(
    partner === 'marry' ? ['pause-device', 'configure-approval', 'review'] : ['leave-card', 'remove-card', 'review'],
  );
});
