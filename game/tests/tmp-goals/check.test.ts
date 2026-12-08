import { it } from 'vitest';
import { LifeEventDirector } from '../../src/events/director';
import { LifeState } from '../../src/events/life-state';
import { PlayerAssets } from '../../src/state/assets';
import { StoryDirector } from '../../src/story/director';
import { storyExperienceEvents } from '../../src/story/events';
import { STORY_EXPERIENCES } from '../../src/story/experience/integration';
import { newStoryState, parseStorySave } from '../../src/story/state';

function goal(stageIndex: number, upTo: string, choices: Record<string, string> = {}, records: [string, string | null][] = []) {
  const stage = STORY_EXPERIENCES.layout.stages[stageIndex];
  const ids = stage.steps.map(s => s.eventId);
  const stepsDone = ids.slice(0, ids.indexOf(upTo));
  const saved = parseStorySave({ ...newStoryState(), phase: 'stage', stageIndex, stepsDone, choices }, STORY_EXPERIENCES.layout)!;
  const state = new LifeState();
  for (const [e, c] of records) state.record(e, c);
  for (const [e, c] of Object.entries(choices)) if (!records.some(r => r[0] === e)) state.record(e, c);
  const life = new LifeEventDirector(storyExperienceEvents(state), state);
  const story = StoryDirector.resume(saved, life);
  story.attach({ experienceAssets: new PlayerAssets(), say: () => true, warp: () => false, areaId: () => 'town-neighbor',
    setPhoneOwned: () => {}, changeMoney: () => false, addItem: () => false, money: () => 0, itemCount: () => 0, notice: () => {}, deliverMail: () => {} } as any);
  return `${story.currentStep?.eventId} => ${story.status().detail}`;
}
it('goals', () => {
  const W = 3, L = 4;
  const out = [
    goal(W, 'story.work.first-day'),
    goal(W, 'story.work.account-sale', {}),
    goal(W, 'story.work.account-frozen', { 'story.work.account-sale': 'send' }),
    goal(W, 'story.work.account-takeover', { 'story.work.account-setup': 'reuse' }),
    goal(W, 'story.work.bank-fraud', { 'story.univ.free-wifi': 'login' }),
    goal(W, 'story.work.usb'),
    goal(W, 'story.work.usb', {}, [['story.work.usb.pickup', null]]),
    goal(W, 'story.work.next-team', { 'story.work.job-offer': 'move' }),
    goal(W, 'story.work.next-team', { 'story.work.job-offer': 'stay' }),
    goal(W, 'story.work.invoice-aftermath', { 'story.work.invoice': 'pay' }),
    goal(L, 'story.later.promotion', { 'story.work.usb': 'report', 'story.work.job-offer': 'move' }),
    goal(L, 'story.later.child-game', { 'story.work.partner': 'marry', 'story.univ.living': 'alone' }),
    goal(L, 'story.later.refund-call'),
    goal(L, 'story.later.refund-aftermath', { 'story.later.refund-call': 'atm' }),
  ];
  console.log(out.join('\n'));
});
